'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {tosSlugs} = require('../../assets/js/collection-browser-core');

function safeEditorialLinks(links) {
  return (Array.isArray(links) ? links : []).filter(link =>
    link && typeof link.label === 'string' && link.label.trim() &&
    /^\/(?:tos|news|done|projects|materials|grants)\/[a-z0-9-]+\/(?:#[a-z0-9-]+)?$/.test(link.href || '')
  ).map(link => ({href: link.href, label: link.label}));
}

// Exact reviewed textual snapshot. The small non-cryptographic fingerprint
// detects accidental source edits; it is not evidence or a security control.
function headlineSignature(item) {
  const snapshot = JSON.stringify([item.source_url, item.vk_edited || 0,
    item.text || [], (item.reposts || []).map(part => [part.source_url, part.date, part.text || []])]);
  let hash = 2166136261;
  for (let i = 0; i < snapshot.length; i++) hash = Math.imul(hash ^ snapshot.charCodeAt(i), 16777619) >>> 0;
  return snapshot.length + ':' + hash.toString(16).padStart(8, '0');
}

function applyReviewedHeadline(item, review) {
  const {editorial_original_title, editorial_applied_title, ...result} = item;
  if (editorial_applied_title && item.title === editorial_applied_title && typeof editorial_original_title === 'string') {
    result.title = editorial_original_title;
  }
  if (!review || result.source_unavailable || result.unavailable_only ||
      result.title !== review.original_title || headlineSignature(result) !== review.source_text_fingerprint ||
      typeof review.title !== 'string' || !review.title.trim() || review.title.length > 100) return result;
  return {...result, title: review.title, editorial_original_title: result.title, editorial_applied_title: review.title};
}

function applyEditorialLinks(records, dataset) {
  const data = dataset || JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/vk_editorial_links.json'), 'utf8'));
  const links = new Map(data.entries.map(entry => [entry.id, entry]));
  return records.map(record => {
    if (record.imported_from !== 'vk') return record;
    const entry = links.get(record.id);
    const item = applyReviewedHeadline(record, entry?.headline);
    if (!entry) return item;
    const slugs = tosSlugs({tos_slug: item.tos_slug, tos_slugs: entry.tos_slugs});
    return {...item, tos_slug: item.tos_slug || slugs[0] || '', tos_slugs: slugs,
      editorial_links: safeEditorialLinks(entry.links), editorial_checked_at: entry.checked_at || data.checked_at,
      relation_note: entry.relation_note || ''};
  });
}

module.exports = {applyEditorialLinks, safeEditorialLinks, headlineSignature, applyReviewedHeadline};
