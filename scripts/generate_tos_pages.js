const { ICON_LINKS } = require('./lib/site_icons');
const { navLinks } = require('./generate_public_experience');
const fs = require('fs');
const newsMedia = require('../assets/js/news-media');
const CatalogTrust = require('../assets/js/tos-catalog-core');
const { belongsToTos } = require('../assets/js/collection-browser-core');
const { renderTosProfile } = require('./lib/tos_profiles');
const path = require('path');
const { inferContentOrigin, contentOriginLabel, contentOriginClass, contentOriginNotice } = require('./lib/content_origin');
const { coverageFor } = require('./lib/content_coverage');
const { placeRoute } = require('./lib/place_routes');

const ROOT = process.cwd();
const SITE_URL = 'https://tosborisoglebsk.ru';
const TOSES_PATH = path.join(ROOT, 'data', 'toses.json');
const NEWS_PATH = path.join(ROOT, 'data', 'news.json');
const PROJECTS_PATH = path.join(ROOT, 'data', 'projects.json');
const DONE_PATH = path.join(ROOT, 'data', 'done.json');
const EVENTS_PATH = path.join(ROOT, 'data', 'events.json');
const NEEDS_PATH = path.join(ROOT, 'data', 'needs.json');
const PROFILES_PATH = path.join(ROOT, 'data', 'tos_profiles.json');
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');
const DETAIL_TRUST_VERSION = '2026-07-12';
const RELATED_CONTENT_TRUST_VERSION = '2026-07-21';
const TOS_ACTIVITY_SUMMARY_VERSION = '2026-07-25';
const TOS_CONTENT_ACTIONS_VERSION = '2026-07-31';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return []; }
}
function arr(value) { return Array.isArray(value) ? value.filter(Boolean) : []; }
function phoneHref(phone) { return String(phone || '').replace(/[^+\d]/g, ''); }
function logoPath(tos) { return tos.logo || `/assets/img/tos-logos/${tos.slug}.svg`; }
function isPublished(x) { return x && x.status !== 'draft'; }
function niceDate(value) {
  if (!value) return 'Дата уточняется';
  const d = new Date(String(value) + 'T00:00:00');
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}
function compactText(value, maxLength) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength - 1);
  const boundary = sliced.lastIndexOf(' ');
  const base = sliced.slice(0, boundary > 50 ? boundary : sliced.length).replace(/[,:;.!?\s]+$/u, '');
  return `${base}…`;
}
function description(tos) {
  const base = [tos.boundaries, tos.location].filter(Boolean).join(' ');
  return `ТОС «${tos.name}»: председатель, контакты, границы, новости, события, проекты, потребности и результаты работы. ${base}`.trim();
}
function socialName(url) {
  if (!url) return 'Ссылка';
  if (url.includes('vk.com') || url.includes('vk.ru')) return 'ВКонтакте';
  if (url.includes('ok.ru')) return 'Одноклассники';
  if (url.includes('t.me')) return 'Telegram';
  return 'Ссылка';
}
function renderList(items, formatter, empty = '<li>Информация уточняется</li>') {
  return items.length ? items.map(formatter).join('\n') : empty;
}
function byDateDesc(a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }
function byDateAsc(a, b) { return String(a.date || '').localeCompare(String(b.date || '')); }
function related(items, slug, limit, sorter = byDateDesc) {
  return arr(items).filter(x => isPublished(x) && belongsToTos(x, slug)).sort(sorter).slice(0, limit);
}
function calcQuality(tos) {
  const checks = [
    tos.slug,
    tos.name,
    tos.type,
    tos.location,
    tos.boundaries,
    tos.founded,
    tos.chairperson,
    arr(tos.phones).length,
    arr(tos.emails).length,
    arr(tos.social_links).length,
    tos.population,
    tos.logo,
    tos.description && tos.description !== 'Описание пока уточняется.',
    tos.updated_at
  ];
  return Math.round(checks.filter(Boolean).length / checks.length * 100);
}
function qualityLabel(score) {
  if (score >= 80) return 'хорошо заполнена';
  if (score >= 55) return 'требует уточнений';
  return 'нужно обновить данные';
}
function missingFields(tos) {
  const list = [];
  const trust = tos.trust || {};
  const scope = arr(trust.verification_scope);
  if (!arr(tos.phones).length) list.push('телефон для открытой публикации');
  if (!arr(tos.social_links).length) list.push('ссылка на группу, чат или страницу ТОС');
  if (!tos.logo) list.push('реальный логотип ТОС');
  if (!tos.description || tos.description === 'Описание пока уточняется.') list.push('краткое описание деятельности');
  if (!tos.boundaries) list.push('границы территории');
  if (!tos.founded) list.push('год создания');
  if (!tos.population) list.push('примерная численность жителей');
  if (!trust.checked_at || !trust.source_ref || !scope.length) list.push('источник, дату и объём фактической проверки');
  return list;
}
function hasDirectPublicContact(tos) {
  return [tos.phones, tos.emails, tos.chairperson_links, tos.social_links]
    .some((items) => arr(items).length > 0);
}
function contactFallback(tos) {
  if (hasDirectPublicContact(tos)) return '';
  const relayUrl = `/contacts/?tos=${encodeURIComponent(tos.slug)}#relay-tos`;
  return `<div class="notice" data-tos-contact-fallback="${esc(tos.slug)}"><b style="color:var(--text)">Прямой контакт ТОС не опубликован</b><br>Передайте сообщение через редакцию портала. Редакция постарается найти доступный канал, но не гарантирует передачу или ответ. Этот путь не является официальным обращением в орган власти, учреждение или организацию.<div class="card-actions"><a class="btn primary" href="${esc(relayUrl)}">Передать сообщение через редакцию</a><a class="btn" href="/contacts/#contact-boundaries">Как работает канал</a></div></div>`;
}

