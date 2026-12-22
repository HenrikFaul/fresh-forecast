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
  assert.equal((await p.goto(new URL('?screen=forecast&analysis=coverage&lang=hu',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
  const el=p.locator('ff-geo-coverage'),shared=el.locator('[data-geo-shared]'),mode=el.locator('[data-geo=mode]');
  await shared.waitFor();
  assert.equal(await shared.innerText(),'3');
  assert.match(await el.innerText(),/fiktív.*rács/i);
  const prior=await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions));
  const closure=el.locator('[data-geo=closure]'), details=el.locator('details');
  await details.locator('summary').focus();
  await p.keyboard.press('Enter');
  assert.match(await el.locator('[data-cell=C15]').innerText(),/Hiányzó útadat/);
  assert.match(await el.locator('[data-cell=C05]').innerText(),/Nincs útvonal/);
  await closure.check();
  assert.equal(await shared.innerText(),'0');
  assert.equal(await el.locator('[data-geo-unique]').innerText(),'9');
  assert.equal(await details.evaluate(d=>d.open),true);
  const lang=p.locator('#ff-language');
  await lang.selectOption('de');
  assert.match(await el.locator('[data-cell=C15]').innerText(),/Fehlende Wegedaten/);
  assert.equal(await closure.isChecked(),true);
  const dl=p.waitForEvent('download');
  await el.locator('[data-geo-export]').click();
  const file=await dl;
  assert.equal(file.suggestedFilename(),'leda-coverage-grid-v1.json');
  const data=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(data.measurement,'NOT_MEASURED');
  assert.equal(data.rows.find(c=>c.id==='C15').results[0].value,null);
  assert.equal(data.counts.shared,0);
  await mode.selectOption('direct');
  assert.equal(await closure.isDisabled(),true);
  assert.equal(await shared.innerText(),'5');
  await lang.selectOption('en');
  assert.match(await el.innerText(),/400 m straight-line radius/);
  await el.locator('[data-geo=b]').selectOption('FF-19');
  assert.equal(await el.locator('[data-geo=a] option[value=FF-19]').evaluate(o=>o.disabled),true);
  await el.locator('[data-geo=minutes]').selectOption('8');
  assert.match(await el.innerText(),/640 m straight-line radius/);
  assert.equal(await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions)),prior);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS geo coverage',width,'HU/DE/EN, two methods, separate coverage states, keyboard list, export, isolated pilot');
  await c.close();
 }
} finally {await browser.close();}
