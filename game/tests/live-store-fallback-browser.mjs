/** Browser checks for Live Store fallback. Serve game/ as FF_TEST_ORIGIN. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
 args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const [width,height] of [[390,844],[1370,960]]){
  const c=await browser.newContext({viewport:{width,height},locale:'en-GB'});
  let bundleAttempts=0;
  await c.route('**/*',r=>{
    const url=r.request().url();
    if(url.includes('store3d.bundle.js')){bundleAttempts++;return r.abort();}
    return url.startsWith(origin)?r.continue():r.abort();
  });
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('?lang=en',origin).href,{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>FF_PRICE.setLevelPct(49.5));
  await p.locator('#showcaseLive').click();
  await p.locator('#ff3dError').waitFor();
  await p.setViewportSize({width:width+15,height});
  await p.locator('.topnav [data-nav=catalog]').click();
  assert.equal(await p.locator('#ffc-level-range').inputValue(),'49.5');
  await p.locator('.topnav [data-nav=livestore]').click();
  await p.locator('#ff3dError').waitFor();
  assert.equal(await p.locator('#lsZoomRange').isDisabled(),true);
  assert.equal(await p.locator('#lsPrice').inputValue(),'49.5');
  assert.match(await p.locator('#lsPriceVal').innerText(),/\+49\.5%/);
  const names=[];
  for(let i=0;i<4;i++){await p.locator('#lsCamNext').click();names.push(await p.locator('#lsCamName').innerText());}
  assert.deepEqual(names,['📷 Entrance','📷 Bakery','📷 Overview','📷 Entrance']);
  assert.equal(await p.evaluate(()=>__ffSim.camera),1);
  await p.locator('[data-lsspeed="0"]').click();
  await p.locator('#lsCashiers').evaluate(el=>{el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));});
  const oldUrl=p.url();
  const priorAttempts=bundleAttempts;
  await p.locator('#ff3dRetry').click();
  await p.waitForFunction(()=>window.__ffSim?.plate===true&&!!document.getElementById('ff3dError'));
  assert.equal(bundleAttempts,priorAttempts+1);
  assert.equal(p.url(),oldUrl);
  assert.equal(await p.evaluate(()=>__ffSim.speed),0);
  assert.equal(await p.locator('#lsPrice').inputValue(),'49.5');
  assert.equal(await p.locator('#lsCashiers').inputValue(),'4');
  await p.locator('#lsPlay').click();
  assert.equal(await p.evaluate(()=>__FF_QA__.getState().mode),'full');
  await p.setViewportSize({width,height});
  await p.waitForTimeout(100);
  assert.equal(await p.evaluate(()=>window.__ffSim),null);
  assert.deepEqual(errors,[]);
  console.log(width+': bounded camera views, non-destructive retry, price bounds, full pilot and resize cleanup PASS');
  await c.close();
 }
} finally { await browser.close(); }
