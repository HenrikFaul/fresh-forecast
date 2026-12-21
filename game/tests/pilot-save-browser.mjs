/** FF-112: actual three-day pilot + reload/legacy save + isolated example links. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for(const [w,h] of [[1370,960],[390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},ignoreHTTPSErrors:!!proxy});
    await c.route('**/*',r=>r.request().url().startsWith(origin)&&!r.request().url().includes('store3d.bundle.js')?r.continue():r.abort());
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    const go=async q=>assert.equal((await p.goto(new URL(q,origin).href,{waitUntil:'domcontentloaded'})).status(),200);
    const saved=()=>p.evaluate(()=>localStorage.getItem('ff-save-v1'));
    const state=()=>p.evaluate(()=>{const g=__FF_QA__.getState();return {day:g.dayIndex,phase:g.phase,correct:g.boardroomCorrect,total:g.boardroomTotal,mode:g.mode};});
    const tap=selector=>p.locator(selector).evaluate(el=>el.click());
    const incident=async ()=>{
      for(let j=0;j<5&&await p.locator('.sec-choice').count();j++){
        await tap('.sec-choice:first-of-type');await p.waitForTimeout(100);
      }
      const c=p.locator('.incident-choice, .drift-choice').first();
      if(await c.count())await c.evaluate(el=>el.click());
    };
    await go('?lang=hu');
    await p.locator('#playFull').click();
    assert.equal((await state()).mode,'full');
    for(let d=0;d<3;d++){
      await incident();
      await tap('#toForecast'); await tap('#toDecision');
      await p.locator('[data-order]').first().fill('55');
      if(d===0){
        const original=await saved();
        await go('?screen=forecast&analysis=traffic&day=3&lang=de');
        assert.equal((await state()).day,2);
        await p.locator('[data-analysis=traffic] ff-retail-demand').waitFor();
        assert.equal(await saved(),original,'a display-only deep link overwrote the saved pilot');
        await go('?lang=de');await p.locator('#continueBtn').click();
        assert.equal((await state()).day,0);
        assert.equal(await p.locator('[data-order]').first().inputValue(),'55');
      }
      await tap('#openStore');await p.locator('#ff3dError').waitFor();
      await tap('#skipStore');await tap('#toBoardroom');
      const answer=p.locator('.board-choice').first();
      await answer.evaluate(el=>el.click());
      assert.equal((await state()).total,d+1);
      const scored=await state();
      const checkpoint=JSON.parse(await saved());
      assert.equal(checkpoint.boardroomTotal,d+1);
      const lang=['hu','de','en'][d];
      await go('?lang='+lang);await p.locator('#continueBtn').click();
      assert.equal((await state()).phase,'boardroom');
      assert.deepEqual(await state(),scored);
      assert.equal(await p.locator('.board-choice[aria-checked=true]').count(),1);
      assert.equal(await p.locator('#boardNext').isEnabled(),true);
      await p.locator('.board-choice').nth(1).evaluate(el=>el.click());
      assert.deepEqual(await state(),scored);
      if(d===1){
        // Emulate old v1 known totals without stored choice identity.
        await p.evaluate(()=>{const key='ff-save-v1',s=JSON.parse(localStorage.getItem(key));delete s.boardroomAnswers;localStorage.setItem(key,JSON.stringify(s));});
        await go('?lang=de');await p.locator('#continueBtn').click();
        assert.equal(await p.locator('#boardNext').isEnabled(),true);
        assert.equal(await p.locator('.board-choice[aria-checked=true]').count(),0);
        await p.locator('.board-choice').nth(1).evaluate(el=>el.click());
        assert.deepEqual(await state(),scored);
      }
      await p.locator('#boardNext').click();
    }
    assert.equal((await state()).phase,'final');
    assert.equal((await state()).total,3);
    await go('?lang=hu');await p.locator('#continueBtn').click();
    assert.equal((await state()).phase,'final');
    assert.equal((await state()).total,3);
    await p.locator('#brandBtn').click();
    await p.locator('#discardSave').click();
    assert.equal(await saved(),null);
    assert.deepEqual(errors,[]);
    console.log(w+': three days, exact-once scores, locale/reload, legacy, example isolation and discard PASS');
    await c.close();
  }
} finally { await browser.close(); }
