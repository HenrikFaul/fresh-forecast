/** FF-205/410: verify an actual exported file through the existing Decisions view. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const u=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=u?{server:u.origin,username:u.username?decodeURIComponent(u.username):undefined,password:u.password?decodeURIComponent(u.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [1370,390]){
  const context=await browser.newContext({viewport:{width,height:844},acceptDownloads:true,ignoreHTTPSErrors:!!proxy});
  await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const response=await page.goto(new URL('?screen=decision&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  const panel=page.locator('ff-shift-panel');
  const metrics=panel.locator('[data-shift=metrics]');
  const source=panel.locator('[data-shift=provenance]');
  const result=panel.locator('[data-shift=replay-result]');
  const input=panel.locator('[data-shift=replay-file]');
  await panel.getByText('Számítás és ellenőrzés',{exact:true}).click();
  async function downloaded(){
   const waiting=page.waitForEvent('download');
   await panel.locator('[data-shift=export]').click();
   return JSON.parse(await readFile(await (await waiting).path(),'utf8'));
  }
  async function upload(value,status){
   await input.setInputFiles({name:'friday.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
   await result.locator('xpath=self::*[@data-status="'+status+'"]').waitFor({state:'visible'});
  }
  const metricsBefore=await metrics.innerText();
  const data=await downloaded();
  assert.equal(data.build,await page.locator('html').getAttribute('data-ff-build'));
  assert.ok((await source.innerText()).includes(data.comparisonId));
  assert.equal(data.result.difference.waitSeconds,-25);
  assert.match(metricsBefore,/115\s*mp.*140\s*mp/s);
  await upload(data,'PASS');assert.match(await result.innerText(),/eredménye egyezik/);
  assert.equal(await metrics.innerText(),metricsBefore);
  await page.locator('#ff-language').selectOption('de');
  assert.match(await result.innerText(),/stimmt mit dem Ergebnis.*überein/);
  assert.equal(await input.isVisible(),true);
  const altered=structuredClone(data);altered.result.alternative.ledger[0].lines[0].price++;
  await upload(altered,'FAIL');
  assert.match(await result.innerText(),/weichen von der Neuberechnung ab/);
  await page.locator('#ff-language').selectOption('en');
  const old=structuredClone(data);delete old.input;
  await upload(old,'HOLD');
  assert.match(await result.innerText(),/missing its build or input information/);
  await panel.locator('[data-shift=store]').selectOption('ff-19');
  assert.equal(await metrics.locator('.metric').count(),0);
  const hold=await downloaded();
  assert.equal(hold.result.status,'HOLD');
  await upload(hold,'HOLD');assert.match(await result.innerText(),/constraint still applies on replay/);
  await panel.locator('[data-shift=store]').selectOption('ff-26');
  const status=panel.locator('[data-shift=decision-status]');
  assert.match(await status.innerText(),/overlaps the 16:20/);
  assert.equal(await metrics.locator('.metric').count(),0);
  await page.locator('#ff-language').selectOption('de');
  assert.match(await status.innerText(),/überschneidet sich mit der Pause/);
  await page.locator('#ff-language').selectOption('hu');
  assert.match(await status.innerText(),/átfed a 16:20/);
  const breakFile=await downloaded();
  assert.equal(breakFile.result.alternative.reason,'HOLD_STAFF_BREAK');
  await upload(breakFile,'HOLD');
  await panel.locator('input[value=balanced]').check();
  assert.equal(await metrics.locator('.metric').count(),3);
  await upload(await downloaded(),'PASS');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(width+': actual Friday export/import validates KPI parity, tamper, missing origin and held run in HU/DE/EN PASS');
  await context.close();
 }
} finally { await browser.close(); }