function updateUrl(tos, type = 'card') {
  return `/update-tos/?tos=${encodeURIComponent(tos.slug)}&type=${encodeURIComponent(type)}#message-builder`;
}
const verificationLabels = {
  verified: 'Сведения подтверждены',
  partial: 'Проверено частично',
  needs_review: 'Требует проверки',
  stale: 'Нужно перепроверить'
};
function trustData(tos) {
  const trust = tos.trust && typeof tos.trust === 'object' ? tos.trust : {};
  return {
    sourceType: trust.source_type || '',
    sourceRef: trust.source_ref || '',
    checkedAt: trust.checked_at || '',
    checkedBy: trust.checked_by || '',
    recheckAfter: trust.recheck_after || '',
    scope: arr(trust.verification_scope),
    consentRef: trust.publication_consent_ref || ''
  };
}
function verificationInfo(tos) {
  return CatalogTrust.verificationInfo(tos);
}
function verificationStrip(tos, info) {
  const checked = info.source && info.scope.length && info.date && info.date <= new Date().toISOString().slice(0, 10);
  const date = checked ? `Проверка отдельных сведений: ${info.date}` : 'Дата проверки не указана';
  return `<section class="tos-verification-strip"><div class="container"><div class="tos-verification-box"><div class="tos-verification-main"><span class="tos-verification-badge" data-status="${esc(info.status)}">${esc(info.label)}</span><span class="tiny">${esc(date)}</span></div><div class="tos-verification-actions"><a class="btn" href="${esc(updateUrl(tos, 'card'))}">Уточнить данные</a><a class="btn" href="${esc(updateUrl(tos, 'news'))}">Прислать новость</a></div></div></div></section>`;
}
function verificationClass(status) {
  if (status === 'verified') return 'ok';
  if (status === 'partial') return 'info';
  if (status === 'needs_review' || status === 'stale') return 'warn';
  return '';
}
function fieldIsVerified(tos, field) {
  const trust = trustData(tos);
  return Boolean(trust.checkedAt && trust.sourceRef && trust.scope.includes(field));
}
const fieldNames = {location:'населённый пункт',boundaries:'границы',founded:'год создания',population:'численность жителей',chairperson:'председатель',phones:'телефоны',emails:'электронная почта',social_links:'социальные сети',logo:'логотип'};
function scopeInfo(tos, fields) {
  const trust = trustData(tos);
  const matched = fields.filter(field => trust.scope.includes(field));
  if (!trust.checkedAt || !trust.sourceRef || !matched.length) {
    return { className: 'warn', label: 'Поля не подтверждены отдельно', text: 'Источник и дата проверки этих полей не зафиксированы.' };
  }
  if (matched.length === fields.length) {
    return { className: 'ok', label: 'Поля проверены', text: `Проверено ${niceDate(trust.checkedAt)}. Объём: ${matched.map(field => fieldNames[field] || field).join(', ')}.` };
  }
  return { className: 'info', label: 'Проверено частично', text: `Проверено ${niceDate(trust.checkedAt)}: ${matched.map(field => fieldNames[field] || field).join(', ')}.` };
}
function scopeBlock(name, info) {
  return `<details class="tos-field-source" data-verification-block="${esc(name)}"><summary>${esc(info.label)}</summary><p class="tiny">${esc(info.text)}</p></details>`;
}
function verificationBlock(tos, info) {
  const details = [
    info.date ? `Дата фактической проверки: ${niceDate(info.date)}` : 'Дата фактической проверки не указана',
    info.source ? `Источник подтверждения: ${info.source}` : 'Источник подтверждения не указан',
    info.scope.length ? `Проверенные поля: ${info.scope.map(field => fieldNames[field] || field).join(', ')}` : 'Объём проверки не зафиксирован',
    info.recheckAfter ? `Перепроверить после: ${niceDate(info.recheckAfter)}` : ''
  ].filter(Boolean).join(' · ');
  const actionText = info.status === 'verified'
    ? 'Если сведения изменились, отправьте обновление через конструктор.'
    : 'Техническая публикация карточки не подтверждает актуальность председателя, контактов или границ.';
  return `<details class="tos-source-details"><summary>Источник и дата проверки</summary><div class="notice"><b style="color:var(--text)">Статус сведений: ${esc(info.label)}</b><br>${esc(details)}<br>${esc(actionText)}</div></details>`;
}
function clarifyBlock(tos, qualityScore, verification) {
  const missing = missingFields(tos);
  const items = missing.map(item => `<li>${esc(item)}</li>`).join('');
  const message = missing.length
    ? `<p>Карточка опубликована, но до подтверждения нужно уточнить:</p><ul>${items}</ul>`
    : '<p>Основные поля заполнены и доказательная проверка зафиксирована.</p>';
  return `<section class="section tight"><div class="container grid"><article class="card full"><div class="card-inner"><div class="meta"><span class="tag">Проверка данных</span><span class="tag ${verificationClass(verification.status)}">${esc(verification.label)}</span></div><h2>Что нужно уточнить</h2>${message}<p class="tiny">Техническая заполненность полей: ${esc(qualityScore)}%. Это не является подтверждением актуальности.</p><div class="notice"><b style="color:var(--text)">Как помочь</b><br>Пришлите только данные, которые можно размещать открыто, и укажите, откуда они получены.</div><div class="card-actions"><a class="btn primary" href="${esc(updateUrl(tos, 'card'))}">Прислать уточнение</a></div><p class="tiny"><a href="/data-quality/">Состояние данных</a> · <a href="/sources/">Правила источников</a></p></div></article></div></section>`;
}
function relatedTrust(item, collection) {
  const origin = inferContentOrigin(item, collection);
  return {
    origin,
    label: item.imported_from === 'vk' ? 'Из сообщества ВКонтакте' : contentOriginLabel(origin),
    className: contentOriginClass(origin),
    notice: item.imported_from === 'vk' ? 'Публикация сообщества; дата и ссылка на исходную запись сохранены.' : contentOriginNotice(origin, collection)
  };
}
function relatedAttributes(item, collection, origin = '', contextSlug = '') {
  return `data-related-collection="${esc(collection)}" data-related-id="${esc(item.id || '')}" data-related-tos="${esc(contextSlug || item.tos_slug || '')}"${origin ? ` data-content-origin="${esc(origin)}"` : ''}`;
}
function relatedOriginNotice(item, collection, trust) {
  return `<details class="tos-related-source"><summary>О публикации</summary><p class="tiny" data-related-origin-notice="${esc(`${collection}:${item.id || ''}`)}">${esc(trust.notice)}</p></details>`;
}
function newsCard(n, contextSlug = '') {
  n = newsMedia.presentation(n);
  const trust = relatedTrust(n, 'news');
  return `<article class="list-item" ${relatedAttributes(n, 'news', trust.origin, contextSlug)}><div class="meta"><span class="tag">${esc(n.category || 'Новость')}</span><span class="tag ${esc(trust.className)}">${esc(trust.label)}</span><span class="tag">${esc(niceDate(n.date))}</span></div><h3>${esc(n.title || 'Новость')}</h3><p>${esc(n.lead || '')}</p>${n.relation_note ? `<p class="tiny" data-related-context="${esc(n.id)}"><b>Связь с территорией:</b> ${esc(n.relation_note)}</p>` : ''}${relatedOriginNotice(n, 'news', trust)}<div class="card-actions"><a class="btn" href="/news/${esc(n.id)}/">Открыть запись</a>${n.source_url ? `<a class="btn" href="${esc(n.source_url)}" target="_blank" rel="noopener">Источник</a>` : ''}</div></article>`;
}
function eventCard(e, contextSlug = '') {
  return `<article class="list-item" ${relatedAttributes(e, 'events', '', contextSlug)}><div class="meta"><span class="tag">${esc(e.type || 'Событие')}</span><span class="tag">${esc(niceDate(e.date))}${e.time ? ' · ' + esc(e.time) : ''}</span></div><h3>${esc(e.title || 'Событие')}</h3><p>${esc(e.description || '')}</p><p class="tiny"><b>Место:</b> ${esc(e.place || 'Уточняется')}</p><div class="card-actions"><a class="btn" href="/calendar/">Календарь</a></div></article>`;
}
function projectCard(p, contextSlug = '') {
  const trust = relatedTrust(p, 'projects');
  const steps = arr(p.steps).slice(0, 4).map(s => `<li>${esc(s)}</li>`).join('');
  return `<article class="card" ${relatedAttributes(p, 'projects', trust.origin, contextSlug)}><div class="card-inner"><div class="meta"><span class="tag">${esc(p.type || 'Проект')}</span><span class="tag ${esc(trust.className)}">${esc(trust.label)}</span></div><h3>${esc(p.title || 'Проект')}</h3><p>${esc(p.description || '')}</p>${relatedOriginNotice(p, 'projects', trust)}${steps ? `<hr class="sep"/><ul class="tiny">${steps}</ul>` : ''}<div class="card-actions"><a class="btn" href="/projects/${esc(p.id)}/">Открыть запись</a></div></div></article>`;
}
function doneCard(d, contextSlug = '') {
  const trust = relatedTrust(d, 'done');
  return `<article class="list-item" ${relatedAttributes(d, 'done', trust.origin, contextSlug)}><div class="meta"><span class="tag">${esc(d.type || 'Сделано')}</span><span class="tag ${esc(trust.className)}">${esc(trust.label)}</span><span class="tag">${esc(niceDate(d.date))}</span></div><h3>${esc(d.title || 'История ТОС')}</h3><p>${esc(d.summary || '')}</p>${relatedOriginNotice(d, 'done', trust)}<details class="tos-result-details"><summary>Было, сделали, результат</summary><div class="grid"><article class="card"><div class="card-inner"><span class="tag">Было</span><p>${esc(d.before || 'Информация уточняется.')}</p></div></article><article class="card"><div class="card-inner"><span class="tag">Сделали</span><p>${esc(d.done || 'Информация уточняется.')}</p></div></article><article class="card"><div class="card-inner"><span class="tag">Результат</span><p>${esc(d.result || 'Информация уточняется.')}</p></div></article></div></details><div class="card-actions"><a class="btn" href="/done/${esc(d.id)}/">Открыть запись</a><a class="btn" href="${esc(updateUrl({ slug: d.tos_slug || '' }, 'photo'))}">Прислать фото</a></div></article>`;
}
function needCard(n, contextSlug = '') {
  const trust = relatedTrust(n, 'needs');
  const request = trust.origin === 'request';
  const actionUrl = request ? updateUrl({slug: contextSlug || n.tos_slug || ''}, 'card') : '/contacts/';
  const actionLabel = request ? 'Передать уточнение' : 'Предложить помощь';
  const contactPolicy = request ? 'Это запрос сведений для карточки ТОС. Подготовьте сообщение и отправьте его редакции через ВКонтакте.' : 'Контакт и способ помощи доступны в основной записи после проверки статуса материала.';
  return `<article class="list-item" ${relatedAttributes(n, 'needs', trust.origin, contextSlug)}><div class="meta"><span class="tag">${esc(n.need_type || 'Помощь')}</span><span class="tag ${n.priority === 'Высокий' ? 'warn' : ''}">${esc(n.priority || 'Приоритет уточняется')}</span><span class="tag ${esc(trust.className)}">${esc(trust.label)}</span></div><h3>${esc(n.title || 'Потребность')}</h3><p>${esc(n.description || '')}</p>${relatedOriginNotice(n, 'needs', trust)}<p class="tiny" data-related-contact-policy="${esc(n.id || '')}">${esc(contactPolicy)}</p><div class="card-actions"><a class="btn" href="/needs/${esc(n.id)}/">Открыть запись</a><a class="btn" href="${esc(actionUrl)}">${esc(actionLabel)}</a></div></article>`;
}
function requestAnchor(states) {
  if (states.news.requests > 0) return 'tos-news';
  if (states.done.requests > 0) return 'tos-done';
  if (states.needs.requests > 0) return 'tos-needs';
  if (states.projects.requests > 0) return 'tos-projects';
  return '';
}
function activityTile(key, label, count, anchor = '') {
  const body = `<b>${esc(count)}</b><span>${esc(label)}</span>`;
  const ariaLabel = `${label}: ${count}`;
  return count > 0 && anchor
    ? `<a class="tile" data-activity-key="${esc(key)}" href="#${esc(anchor)}" aria-label="${esc(ariaLabel)}">${body}</a>`
    : `<div class="tile" data-activity-key="${esc(key)}" aria-label="${esc(ariaLabel)}">${body}</div>`;
}
function activitySummary(tos, data) {
  const states = {
    news: coverageFor(data.news, tos.slug, 'news'),
    events: coverageFor(data.events, tos.slug, 'events'),
    projects: coverageFor(data.projects, tos.slug, 'projects'),
    done: coverageFor(data.done, tos.slug, 'done'),
    needs: coverageFor(data.needs, tos.slug, 'needs')
  };
  const counts = Object.fromEntries(Object.entries(states).map(([key, value]) => [key, value.substantive]));
  const requests = states.news.requests + states.projects.requests + states.done.requests + states.needs.requests;
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const allRecords = total + requests;
  const tiles = [
    activityTile('news', 'содержательных публикаций', counts.news, 'tos-news'),
    activityTile('events', 'событий и дат', counts.events, 'tos-events'),
    activityTile('projects', 'проектов и идей', counts.projects, 'tos-projects'),
    activityTile('done', 'историй результата', counts.done, 'tos-done'),
    activityTile('needs', 'актуальных потребностей', counts.needs, 'tos-needs')
  ].join('');
  return `<section class="section tight" id="tos-activity-summary" data-tos-activity-summary data-tos-slug="${esc(tos.slug)}" data-news-count="${counts.news}" data-events-count="${counts.events}" data-projects-count="${counts.projects}" data-done-count="${counts.done}" data-needs-count="${counts.needs}" data-request-count="${requests}" data-total-count="${total}" data-all-records-count="${allRecords}"><div class="container section-head"><div><h2>Материалы ТОС на портале</h2><p>Здесь учитываются публикации о ТОС и жизни территории, а не только собственные достижения ТОС. Редакционные запросы считаются отдельно.</p></div></div><div class="container kpi">${tiles}</div><details class="container tos-count-details"><summary>Как считаются материалы</summary>${activityTile('requests', 'редакционных запросов', requests, requestAnchor(states))}<div class="notice" data-activity-summary-notice><b>Как читать счётчики:</b> новости, результаты и потребности не засчитываются, если запись является только просьбой редакции прислать или уточнить материал. Таких запросов в карточке: ${requests}. Ноль не означает отсутствие работы ТОС — он означает, что на портале пока нет соответствующей содержательной публикации.</div></details></section>`;
}
function contentActionCard(key, title, text, url, button, secondary = '') {
  return `<article class="card" data-content-action="${esc(key)}"><div class="card-inner"><span class="tag warn">Нужен материал</span><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="card-actions"><a class="btn primary" href="${esc(url)}">${esc(button)}</a>${secondary}</div></div></article>`;
}
function contentActionPlan(tos, data) {
  const states = {
    news: coverageFor(data.news, tos.slug, 'news'),
    done: coverageFor(data.done, tos.slug, 'done'),
    needs: coverageFor(data.needs, tos.slug, 'needs')
  };
  const cards = [];
  const missing = [];

  if (states.news.substantive === 0) {
    missing.push('news');
    cards.push(contentActionCard(
      'news',
      'Прислать содержательную новость',
      'Подойдёт конкретное событие, выполненная работа или важное объявление с датой, местом, участниками и источником сведений.',
      updateUrl(tos, 'news'),
      'Подготовить новость',
      `<a class="btn" href="${esc(updateUrl(tos, 'photo'))}">Фотоотчёт</a>`
    ));
  }

  if (states.done.substantive === 0) {
    missing.push('done');
    cards.push(contentActionCard(
      'done',
      'Показать завершённый результат',
      'Опишите исходную проблему, что сделали, кто участвовал и что изменилось. Для благоустройства особенно полезны фотографии до, в процессе и после.',
      updateUrl(tos, 'photo'),
      'Оформить результат'
    ));
  }

  if (states.needs.substantive === 0) {
    missing.push('needs');
    cards.push(contentActionCard(
      'needs',
      'Уточнить актуальную потребность',
      'Укажите, что действительно нужно территории сейчас, для чего, в каком объёме, до какого срока, кто отвечает и откуда получена информация.',
      updateUrl(tos, 'need'),
      'Оформить потребность'
    ));
  }

  const requests = states.news.requests + states.done.requests + states.needs.requests;
  const stateAttributes = [
    `data-news-needed="${states.news.substantive === 0}"`,
    `data-done-needed="${states.done.substantive === 0}"`,
    `data-needs-needed="${states.needs.substantive === 0}"`,
    `data-request-count="${requests}"`,
    `data-action-count="${missing.length}"`
  ].join(' ');

  if (!cards.length) {
    return `<section class="section tight" id="tos-content-actions" data-tos-content-action-plan data-tos-slug="${esc(tos.slug)}" ${stateAttributes}><div class="container notice"><b>Основные виды материалов уже представлены.</b> Поддерживайте карточку актуальной и присылайте новые новости, события, результаты или проекты по мере появления.</div></section>`;
  }

  const requestNote = requests > 0
    ? ` В карточке уже есть редакционных запросов: ${requests}; они помогают собрать сведения, но не заменяют конкретную публикацию.`
    : '';

  return `<section class="section" id="tos-content-actions" data-tos-content-action-plan data-tos-slug="${esc(tos.slug)}" ${stateAttributes}><div class="container section-head"><div><h2>Что полезно прислать следующим</h2><p>Персональный план сформирован по содержательным публикациям, уже связанным с этой карточкой.</p></div><a class="btn" href="/submit-materials/">Как подготовить материал</a></div><div class="container grid">${cards.join('')}</div><div class="container notice" data-content-action-boundary><b>Граница вывода:</b> отсутствие записи на портале не означает, что ТОС не ведёт такую работу. План показывает только пробелы в опубликованных материалах. После появления конкретной проверенной публикации соответствующий пункт исчезнет автоматически.${esc(requestNote)}</div></section>`;
}

