import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const {FF_CATALOG}=createRequire(import.meta.url)('../catalog-data.js');
const selected=new Set(['banana','tomato','apple','croissant','bread','muffin','milk','yogurt','kefir','chicken','ham','salami','icecream','pizza','fries','water','cola','orange-juice','milk-chocolate','honey','wafer']);
const packPaths=new Set(FF_CATALOG.filter(p=>selected.has(p.id)).map(p=>'/'+p.image));
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8809/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 for(const [width,plate] of (process.env.FF_PLATE_ONLY==='1'?[[390,true]]:process.env.FF_3D_ONLY==='1'?[[1280,false]]:[[1280,false],[390,true]])){
  const c=await browser.newContext({viewport:{width,height:840}});
  await c.route('**/*',r=>{
   const url=r.request().url(),path=new URL(url).pathname;
   if(!url.startsWith(origin)||plate&&url.includes('store3d.bundle.js'))return r.abort();
   // Load actual picked catalogue textures, GLBs and all non-asset code. Skip unrelated decorations.
   if(/\/assets\/.+\.(?:png|webp|svg)$/i.test(path)&&!packPaths.has(path))return r.abort();
   return r.continue();
  });
  await c.addInitScript(()=>{
   let raf=new Map(),seq=0,stamp=0;
   window.requestAnimationFrame=f=>{raf.set(++seq,f);return seq;};
   window.cancelAnimationFrame=id=>raf.delete(id);
   window.testFrames=n=>{for(let i=0;i<n;i++){const old=raf;raf=new Map();stamp=Math.max(performance.now(),stamp+100);for(const cb of old.values())cb(stamp);}};
  });
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  const response=await p.goto(new URL('?screen=livestore&lang=hu',origin).href,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
  console.log('loaded page',width);await p.waitForFunction(plate?()=>window.__ffSim?.plate:()=>window.__ffSim?.agents?.filter(a=>a.body?.glb).length>=12,{},{timeout:100000,polling:150});
  console.log('engine ready',width);if(!plate)await p.evaluate(()=>{__ffSim.speed=0;FF3D.fastForward(8);__ffSim.speed=1;testFrames(1);__ffSim.speed=0;});
  else await p.evaluate(()=>{__ffSim.speed=4;testFrames(65);__ffSim.speed=0;});
  console.log('frames complete',width);assert.ok(await p.evaluate(()=>FFBasket.snapshot(__ffSim.agents).length>0),'seeded picks occurred');
  await p.waitForFunction(()=>{
    const active=FFBasket.snapshot(__ffSim.agents),value=active.reduce((a,b)=>a+b.value,0);
    return value>0&&document.querySelector('#lsUnpaid').textContent===FFL10n.currency(value,'EUR',2)&&
     document.querySelectorAll('#lsBasketList .ls-basket-row').length===active.length;
  },{},{timeout:30000,polling:150});
  await p.waitForFunction(()=>__ffSim.plate||__ffSim.agents.some(a=>a.prop?.getObjectByName('cargo')?.children.some(m=>m.visible&&m.material.map?.image?.complete)),{},{timeout:30000,polling:150});
  const result=await p.evaluate(()=>{
   const sim=__ffSim,active=FFBasket.snapshot(sim.agents),value=active.reduce((a,b)=>a+b.value,0);
   return {threeD:!sim.plate,value,rendered:document.querySelector('#lsUnpaid').textContent,forecast:document.querySelector('#lsDayForecast').textContent,
     active:active.length,rows:document.querySelectorAll('#lsBasketList .ls-basket-row').length,assets:active.flatMap(b=>b.images).every(id=>Boolean(FFBasket.image(id))),
     catalogTexture:sim.plate||sim.agents.some(a=>a.prop?.getObjectByName('cargo')?.children.some((m,i)=>{
       const id=a.cargoImages?.[i+(a.state==='queue'?(a.scanned||0):Math.max(0,a.pickedItems-6))];
       const src=FFBasket.image(id);
       return m.visible&&src&&m.material.map?.image?.src?.includes(src);
     })),
     labels:sim.plate||!!document.querySelector('.ff3d-basket-value')};
  });
  assert.equal(result.threeD,!plate);assert.ok(result.value>0);assert.ok(result.active>0&&result.rows>0);assert.ok(result.assets&&result.catalogTexture&&result.labels,JSON.stringify(result));assert.notEqual(result.forecast,'—');
  const errorBefore=errors.slice();assert.deepEqual(errorBefore,[]);
  if(process.env.FF_SCREENSHOT_PREFIX){
    await p.locator('#lsBasketList').evaluate(e=>e.closest('details').open=true);
    await p.screenshot({path:process.env.FF_SCREENSHOT_PREFIX+'-'+width+'-page.png',fullPage:true,timeout:60000});
    await p.locator('#stage').screenshot({path:process.env.FF_SCREENSHOT_PREFIX+'-'+width+'-stage.png',timeout:60000});
  }
  await p.goto(new URL('?screen=decision&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  assert.ok(await p.locator('.dec-head img').first().getAttribute('src').then(x=>x.startsWith('assets/sprites/v14/')), 'decision card should use actual catalogue art');
  console.log(width, JSON.stringify(result));await c.close();
 }
}finally{await browser.close();}
