import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const [width,height] of [[1370,960],[390,844]]){
  const c=await browser.newContext({viewport:{width,height},acceptDownloads:true,ignoreHTTPSErrors:!!proxy});
  await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  assert.equal((await p.goto(new URL('?screen=decision&analysis=bundle&lang=hu',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
  const el=p.locator('ff-recipe-bundle'), total=el.locator('[data-recipe-total]'), shop=el.locator('[data-recipe-store]'), stockout=el.locator('[data-recipe-stockout]');
  await total.waitFor();
  assert.equal(await total.innerText(),'1');
  const order=p.locator('[data-order]').first();
  await order.fill('55');
  const prior=await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions));
  await shop.selectOption('FF-12');
  assert.equal(await total.innerText(),'3');
  await el.locator('details > summary').click();
  assert.match(await el.locator('[data-recipe-picks]').innerText(),/A12[^]*A13/);
  const dl=p.waitForEvent('download');
  await el.locator('[data-recipe-export]').click();
  const file=await dl;
  assert.equal(file.suggestedFilename(),'recipe-shelf-v1-FF-12.json');
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(data.complete,3);
  assert.equal(data.lines[2].picks[0].lot,'A12');
  assert.equal(data.lines[2].candidates[2].reason,'UNIT_MISMATCH');
  const lang=p.locator('#ff-language');
  await lang.selectOption('de');
  assert.match(await el.innerText(),/Abendessenpaket/);
  assert.match(await el.locator('[data-recipe-candidate=sauce-400]').innerText(),/Volumen kann nicht in Masse/);
  assert.equal(await shop.inputValue(),'FF-12');
  await stockout.check();
  assert.equal(await total.innerText(),'0');
  assert.match(await el.locator('[data-recipe-summary]').innerText(),/Kein vollständiges Paket/);
  await lang.selectOption('en');
  assert.match(await el.locator('[data-recipe-summary]').innerText(),/No complete bundle/);
  assert.equal(await stockout.isChecked(),true);
  assert.ok(await el.locator('details').evaluate(e=>e.open));
  assert.equal(await order.inputValue(),'55');
  assert.equal(await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions)),prior);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS recipe bundle',width,'HU/DE/EN, stockout, FEFO JSON, isolated pilot');
  await c.close();
 }
} finally {await browser.close();}
