/** Public UI audit across HU, DE and EN. Serve game/ as FF_TEST_ORIGIN. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8898/';
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
 proxy,args:['--no-sandbox','--disable-dev-shm-usage']});
const routes=['','how','dataroom','ops','mlops','help','catalog','livestore','integration','intelligence',
 'security','copilot','briefing','forecast','decision','store','dashboard','boardroom','final'];
const authored={
 hu:{live:'● ÉLŐ',egress:'Nem engedélyezett kimenő végpontot észleltünk.',difficulty:'A kereslet és a költségkeret a valósághoz közelebb áll.',incident:'Kiszivárgott belépési adatok tömeges kipróbálása',ticker:'Adatgyűjtés · T1119'},
 de:{live:'● LIVE',egress:'Nicht freigegebenes Ziel für ausgehenden Datenverkehr erkannt.',difficulty:'Nachfrage und Budget sind realistischer angesetzt.',incident:'Automatisierte Anmeldeversuche mit gestohlenen Zugangsdaten',ticker:'Datensammlung · T1119'},
 en:{live:'● LIVE',egress:'Unapproved egress endpoint detected',difficulty:'Realistic volatility and budget',incident:'Credential stuffing on the loyalty API:',ticker:'Collection · T1119'}
};
try {
 for(const [lang,width,height] of [['hu',1366,900],['de',390,844],['en',1366,900]]){
  const c=await browser.newContext({viewport:{width,height},ignoreHTTPSErrors:!!proxy});
  await c.route('**/*',r=>{
   const url=r.request().url();
   return url.startsWith(origin)&&!url.includes('store3d.bundle.js')&&!url.includes('/assets/')?r.continue():r.abort();
  });
  const errors=[];
  for(const screen of routes){
   const p=await c.newPage();p.on('pageerror',e=>errors.push([screen,e.message]));
   const params=new URLSearchParams({lang,screen,day:'2',mode:'full'});
   const response=await p.goto(new URL('?'+params,origin).href,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,screen);
   assert.equal(await p.locator('html').getAttribute('lang'),lang,screen);
   await p.waitForFunction(()=>window.FFL10n&&document.querySelector('main').textContent.trim().length>20);
   await p.waitForFunction(lang=>document.querySelector('#ff-language').value===lang,lang);
   const main=p.locator('main');
   const copy=authored[lang];
   if(!screen){
    assert.equal(await main.locator('.app-titlebar').count(),1);
    assert.equal(await main.locator('.app-title').textContent(),'Lidl - Data & Ai Specialist job application  - Faul Henrik - 2026.12.22.');
    assert.equal(await main.locator('.app-title-sub').count(),0);
    assert.match(await main.locator('.hero-art .frame > img').getAttribute('src'),/key-art-store/);
    const menu=p.locator('#ff-language');
    for(const trial of ['de','hu','en',lang]){
     await menu.selectOption(trial);
     assert.equal(await p.locator('html').getAttribute('lang'),trial);
     assert.equal(await main.locator('.app-titlebar').count(),1);
    assert.equal(await main.locator('.app-title').textContent(),'Lidl - Data & Ai Specialist job application  - Faul Henrik - 2026.12.22.');
    assert.equal(await main.locator('.app-title-sub').count(),0);
    }
   }
   if(screen==='livestore'||screen==='store')assert.equal(await main.locator('.live-dot').first().textContent(),copy.live);
   if(screen==='security')assert.ok((await main.textContent()).includes(copy.egress),lang);
   if(screen==='briefing'){
    const briefing=await main.textContent();
    assert.ok(briefing.includes(copy.ticker),lang);
    assert.ok(briefing.includes(copy.difficulty),lang);
   }
   if(screen==='dashboard'){
    const dashboard=await main.textContent();
    assert.ok(dashboard.includes(copy.incident),lang);
    if(lang!=='en'){
     assert.doesNotMatch(dashboard,/is in today’s profit|Pilot security score:/);
     assert.ok(dashboard.includes(lang==='hu'?'Biztonsági pontszám:':'Sicherheitspunktzahl:'),lang);
    }
   }
   if(screen==='ops'){
    assert.match(await main.textContent(),/GET \/api\/health|GET[\s\S]*\/api\/health/);
    assert.equal(await p.evaluate(()=>FFL10n.t('simulate_day')),'simulate_day');
   }
   await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log(lang+': '+routes.length+' entry points; preserved storefront, switch, status, incident and technical ID checks PASS');
  await c.close();
 }
} finally { await browser.close(); }
