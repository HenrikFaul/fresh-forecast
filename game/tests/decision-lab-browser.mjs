/** Run against served game root; Playwright and a Chromium executable are QA-only. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8792/';
const output=process.env.FF_QA_DIR;
if(output)await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const [name,width,height] of [['desktop',1370,960],['mobile',390,844]]){
  const c=await browser.newContext({viewport:{width,height},acceptDownloads:true});
  await c.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
  const p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  const home=await p.goto(origin,{waitUntil:'domcontentloaded'});
  assert.equal(home.status(),200);
  assert.equal(await p.locator('a[href*="decision-lab"]').count(),0);
  assert.equal(await p.locator('#liveSales').count(),0);
  await p.locator('#playRecruiter').click();
  await p.locator('#toForecast').waitFor();
  for(let i=0;i<5 && await p.locator('.sec-choice').count();i++){
    await p.locator('.sec-choice').first().click();await p.waitForTimeout(300);
  }
  const incident=p.locator('.incident-choice, .drift-choice').first();
  if(await incident.count())await incident.click();
  await p.locator('#toForecast').click();
  await p.getByText('Péntek, 16:00 · Bolti csúcsterhelés',{exact:true}).waitFor();
  assert.equal(await p.locator('ff-shift-panel .slot').count(),8);
  await p.getByLabel('Mintabolt').selectOption('ff-12');
  await p.locator('#toDecision').click();
  assert.equal(await p.getByLabel('Mintabolt').inputValue(),'ff-12');
  await p.getByLabel('Mintabolt').selectOption('ff-07');
  assert.equal(new URL(p.url()).pathname,new URL(origin).pathname);
  assert.equal(await p.locator('.dec-card').count(),12);
  assert.equal(await p.locator('ff-shift-panel .metric').count(),3);
  assert.match(await p.locator('[data-shift=metrics]').innerText(),/−25|\-25/);
  if(output)await p.screenshot({path:output+'/'+name+'.png',fullPage:true,animations:'disabled'});
  await p.getByText('Kosarak és műszak alakulása',{exact:true}).click();
  assert.match(await p.locator('[data-shift=basket-summary]').innerText(),/medián/);
  await p.getByRole('radio',{name:/Korábbi feltöltés/}).check();
  assert.match(await p.locator('[data-shift=decision-status]').innerText(),/javul az elérhetőség, de nő a várakozás/);
  await p.getByText('Számítás és ellenőrzés',{exact:true}).click();
  const save=p.waitForEvent('download');
  await p.getByRole('button',{name:/Futás letöltése/}).click();
  const d=await save;
  const receipt=JSON.parse(await readFile(await d.path(),'utf-8'));
  assert.equal(receipt.dataClass,'synthetic');assert.equal(receipt.result.alternative.policyId,'refill');
  assert.equal(receipt.result.alternative.metrics.paid,110);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.getByLabel('Mintabolt').selectOption('ff-25');
  await p.getByRole('radio',{name:/Plusz kassza/}).check();
  assert.match(await p.locator('ff-shift-panel').getByRole('status').innerText(),/kasszára jogosult/);
  await p.getByRole('radio',{name:/Korábbi feltöltés/}).check();
  assert.equal(await p.locator('.metric').count(),3);
  await p.getByLabel('Mintabolt').selectOption('ff-19');
  assert.match(await p.locator('ff-shift-panel').getByRole('status').innerText(),/Nincs ajánlás/);
  assert.equal(await p.locator('.metric').count(),0);
  assert.equal(await p.locator('[data-shift=basket-insights]').isVisible(),false);
  assert.equal(await p.locator('#openStore').isEnabled(),true);
  assert.equal(await p.locator('.dec-card').count(),12);
  await p.locator('#backForecast').click();
  assert.equal(await p.getByLabel('Mintabolt').inputValue(),'ff-19');
  assert.deepEqual(errors,[]);
  console.log(name+': recruiter → Forecast → Decision → KPI → JSON → HOLD → Forecast PASS');
  await c.close();
 }
} finally { await browser.close(); }
