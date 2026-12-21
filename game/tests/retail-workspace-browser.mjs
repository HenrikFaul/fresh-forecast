import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const output=process.env.FF_QA_DIR;
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
if(output)await mkdir(output,{recursive:true});
try {
  for(const [w,h] of [[1370,960],[390,844]]){
    const c=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',acceptDownloads:true,ignoreHTTPSErrors:!!proxy});
    await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    const go=async q=>assert.equal((await p.goto(new URL(q,origin).href,{waitUntil:'domcontentloaded'})).status(),200);
    await go('?lang=hu');
    const art=p.locator('.hero-art .frame > img');
    await art.waitFor();assert.match(await art.getAttribute('src'),/key-art-store/);
    await go('?screen=forecast&analysis=traffic&lang=hu');
    const traffic=p.locator('[data-analysis=traffic] ff-retail-demand');
    const sel=traffic.locator('[data-config=store]');
    const threshold=traffic.locator('[data-config=capacity]');
    await threshold.fill('14'); await threshold.press('Tab');
    const rushes=traffic.locator('[data-rush-windows] li');
    assert.match(await rushes.nth(0).innerText(),/08:45–09:45.*08:25/);
    assert.match(await rushes.nth(1).innerText(),/15:45–18:00.*15:25/);

    await sel.selectOption('FF-19');
    const snapshot=await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions));
    for (const id of ['mix','month']){
      await p.locator('[data-analysis='+id+'] > summary').click();
      await p.locator('[data-analysis='+id+'] ff-retail-segments table').first().waitFor();
    }
    const lang=p.locator('#ff-language');
    await lang.selectOption('de');
    assert.equal(await sel.inputValue(),'FF-19');
    assert.match(await p.locator('[data-analysis=mix]>summary').innerText(),/Einkaufskorb/);
    assert.equal(await p.evaluate(()=>JSON.stringify(__FF_QA__.getState().decisions)),snapshot);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(output){
      await p.locator('[data-analysis=traffic]>summary').evaluate(e=>e.scrollIntoView());
      await p.screenshot({path:output+'/forecast-'+w+'.png',animations:'disabled'});
    }
    await go('?screen=decision&analysis=baskets&lang=en');
    const basket=p.locator('[data-analysis=baskets] ff-retail-demand');
    await basket.locator('[data-config=store]').selectOption('FF-23');
    const range=p.locator('[data-order]').first();
    await range.fill('55');
    const before=await range.inputValue();
    for(const id of ['assortment','promotion']){
      await p.locator('[data-analysis='+id+'] > summary').click();
      await p.locator('[data-analysis='+id+'] ff-retail-segments .ff-seg-cards').waitFor();
    }
    const promo=p.locator('[data-analysis=promotion] ff-retail-segments');
    const discount=promo.locator('[data-seg-key=discount]');
    await discount.fill('26'); await discount.press('Tab');
    const uplift=promo.locator('[data-seg-key=uplift]');
    await uplift.fill('50'); await uplift.press('Tab');
    const controlLimit=promo.locator('[data-promo-control-limit]');
    assert.match(await controlLimit.innerText(),/exceeds the control range/);
    assert.match(await promo.innerText(),/55\.18/);
    await lang.selectOption('de');
    assert.match(await controlLimit.innerText(),/außerhalb des Einstellbereichs/);
    await lang.selectOption('hu');
    assert.match(await controlLimit.innerText(),/kívül van a beállítható tartományon/);
    assert.match(await promo.innerText(),/55,18/);
    assert.equal(await discount.inputValue(),'26');
    assert.equal(await uplift.inputValue(),'50');
    await discount.fill('50'); await discount.press('Tab');
    assert.equal(await controlLimit.count(),0);
    assert.match(await promo.innerText(),/Nem érhető el ebben a modellben/);
    assert.equal(await basket.locator('[data-config=store]').inputValue(),'FF-23');
    assert.equal(await range.inputValue(),before);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(output){
      await p.locator('[data-analysis=baskets] > summary').evaluate(e=>e.scrollIntoView());
      await p.screenshot({path:output+'/baskets-'+w+'.png',animations:'disabled'});
    }
    await go('?screen=dataroom&lang=de');
    const dl=p.waitForEvent('download');
    await p.getByRole('button',{name:'Tageswerte je Filiale herunterladen (CSV)'}).click();
    const file=await dl;
    assert.equal(file.suggestedFilename(),'leda-retail-2026-autumn-v1-daily.csv');
    const csv=(await readFile(await file.path(),'utf8')).trim().split('\n');
    assert.equal(csv[0],'dataset,storeId,date,visitors,receipts,units,revenue_huf,product_contribution_huf');
    assert.equal(csv.length,365);
    assert.equal(new Set(csv.slice(1).map(l=>l.split(',').slice(1,3).join(','))).size,364);
    assert.equal(csv.slice(1).reduce((s,l)=>s+Number(l.split(',')[4]),0),83631);
    assert.deepEqual(errors,[]);
    console.log(w+': restored artwork; six analyses, locale and order retention, and 364-row CSV PASS');
    await c.close();
  }
} finally {await browser.close();}
