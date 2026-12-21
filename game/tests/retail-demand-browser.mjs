/** Browser checks at the application's real Forecast and Decisions entry points. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const output=process.env.FF_QA_DIR;
const url=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=url?{server:url.origin,username:url.username?decodeURIComponent(url.username):undefined,password:url.password?decodeURIComponent(url.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
if(output)await mkdir(output,{recursive:true});
try {
  for(const [name,width,height] of [['desktop',1370,960],['mobile',390,844]]){
    const c=await browser.newContext({viewport:{width,height},locale:'hu-HU',ignoreHTTPSErrors:!!proxy});
    await c.route('**/*',r=>{
      const target=r.request().url();
      return target.startsWith(origin)&&!target.includes('store3d.bundle.js')?r.continue():r.abort();
    });
    const page=await c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack||String(e)));
    const lang=page.locator('#ff-language');
    const go=(screen)=>page.goto(new URL('?screen='+screen+'&lang=hu&analysis='+(screen==='forecast'?'traffic':'baskets'),origin).href,{waitUntil:'domcontentloaded'});
    await go('forecast');
    const traffic=page.locator('ff-retail-demand[kind=traffic]');
    await traffic.getByRole('heading',{name:'Bolti csúcsok és felkészülés'}).waitFor();
    assert.match(await traffic.locator('.metric').first().textContent(),/16:45.*20/);
    await traffic.locator('[data-config=store]').selectOption('FF-19');
    assert.match(await traffic.locator('.metric').first().textContent(),/12:15.*20/);
    await traffic.locator('[data-config=capacity]').fill('90');
    await traffic.locator('[data-config=capacity]').press('Tab');
    assert.match(await traffic.locator('.metric').nth(2).textContent(),/Nincs jelzés/);
    await lang.selectOption('de');
    await traffic.getByRole('heading',{name:'Stoßzeiten und Vorbereitung'}).waitFor();
    assert.equal(await traffic.locator('[data-config=store]').inputValue(),'FF-19');
    assert.equal(await traffic.locator('[data-config=capacity]').inputValue(),'90');
    assert.match(await traffic.locator('.metric').nth(2).textContent(),/Kein Hinweis/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(output){
      await traffic.getByRole('heading',{name:'Stoßzeiten und Vorbereitung'}).evaluate(el=>{window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-105,behavior:'instant'});});
      await page.screenshot({path:output+'/'+name+'-footfall-de.png'});
    }
    await go('decision');
    const basket=page.locator('ff-retail-demand[kind=baskets]');
    await basket.getByRole('heading',{name:'Kosárérték és polcfeltöltés'}).waitFor();
    assert.match(await basket.locator('.metric').nth(1).textContent(),/2\s?520/);
    await basket.locator('[data-config=store]').selectOption('FF-23');
    assert.match(await basket.locator('.metric').nth(1).textContent(),/3\s?480/);
    await basket.locator('[data-config=group]').selectOption('weekend');
    assert.match(await basket.locator('.metric').nth(1).textContent(),/3\s?720/);
    await lang.selectOption('en');
    await basket.getByRole('heading',{name:'Basket spend and restocking'}).waitFor();
    assert.equal(await basket.locator('[data-config=group]').inputValue(),'weekend');
    assert.match(await basket.locator('.highlight').textContent(),/Check first:.*08:55.*09:15/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(output){
      await basket.getByRole('heading',{name:'Basket spend and restocking'}).evaluate(el=>{window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-105,behavior:'instant'});});
      await page.screenshot({path:output+'/'+name+'-baskets-en.png'});
    }
    assert.deepEqual(errors,[]);
    console.log(name+': real Forecast & Decision routes, profiles, thresholds, shelves, localization and fit PASS');
    await c.close();
  }
} finally { await browser.close(); }
