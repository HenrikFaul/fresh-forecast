/** FF-106: existing Forecast and Intelligence routes plus in-place locale switching. */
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
  for(const width of [1370,390]) {
    const c=await browser.newContext({viewport:{width,height:844},ignoreHTTPSErrors:!!proxy});
    await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    for(const screen of ['forecast','intelligence']) {
      const response=await p.goto(new URL('?screen='+screen+'&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200);
      const panel=p.locator('[data-ff-validation]');
      await panel.getByRole('heading',{name:'Keresleti előrejelzés és visszamérés'}).waitFor();
      assert.match(await panel.innerText(),/Pozitív keresletű tesztnapok: 7\/7/);
      assert.equal(await panel.locator('table').first().locator('tbody tr').count(),2);
      assert.match(await panel.locator('table').first().innerText(),/Előző hét azonos napja \(viszonyítási alap\)/);
      await panel.getByText('Hogyan mértük?',{exact:true}).click();
      assert.match(await panel.locator('details').innerText(),/8–14.*15–21.*22–28/);
      await p.locator('#ff-language').selectOption('de');
      await panel.getByRole('heading',{name:'Absatzprognose und Modellprüfung'}).waitFor();
      assert.equal(await panel.locator('details').getAttribute('open'),'');
      assert.match(await panel.locator('details').innerText(),/Separater Testzeitraum: 22–28/);
      await p.locator('#ff-language').selectOption('en');
      await panel.getByRole('heading',{name:'Demand forecast and validation'}).waitFor();
      assert.match(await panel.innerText(),/Test days inside the range: [0-7]\/7/);
      assert.match(await panel.innerText(),/cannot establish reliable coverage/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if(screen==='intelligence')assert.match(await p.locator('[data-ff-validation-note]').innerText(),/Empirical range/);
    }
    assert.deepEqual(errors,[]);
    console.log(width+': Forecast & Intelligence independent holdout, localized model metrics, preserved details and layout PASS');
    await c.close();
  }
} finally { await browser.close(); }