function block(title, subtitle, linkText, linkUrl, content, layout = 'list', sectionId = '') {
  if (!content) return '';
  const idAttribute = sectionId ? ` id="${esc(sectionId)}"` : '';
  return `<section class="section"${idAttribute}><div class="container section-head"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div>${linkUrl ? `<a class="btn" href="${esc(linkUrl)}">${esc(linkText || 'Открыть')}</a>` : ''}</div><div class="container ${layout}">${content}</div></section>`;
}
function actionCard(title, text, url, primary = false) {
  return `<article class="card"><div class="card-inner"><h3>${esc(title)}</h3><p>${esc(text)}</p><a class="btn ${primary ? 'primary' : ''}" href="${esc(url)}">Открыть</a></div></article>`;
}

function makePage(tos, data) {
  const title = `ТОС «${tos.name}» — контакты, границы, председатель | ТОС БГО`;
  const desc = description(tos);
  const seoDesc = compactText(desc, 155);
  const canonical = `${SITE_URL}/tos/${tos.slug}/`;
  const logo = logoPath(tos);
  const phones = arr(tos.phones);
  const emails = arr(tos.emails);
  const chairLinks = arr(tos.chairperson_links);
  const socialLinks = arr(tos.social_links);
  const trust = trustData(tos);
  const verifiedPhones = fieldIsVerified(tos, 'phones') && trust.consentRef ? phones : [];
  const verifiedSameAs = [
    ...(fieldIsVerified(tos, 'chairperson') && trust.consentRef ? chairLinks : []),
    ...(fieldIsVerified(tos, 'social_links') ? socialLinks : [])
  ];
  const relNews = related(data.news, tos.slug, 6).map(item => newsCard(item, tos.slug)).join('');
  const relEvents = related(data.events, tos.slug, 6, byDateAsc).map(item => eventCard(item, tos.slug)).join('');
  const relProjects = related(data.projects, tos.slug, 6).map(item => projectCard(item, tos.slug)).join('');
  const relDone = related(data.done, tos.slug, 12).map(item => doneCard(item, tos.slug)).join('');
  const relNeeds = related(data.needs, tos.slug, 6).map(item => needCard(item, tos.slug)).join('');
  const activitySummaryHtml = activitySummary(tos, data);
  const contentActionPlanHtml = contentActionPlan(tos, data);
  const qualityScore = calcQuality(tos);
  const verification = verificationInfo(tos);
  const territoryScope = scopeInfo(tos, ['location', 'boundaries']);
  const contactsScope = scopeInfo(tos, ['chairperson', 'phones', 'emails']);
  const publicScope = scopeInfo(tos, ['social_links', 'logo']);
  const territoryUrl = placeRoute(tos.location);
  const sectionLinks = [['#tos-passport','Контакты и территория'],['#tos-profile','История и дела'],
    ...(relNews ? [['#tos-news','Новости']] : []), ...(relDone ? [['#tos-done','Результаты']] : []),
    ...(relProjects ? [['#tos-projects','Проекты']] : []), ['#tos-map','Карта'], ['#tos-contribute','Дополнить карточку']];
  const sectionNav = `<nav class="container tos-section-nav" aria-label="Разделы карточки ТОС">${sectionLinks.map(([href,label])=>`<a href="${href}">${label}</a>`).join('')}</nav>`;


  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: `ТОС «${tos.name}»`,
        url: canonical,
        logo: `${SITE_URL}${logo}`,
        areaServed: tos.location || 'Борисоглебский городской округ',
        description: seoDesc,
        sameAs: verifiedSameAs,
        ...(verifiedPhones.length ? { contactPoint: verifiedPhones.map(phone => ({ '@type': 'ContactPoint', telephone: phone, contactType: 'председатель' })) } : {})
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Каталог ТОС', item: `${SITE_URL}/tos/` },
          { '@type': 'ListItem', position: 3, name: `ТОС «${tos.name}»`, item: canonical }
        ]
      }
    ]
  };

  const actions = `<article class="card"><div class="card-inner"><h3>Уточнить паспорт и контакты</h3><p>Исправьте председателя, открытые контакты, границы или описание и обязательно укажите источник сведений.</p><a class="btn primary" href="${esc(updateUrl(tos, 'card'))}">Передать уточнение</a></div></article><article class="card"><div class="card-inner"><h3>Предложить проект или событие</h3><p>Опишите новую инициативу либо добавьте точные дату, место и организатора предстоящего события.</p><a class="btn" href="${esc(updateUrl(tos, 'project'))}">Предложить проект</a><p class="tiny"><a href="${esc(updateUrl(tos, 'event'))}">Добавить событие</a></p></div></article>`;

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="/assets/css/tos-profiles.css"/>
  <meta name="description" content="${esc(seoDesc)}"/>
  <meta name="theme-color" content="#2f7d5a"/>
  <link rel="canonical" href="${esc(canonical)}"/>
  <meta property="og:title" content="${esc(title)}"/>
  <meta property="og:description" content="${esc(seoDesc)}"/>
  <meta property="og:type" content="website"/>
  <meta property="og:url" content="${esc(canonical)}"/>
  <meta property="og:image" content="${esc(`${SITE_URL}${logo}`)}"/>
  ${ICON_LINKS}
  <link rel="manifest" href="/site.webmanifest"/>
  <link rel="stylesheet" href="/assets/css/styles.css"/>
  <link rel="stylesheet" href="/assets/css/tos-detail-responsive.css"/>
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
<link rel="stylesheet" href="/assets/css/portal-usability.css"/></head>
<body>
  <a class="skip-link" href="#main">Перейти к содержимому</a>
  <header class="header"><div class="container header-inner"><a class="brand" href="/"><img src="/assets/img/logo.svg" alt="ТОС БГО"/></a><nav class="nav" id="site-nav" aria-label="Навигация">${navLinks.map(([href,label])=>`<a href="${href}"${href==='/tos/'?' class="active" aria-current="page"':''}>${esc(label)}</a>`).join('')}</nav><div class="actions"><a class="btn" href="/search/">Поиск</a><button class="btn menu-btn" type="button" data-action="menu" aria-expanded="false" aria-controls="site-nav">Меню</button><button class="btn" type="button" data-action="theme">Тема</button></div></div></header>
  <main id="main" class="tos-detail">
    <section class="hero"><div class="container hero-card"><a class="chip" href="/tos/">← Каталог ТОС</a><div class="tos-detail-logo">${tos.logo ? `<img class="tos-logo-img large" src="${esc(tos.logo)}" alt="Логотип ТОС «${esc(tos.name)}»"/>` : `<div class="avatar large" aria-hidden="true">${esc(tos.name.slice(0,1))}</div>`}</div><h1>ТОС «${esc(tos.name)}»</h1><p class="lead">${esc(tos.location || 'Борисоглебский городской округ')}</p><div class="hero-actions"><a class="btn primary" href="${esc(updateUrl(tos, 'card'))}">Сообщить об ошибке</a><a class="btn" href="#tos-profile">История и дела</a><button class="btn" type="button" onclick="window.print()">Распечатать</button></div></div></section>
    ${sectionNav}
    ${verificationStrip(tos, verification)}

    <section class="section tight" id="tos-passport"><div class="container grid"><article class="card full"><div class="card-inner"><h2>Паспорт ТОС</h2><div class="kpi"><div class="tile"><b>${esc(tos.population || '—')}</b><span>примерно жителей</span></div><div class="tile"><b>${esc(tos.founded || '—')}</b><span>год создания</span></div><div class="tile"><b>${esc(tos.type || 'ТОС')}</b><span>тип ТОС</span></div></div><hr class="sep"/><div class="grid tos-passport-grid"><article class="card"><div class="card-inner"><h3>Председатель и контакты</h3>${scopeBlock('contacts', contactsScope)}<p><b>Председатель:</b> ${esc(tos.chairperson || 'уточняется')}</p>${tos.contact_address ? `<p><b>Адрес, указанный в справке ТОС:</b> ${esc(tos.contact_address)}</p>` : ''}<p><b>Телефон:</b></p><ul>${renderList(phones, p => `<li><a href="tel:${esc(phoneHref(p))}">${esc(p)}</a></li>`, '<li>Телефон уточняется</li>')}</ul><p><b>Email:</b></p><ul>${renderList(emails, e => `<li><a href="mailto:${esc(e)}">${esc(e)}</a></li>`, '<li>Email уточняется</li>')}</ul><p><b>Публичная ссылка председателя:</b></p><ul>${renderList(chairLinks, u => `<li><a href="${esc(u)}" target="_blank" rel="noopener">Открыть ссылку</a></li>`, '<li>Ссылка уточняется</li>')}</ul>${contactFallback(tos)}</div></article><article class="card"><div class="card-inner"><h3>Территория</h3>${scopeBlock('territory', territoryScope)}<p><b>Населённый пункт:</b> <a data-tos-place-link href="${esc(territoryUrl)}">${esc(tos.location || 'уточняется')}</a></p><p><b>Границы:</b> ${esc(tos.boundaries || 'уточняются')}</p><div class="card-actions"><a class="btn" data-tos-place-action href="${esc(territoryUrl)}">Открыть страницу территории</a></div></div></article><article class="card"><div class="card-inner"><h3>Публичные ссылки</h3>${scopeBlock('public-links', publicScope)}<ul>${renderList(socialLinks, u => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(socialName(u))}</a></li>`, '<li>Соцсети уточняются</li>')}</ul><p class="tiny"><b>Технически обновлено:</b> ${esc(tos.updated_at || 'дата уточняется')}. Эта дата не является проверкой сведений.</p></div></article></div>${verificationBlock(tos, verification)}<div class="notice"><b style="color:var(--text)">О территории</b><br>${esc(tos.description || 'Описание пока уточняется.')}</div></div></article></div></section>

    ${renderTosProfile(tos, data.profiles)}

    ${activitySummaryHtml}

    ${block('Новости и материалы этого ТОС', 'Новости ТОС и события из жизни территории. Публикация о школе, доме культуры или другом организаторе не означает, что мероприятие провёл ТОС.', 'Все новости ТОС', `/news/?tos=${encodeURIComponent(tos.slug)}`, relNews, 'list', 'tos-news') }
    ${block('События и даты этого ТОС', 'Записи календаря, связанные с территорией; перед участием проверяйте источник и дату.', 'Календарь', '/calendar/', relEvents, 'list', 'tos-events') }
    ${block('Проекты и идеи этого ТОС', 'Карточки могут быть подтверждёнными материалами, редакционными описаниями или стартовыми идеями.', 'Все проекты ТОС', `/projects/?tos=${encodeURIComponent(tos.slug)}`, relProjects, 'grid', 'tos-projects') }
    ${block('Результаты и запросы этого ТОС', 'Истории и запросы материалов; подтверждённость указана в самой записи.', 'Все истории ТОС', `/done/?tos=${encodeURIComponent(tos.slug)}`, relDone, 'list', 'tos-done') }
    ${block('Потребности и запросы этого ТОС', 'Перед передачей помощи проверьте статус, получателя и актуальность записи.', 'Все потребности ТОС', `/needs/?tos=${encodeURIComponent(tos.slug)}`, relNeeds, 'list', 'tos-needs') }
    <section class="section" id="tos-map"><div class="container"><article class="card"><div class="card-inner"><h2>Территория на карте</h2><p>Посмотрите нанесённые границы или подготовьте рабочую разметку для проверки. Если контура ещё нет, это не означает отсутствие ТОС.</p><div class="card-actions"><a class="btn" data-tos-map-link href="/map/?tos=${encodeURIComponent(tos.slug)}">Открыть карту этого ТОС</a><a class="btn primary" data-tos-my-area-link href="/residents/my-area/?tos=${encodeURIComponent(tos.slug)}">Дела и события этого ТОС</a></div></div></article></div></section>
    <details class="container tos-contribute" id="tos-contribute"><summary>Дополнить карточку и помочь ТОС</summary>
    ${clarifyBlock(tos, qualityScore, verification)}


    ${contentActionPlanHtml}

    <section class="section" id="help-this-tos"><div class="container section-head"><div><h2>Другие способы участия</h2><p>Уточните паспорт ТОС, предложите проект или добавьте событие. Не отправляйте закрытые персональные данные.</p></div><a class="btn" href="/partners/">Партнёрам</a></div><div class="container grid">${actions}</div></section>


    </details>
  </main>
  <footer class="footer"><div class="container footer-grid"><div><b>Портал ТОС БГО</b><div class="tiny">© <span id="year"></span> tosborisoglebsk.ru</div></div><!-- Данные страницы обновляются автоматически из JSON-файлов сайта. --></div></footer>
  <script src="/assets/js/site.js"></script><script src="/assets/js/tos-logos.js"></script>
</body></html>`;
}

