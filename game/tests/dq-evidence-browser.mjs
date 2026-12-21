/** Browser checks through the existing Data Room route; no backend claim. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8809/';
const proxy=process.env.FF_TEST_PROXY;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
 proxy:proxy?{server:proxy}:undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const width of [1370,390]){
  const context=await browser.newContext({viewport:{width,height:844},acceptDownloads:true,ignoreHTTPSErrors:!!proxy});
  await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const response=await page.goto(new URL('?screen=dataroom&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  const panel=page.locator('ff-dq-evidence');
  await panel.getByRole('heading',{name:/a nyugtasorok ellenőrzése/}).waitFor();
  assert.match(await panel.locator('.hint').innerText(),/17 \+ 2 \+ 6 \+ 2 = 27/);
  await panel.locator('summary').click();
  assert.equal(await panel.locator('tbody tr').count(),27);
  const selector=panel.locator('#dq-cutoff');
  await selector.selectOption('backfill');
  assert.match(await panel.locator('.hint').innerText(),/19 \+ 2 \+ 6 \+ 0 = 27/);
  await page.locator('#ff-language').selectOption('de');
  await panel.getByRole('heading',{name:/Qualität der Bonpositionen/}).waitFor();
  assert.equal(await selector.inputValue(),'backfill');
  assert.equal(await panel.locator('details').getAttribute('open'),'');
  await page.locator('#ff-language').selectOption('en');
  const resulting=page.waitForEvent('download');
  await panel.getByRole('button',{name:'Export evidence (JSON)'}).click();
  const file=await resulting;
  assert.equal(file.suggestedFilename(),'fresh-forecast-dq-backfill.json');
  const results=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(results.fixtureId,'FF-DQ-POS-01/v1');
  assert.equal(results.bronzeRows,27);
  assert.equal(results.backfillRows,2);
  assert.equal(results.revenueHuf,27420);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log(width+': Data Room DQ cutoff, quarantine, HU/DE/EN and JSON export PASS');
  await context.close();
 }
} finally { await browser.close(); }
