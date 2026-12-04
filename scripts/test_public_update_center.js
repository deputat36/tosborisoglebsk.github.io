'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://127.0.0.1:4173';
const route='/update-tos/';
async function noExternal(context) {
  await context.route('**/*', req=>req.request().url().startsWith(base+'/') ? req.continue() : req.abort());
}
async function checkWidth(page) {
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'horizontal overflow');
}
(async()=>{
  const browser=await chromium.launch();
  try {
    for(const width of [390,1440]){
      const context=await browser.newContext({viewport:{width,height:900}});
      await noExternal(context);
      const page=await context.newPage();
      await page.goto(base+route+'?type=news&tos=uyutnyy');
      await page.waitForFunction(()=>document.querySelector('#tos-select').value==='uyutnyy');
      assert.equal(await page.locator('[data-scenario="news"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#editorial-tools').getAttribute('open'),null);
      assert.equal(await page.locator('#download-intake-csv').isVisible(),false);
      await page.locator('#editorial-tools summary').click();
      assert.equal(await page.locator('#download-intake-csv').isVisible(),true);
      await page.locator('#editorial-tools summary').click();
      await page.locator('[name=subject]').fill('Тестовый черновик');
      await page.locator('#tos-select').selectOption('mirolyubie');
      await page.goto(base+route);
      await page.waitForFunction(()=>document.querySelector('#tos-select').value==='mirolyubie');
      assert.equal(await page.locator('[name=subject]').inputValue(),'Тестовый черновик');
      await page.locator('[data-scenario=card]').click();
      assert.equal(await page.locator('#tos-select').inputValue(),'mirolyubie');
      await page.locator('[data-scenario=news]').click();
      assert.equal(await page.locator('[name=subject]').inputValue(),'Тестовый черновик');
      assert.match(await page.locator('#message-preview').inputValue(),/\/tos\/mirolyubie\//);
      await page.locator('#reset-form').click();
      assert.equal(await page.locator('#tos-select').inputValue(),'');
      await page.locator('[data-scenario=news]').click();
      assert.equal(await page.locator('[name=subject]').inputValue(),'');
      await checkWidth(page);
      await context.close();
      const failed=await browser.newContext({viewport:{width,height:900}});
      await noExternal(failed);
      await failed.route('**/data/toses.json',r=>r.fulfill({status:503,body:'unavailable'}));
      const fp=await failed.newPage();
      await fp.goto(base+route);
      await fp.waitForFunction(()=>document.querySelector('#tos-card-link').textContent.includes('Каталог не загрузился'));
      await fp.locator('[name=tos_custom]').fill('Тестовая территория');
      assert.match(await fp.locator('#message-preview').inputValue(),/Тестовая территория/);
      await checkWidth(fp);
      await failed.close();
      const offline=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:false});
      await noExternal(offline);
      const np=await offline.newPage();
      await np.goto(base+route);
      assert.equal(await np.locator('noscript a[href="/contacts/"]').isVisible(),true);
      await checkWidth(np);
      await offline.close();
      console.log('Update center browser scenarios OK:',width);
    }
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
