/** Public UI contract: FF_TEST_ORIGIN, optional CHROMIUM_PATH and PLAYWRIGHT_CORE_PATH. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8792/';
const output=process.env.FF_QA_DIR;
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
 headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
const version=process.env.FF_EXPECT_VERSION;
const same=(p,search)=>new URL(search,origin).href;
if(output)await mkdir(output,{recursive:true});
try {
 for(const [name,width,height] of [['desktop',1370,960],['mobile',390,844]]){
  const c=await browser.newContext({viewport:{width,height},locale:'hu-HU',ignoreHTTPSErrors:!!proxy});
  await c.route('**/*',r=>r.request().url().startsWith(origin)&&!r.request().url().includes('store3d.bundle.js')?r.continue():r.abort());
  const p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  const go=async path=>assert.equal((await p.goto(same(p,path),{waitUntil:'domcontentloaded'})).status(),200);
  const language=p.locator('#ff-language');
  await go('?lang=hu');
  if(version){const info=await c.request.get(same(p,'version.json?check='+Date.now()));assert.equal((await info.json()).version,version);}
  await p.getByRole('heading',{name:'Data & AI Specialist portfólió · Faul Henrik'}).waitFor();
  await p.getByRole('button',{name:'A 3 perces demó indítása',exact:true}).waitFor();
  await p.waitForFunction(()=>document.querySelector('.hero-art img').naturalWidth>0);
  assert.match(await p.locator('.hero-art .frame > img').getAttribute('src'),/key-art-store/);
  const position=await p.evaluate(()=>{
    const art=document.querySelector('.hero-art').getBoundingClientRect();
    const ctas=document.querySelector('.hero-leading .hero-ctas').getBoundingClientRect();
    const options=document.querySelector('.hero-utilities').getBoundingClientRect();
    return {art:art.top,cta:ctas.bottom,options:options.top};
  });
  if(name==='mobile')assert.ok(position.art>=position.cta&&position.art<position.options);
  const huProduct=await p.locator('.ps-row .ps-name').first().textContent();
  assert.equal(await p.locator('a[href*="decision-lab"]').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(output)await p.screenshot({path:output+'/'+name+'-hu-home.png',animations:'disabled'});
  await language.selectOption('de');
  await p.getByRole('heading',{name:'Portfolio für Data & AI · Henrik Faul'}).waitFor();
  assert.equal(new URL(p.url()).searchParams.get('lang'),'de');
  await p.getByRole('button',{name:'3-Minuten-Demo starten',exact:true}).waitFor();
  assert.notEqual(await p.locator('.ps-row .ps-name').first().textContent(),huProduct);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.locator('.nav-more > summary').click();
  assert.equal(await p.locator('.nav-more[open] [data-nav=ops]').isVisible(),true);
  await p.locator('.nav-more[open] [data-nav=ops]').click();
  assert.equal(await p.locator('.nav-more').getAttribute('open'),null);
  await p.locator('main .purpose-banner').getByText('APIs und Systemstatus',{exact:true}).waitFor();
  await go('?screen=catalog');
  assert.equal(await language.inputValue(),'de');
  assert.equal(new URL(p.url()).searchParams.get('screen'),'catalog');
  await p.locator('button[data-cat=hero]').click();
  assert.equal(await p.locator('.ffc-card').count(),12);
  await p.locator('button[data-cat=all]').click();
  const search=p.locator('.ffc-search');
  await search.fill('Bananen');
  assert.equal(await p.locator('[data-id=banana]').count(),1);
  await p.locator('[data-id=banana]').click();
  await p.locator('#catPrice').evaluate(el=>{el.value='8';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await language.selectOption('hu');
  assert.equal(await search.inputValue(),'Bananen');
  assert.equal(await p.locator('#catPrice').inputValue(),'8');
  assert.match(await p.locator('#catSide').innerText(),/Banán/);
  await search.fill('Banán');
  assert.equal(await p.locator('[data-id=banana]').count(),1);
  if(output)await p.screenshot({path:output+'/'+name+'-hu-catalog.png',animations:'disabled'});
  await language.selectOption('en');
  assert.match(await p.locator('#catSide').innerText(),/Bananas/);
  await go('?screen=forecast&day=2&lang=de');
  assert.equal(await p.locator('html').getAttribute('lang'),'de');
  await language.selectOption('hu');
  assert.equal(new URL(p.url()).searchParams.get('screen'),'forecast');
  assert.equal(new URL(p.url()).searchParams.get('day'),'2');
  await go('?screen=copilot&lang=de');
  await p.evaluate(()=>window.__FF_QA__.askCopilot('Wie sieht es mit der Warenverfügbarkeit aus?'));
  assert.match(await p.locator('#copTrace').innerText(),/stockout/);
  await p.locator('[data-cop-q="Which lines will stock out?"]').click();
  await p.waitForFunction(()=>!window.__FF_QA__.getCopilot().busy);
  assert.match(await p.locator('#copTrace').innerText(),/stockout/);
  await p.locator('[data-cop-tab=summary]').click();
  assert.match(await p.locator('#copSummaryText').inputValue(),/Managementbericht/);
  await p.evaluate(()=>window.FFL10n.set('hu'));
  assert.match(await p.locator('#copSummaryText').inputValue(),/Vezetői összefoglaló/);
  await go('?screen=livestore&lang=en');
  await p.locator('#ff3dError').waitFor();
  await p.locator('#lsCashiers').evaluate(el=>{el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));});
  const settings=await p.evaluate(()=>window.__FF_QA__.liveStoreParams().cashiers);
  await language.selectOption('de');
  await p.getByRole('heading',{name:'Den Filialbetrieb im Blick'}).waitFor();
  assert.equal(await p.evaluate(()=>window.__FF_QA__.liveStoreParams().cashiers),settings);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(name+': language switching, localization of the catalogue and Copilot, navigation, URL/state retention and fallback PASS');
  await c.close();
 }
} finally { await browser.close(); }
