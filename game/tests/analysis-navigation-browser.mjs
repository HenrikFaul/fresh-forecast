/** Normal landing and More tools navigation across all independent analyses, no manual deep-link entry. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
const labels={hu:['Üzlethálózati elemzések','Forgalmi csúcsok','Futás visszaellenőrzése'],en:['Store network analyses','Traffic peaks','Verify a run'],de:['Filialnetzanalysen','Spitzenzeiten','Lauf überprüfen']};
const cases=[
 ['traffic','ff-retail-demand'],['coverage','ff-geo-coverage'],['mix','ff-retail-segments'],['month','ff-retail-segments'],
 ['baskets','ff-retail-demand'],['assortment','ff-retail-segments'],['bundle','ff-recipe-bundle'],['promotion','ff-retail-segments'],
 ['friday','[data-shift="metrics"]'],['replay','[data-shift="replay-file"]']
];
try{
 for(const width of [1370,390]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',ignoreHTTPSErrors:!!proxy});
  await context.route('**/*',r=>!r.request().url().startsWith(origin)||(/\/assets\/.*\.(png|webp|svg)(?:\?|$)/i.test(r.request().url())&&!r.request().url().includes('key-art-store.webp'))?r.abort():r.continue());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const saved=()=>page.evaluate(()=>localStorage.getItem('ff-save-v1'));
  const checkPublic=async()=>assert.equal(await page.locator('a[href*="github.com/HenrikFaul/fresh-forecast"],a[href*="manual/fresh-forecast-manual"]').count(),0);
  assert.equal((await page.goto(new URL('?lang=hu',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
  await page.waitForFunction(()=>document.querySelector('.hero-art .frame img').naturalWidth===1219);
  await page.locator('#playFull').click();
  assert.ok(await saved(),'real saved pilot exists');
  await page.locator('#brandBtn').click();
  const original=await saved();
  for(const lang of ['hu','en','de']){
   await page.locator('#ff-language').selectOption(lang);
   await page.locator('[data-analysis-home]').click();
   await page.waitForFunction(()=>location.hash==='#retail-analysis-index');
   const index=page.locator('ff-analysis-nav');
   assert.equal(await index.locator('h2').innerText(),labels[lang][0]);
   assert.equal(await index.locator('[data-analysis-link]').count(),10);
   assert.equal(await index.locator('[data-analysis-link=traffic] b').innerText(),labels[lang][1]);
   assert.equal(await index.locator('[data-analysis-link=replay] b').innerText(),labels[lang][2]);
   if(lang==='hu')assert.equal(await index.locator('[data-analysis-link=mix] b').innerText(),'A kosarak összetétele');
   assert.equal(await page.locator('.app-title').textContent(),'Lidl - Data & Ai Specialist job application  - Faul Henrik - 2026.12.22.');
   assert.equal(await page.locator('.app-title-sub').count(),0);
   assert.equal(await page.locator('.hero-art .frame > img').count(),1,'approved hero remains');
   // Normal menu entry, then all cards through their UI links.
   await page.locator('.nav-more > summary').click();
   assert.equal(await page.locator('[data-nav=retail]').innerText(),labels[lang][0]);
   await page.locator('[data-nav=retail]').click();
   await page.waitForURL(u=>u.searchParams.get('analysis')==='nav'&&u.searchParams.get('lang')===lang);
   await page.waitForFunction(()=>document.getElementById('retail-analysis-index')?.getBoundingClientRect().top<innerHeight);
   for(const [id,panel] of cases){
    await page.locator('[data-analysis-link='+id+']').click();
    await page.waitForURL(u=>u.searchParams.get('analysis')===id&&u.searchParams.get('lang')===lang&&u.hash==='#analysis-'+id);
    const target=page.locator('#analysis-'+id);
    await target.locator(panel).first().waitFor({state:'visible',timeout:30000});
    await page.waitForFunction(id=>{
      const target=document.getElementById('analysis-'+id);if(!target)return false;
      const r=target.getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect().bottom;
      return r.top>=h-4&&r.top<Math.min(innerHeight-10,h+220)&&(target.tagName!=='DETAILS'||target.open);
    },id,{timeout:10000});
    const namesById={'FF-07':'Budapest – Örs vezér tere','FF-12':'Budapest – Gazdagrét','FF-19':'Budapest – Váci út','FF-23':'Dunakeszi – Fóti út','FF-25':'Budapest – Kelenföld','FF-26':'Budapest – Újpest-központ'};
    const selector={traffic:'[data-config=store]',coverage:'[data-geo=a]',mix:'[data-seg-key=mixStore]',month:'[data-seg-key=store]',baskets:'[data-config=store]',bundle:'[data-recipe-store]',promotion:'[data-seg-key=store]',friday:'[data-shift=store]'}[id];
    if(selector){
     const options=await target.locator(selector+' option').evaluateAll(nodes=>nodes.map(n=>[n.value,n.textContent]));
     assert.ok(options.some(([value])=>value.toUpperCase()==='FF-07'));
     for(const [value,name] of options){
      if(!namesById[value.toUpperCase()])continue;
      assert.ok(name.startsWith(namesById[value.toUpperCase()]),id+' '+lang+' '+name);
      assert.ok(!/^FF-\d+/i.test(name),'model ID is not a primary label');
     }
    }
    assert.equal(await saved(),original,'saved pilot must stay byte-for-byte unchanged');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal page overflow: '+id+' '+lang+' '+width);
    await checkPublic();
   }
   await page.locator('#brandBtn').click();
   await page.locator('[data-nav=help]').first().click();
   assert.equal(await page.locator('ff-analysis-nav [data-analysis-link]').count(),10);
   await checkPublic();
   await page.locator('#brandBtn').click();
   console.log(width,lang,'normal nav → all 10 targets, scroll, locale, pilot retained PASS');
  }
  for(const screen of ['dataroom','integration','final','help']){
   await page.goto(new URL('?screen='+screen+'&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
   await checkPublic();
  }
  assert.equal(await saved(),original);
  assert.deepEqual(errors,[]);
  await context.close();
 }
}finally{await browser.close();}
