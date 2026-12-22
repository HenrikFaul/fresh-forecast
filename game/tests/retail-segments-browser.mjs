/** Browser checks through Forecast and Decisions; optional scratch-only markup injection for testing before integration. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const launch={executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']};
const browser=await chromium.launch(launch);
try{
 for(const width of [390,1370]){
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.route('**/*',async r=>{
   const url=r.request().url();
   if(!url.startsWith(origin)||url.includes('store3d.bundle')||url.includes('/assets/'))return r.abort();
   if(process.env.FF_SEGMENTS_INJECT&&new URL(url).pathname==='/'){
    const html=(await readFile(new URL('../index.html',import.meta.url),'utf8')).replace('</body>',`
     <link rel="stylesheet" href="retail-segments.css">
     <script type="module" src="retail-segments-ui.mjs"></script>
     <script>
      document.addEventListener('DOMContentLoaded',()=>{const screen=new URL(location.href).searchParams.get('screen');
       document.querySelector('main').insertAdjacentHTML('beforeend',screen==='forecast'
        ?'<ff-retail-segments view="mix"></ff-retail-segments><ff-retail-segments view="month"></ff-retail-segments>'
        :'<ff-retail-segments view="assortment"></ff-retail-segments><ff-retail-segments view="promotion"></ff-retail-segments>');
      });
     </script></body>`);
    return r.fulfill({contentType:'text/html',body:html});
   }
   return r.continue();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.stack||String(e)));
  const nav=async screen=>await page.goto(new URL('?screen='+screen+'&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  const inside=view=>page.locator('ff-retail-segments[view="'+view+'"]');
  async function open(view){
   const el=inside(view);
   if(!process.env.FF_SEGMENTS_INJECT){
    const wrapper=page.locator('ff-retail-workspace details[data-analysis="'+view+'"]');
    await wrapper.waitFor({state:'attached'});
    if(await wrapper.getAttribute('open')===null)await wrapper.locator(':scope > summary').click();
   }
   await el.waitFor({state:'attached'});
   const detail=el.locator('details');
   if(await detail.count()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
   await el.locator('[data-seg-body] p').first().waitFor();
   return el;
  }
  await nav('forecast');
  const mix=await open('mix');
  assert.match(await mix.locator('summary,h4').innerText(),/egyes környékeken/);
  assert.equal(await mix.locator('tbody tr').count(),16);
  await mix.locator('select[data-seg-key="mixStore"]').selectOption('FF-19');
  assert.equal(await mix.locator('tbody tr').count(),4);
  await mix.locator('select[data-seg-key="mixAge"]').selectOption('60+');
  assert.equal(await mix.locator('tbody tr').count(),1);
  assert.match(await mix.locator('tbody tr').innerText(),/Budapest – Váci út/s);
  await page.locator('#ff-language').selectOption('de');
  await mix.getByText('Frei von',{exact:true}).waitFor();
  assert.equal(await mix.locator('select[data-seg-key="mixAge"]').inputValue(),'60+');
  assert.equal(await mix.locator('select[data-seg-key="mixStore"]').inputValue(),'FF-19');
  await page.locator('#ff-language').selectOption('en');
  await mix.getByText('Free-from',{exact:true}).waitFor();
  const end=await open('month');
  assert.equal(await end.locator('tbody tr').count(),4);
  assert.ok(await end.locator('[data-signal="lower"]').count()>0);
  assert.ok(await end.locator('[data-signal="insufficient"]').count()>0);
  await end.locator('select[data-seg-key="store"]').selectOption('FF-12');
  await end.locator('select[data-seg-key="age"]').selectOption('18–29');
  assert.match(await end.locator('h3').innerText(),/Budapest – Gazdagrét.*18–29/);
  assert.match(await end.locator('.ff-seg-cards').innerText(),/−|-/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await nav('decision');
  const assortment=await open('assortment');
  assert.match(await assortment.locator('tbody tr').first().innerText(),/Budapest – Váci út/s);
  const promotion=await open('promotion');
  const first=await promotion.locator('.ff-seg-cards').first().innerText();
  await promotion.locator('input[data-seg-key="uplift"]').fill('25');
  await promotion.locator('input[data-seg-key="uplift"]').press('Tab');
  assert.notEqual(await promotion.locator('.ff-seg-cards').first().innerText(),first);
  await page.locator('#ff-language').selectOption('de');
  await promotion.getByText('Für die Gewinnschwelle nötig',{exact:true}).waitFor();
  assert.equal(await promotion.locator('input[data-seg-key="uplift"]').inputValue(),'25');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(width+': mix controls, month matrix, ranked stores, promo scenario, localization and responsive layout passed');
  await context.close();
 }
}finally{await browser.close();}
