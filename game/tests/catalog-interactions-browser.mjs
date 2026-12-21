/** Browser checks for stable catalogue controls, against either a local or public URL. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8806/';
const u=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=u?{server:u.origin,username:decodeURIComponent(u.username),password:decodeURIComponent(u.password)}:undefined;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [390,1370]){
  const p=await b.newPage({viewport:{width,height:844},ignoreHTTPSErrors:!!proxy});
  await p.route('**/*',r=>r.request().url().startsWith(origin)&&r.request().resourceType()!=='image'?r.continue():r.abort());
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  const response=await p.goto(new URL('?screen=catalog&lang=de',origin).href,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  const search=p.locator('.ffc-search'), science=p.locator('.ffc-science'), sort=p.locator('.ffc-sort');
  await science.locator('summary').click();
  await search.focus();
  await search.evaluate(el=>window.originalSearch=el);
  await search.evaluate(el=>{
    el.value='Ban';
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'Ban'}));
  });
  assert.equal(await p.locator('.ffc-card').count(),48);
  await search.evaluate(el=>{
    el.value='Bananen';
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'Bananen'}));
  });
  assert.equal(await p.locator('[data-id=banana]').count(),1);
  assert.equal(await p.evaluate(()=>document.activeElement===window.originalSearch),true);
  assert.equal(await science.evaluate(el=>el.open),true);
  await p.locator('#ff-language').selectOption('hu');
  assert.equal(await science.evaluate(el=>el.open),true);
  assert.equal(await search.inputValue(),'Bananen');
  await search.fill('');
  await p.locator('[data-cat=hero]').focus();
  await p.locator('[data-cat=hero]').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.cat),'hero');
  assert.equal(await p.locator('[data-cat=hero]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('.ffc-card').count(),12);
  const editor=p.locator('[data-edit-for=banana]');
  await editor.fill('1234');
  await editor.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.closest('.ffc-results')!==null),true);
  assert.equal(await p.evaluate(()=>FF_PRICE.overrides.banana),1234);
  await editor.fill('4321');
  await p.locator('[data-reset-for=banana]').click();
  assert.equal(await p.evaluate(()=>FF_PRICE.overrides.banana),undefined);
  await p.locator('[data-cat=all]').click();
  await sort.focus(); await sort.press('ArrowDown');
  assert.equal(await p.evaluate(()=>document.activeElement.className),'ffc-sort');
  assert.equal(await sort.inputValue(),'price-asc');
  await p.evaluate(()=>{FF_PRICE.setOverride('banana',110);FF_PRICE.setLevelPct(20);});
  await p.waitForFunction(()=>document.querySelector('.ffc-card').dataset.id===
    FFCatalogUI.filterCatalog(FF_CATALOG,{category:'all',sort:'price-asc'})[0].id);
  assert.equal(await p.locator('.ffc-card').first().getAttribute('data-id'),'banana');
  assert.deepEqual(errors,[]);
  console.log(width+': search composition/focus, catalogue keyboard, scientific disclosure, locale and price reranking PASS');
  await p.close();
 }
} finally { await b.close(); }