function writeFile(file, content) {
  const relative = path.relative(ROOT, file);
  content = require('./lib/site_icons').normalizeSiteIcons(content);
  content = require('./sync_metrica').normalize(content, relative, ROOT);
  content = require('./sync_search_metadata').normalize(content, relative, ROOT);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content, 'utf8');
}
function updateSitemap(toses) {
  const baseUrls = ['/', '/tos/', '/residents/', '/partners/', '/news/', '/grants/', '/projects/', '/done/', '/calendar/', '/needs/', '/materials/', '/documents/', '/legal/', '/legal/federal-law-33/', '/places/', '/sources/', '/data-quality/', '/methodology/', '/glossary/', '/privacy/', '/create-tos/', '/chairperson/', '/update-tos/', '/map/', '/contacts/', '/editorial-policy/', '/search/', '/sections/'].map(u => `${SITE_URL}${u}`);
  const tosUrls = toses.filter(t => t.slug && t.status !== 'draft').map(t => `${SITE_URL}/tos/${t.slug}/`);
  const urls = [...new Set([...baseUrls, ...tosUrls])];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`;
  fs.writeFileSync(SITEMAP_PATH, xml, 'utf8');
}
function main() {
  const toses = readJson(TOSES_PATH).filter(t => t.slug && t.status !== 'draft');
  const data = { news: readJson(NEWS_PATH), projects: readJson(PROJECTS_PATH), done: readJson(DONE_PATH), events: readJson(EVENTS_PATH), needs: readJson(NEEDS_PATH), profiles: readJson(PROFILES_PATH) };
  for (const tos of toses) writeFile(path.join(ROOT, 'tos', tos.slug, 'index.html'), makePage(tos, data));
  updateSitemap(toses);
  console.log(`Generated TOS pages: ${toses.length}`);
}
main();
