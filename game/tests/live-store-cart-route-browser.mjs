import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8809/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 const c=await browser.newContext({viewport:{width:1280,height:840}});
 // Ignore unrelated art while loading the actual published scene and brain.
 await c.route('**/*',r=>{
  const u=r.request().url();
  if(process.env.FF_TEST_BUNDLE&&u.includes('/store3d.bundle.js'))return r.fulfill({path:process.env.FF_TEST_BUNDLE,contentType:'text/javascript'});
  return u.startsWith(origin)&&(!u.includes('/assets/')||u.includes('.json'))?r.continue():r.abort();
 });
 await c.addInitScript(()=>{window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};});
 const p=await c.newPage();const errors=[];p.on('pageerror',err=>errors.push(String(err)));
 assert.equal((await p.goto(new URL('?screen=livestore&lang=en',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
 await p.waitForFunction(()=>window.__ffSim?.agents?.length>10&&window.__ffSim.agents.some(a=>a.prop&&a.cart),{},{timeout:20000,polling:150});
 const trace=await p.evaluate(()=>{
  const sim=window.__ffSim,config=window.__FF_QA__.liveStoreParams();
  config.cashiers=1;sim._spawnAt=sim.t+100000;config.restockers=0;
  // Seed the basket state and release the shopper from a real initial
  // floor coordinate. No shopper/cashier positions, queue targets or
  // arrival flags are touched; target selection and physical approach
  // happen inside the same simulation used on the live page.
  const a=sim.agents.filter(a=>!a.staff&&a.cart).sort((a,b)=>a.x-b.x)[0];
  const initial={x:a.x,z:a.z};
  for(const other of sim.agents)if(!other.staff&&other!==a){other.state='talk';other.wait=200;}
  Object.assign(a,{state:'shop',wait:0,browsed:true,justTalked:true,visits:7,pickedItems:3,spent:7.10,cargoItems:['produce','dairy','bakery'],heading:0});
  a.params.patience=1000;
  const before={sales:sim.salesEur,served:sim.served};
  let minHead=Infinity,maxMove=0;
  const frames=[],scanAt=[];
  for(let i=0;i<5400&&a.checkoutPhase!=='complete';i++){
   const prev={x:a.x,z:a.z,n:a.scanned||0};
   window.FF3D.fastForward(1/60);
   maxMove=Math.max(maxMove,Math.hypot(a.x-prev.x,a.z-prev.z));
   if(a.state==='queue'&&a.slot===0)minHead=Math.min(minHead,Math.hypot(a.x-a.tx,a.z-a.tz));
   if(a.scanned>prev.n)scanAt.push({n:a.scanned,sales:sim.salesEur,served:sim.served,dist:Math.hypot(a.x-a.tx,a.z-a.tz)});
   if(i%600===0)frames.push([i,a.state,a.slot,a.path.length,+(a.x).toFixed(2),+(a.z).toFixed(2),a.tx,a.tz]);
  }
  return {initial,final:{x:a.x,z:a.z,state:a.state,path:a.path.length,phase:a.checkoutPhase},
   minHead,maxMove,before,after:{sales:sim.salesEur,served:sim.served},frames,scanAt};
 });
 console.log(JSON.stringify(trace));
 assert.equal(trace.final.phase,'complete');
 assert.ok(Math.hypot(trace.final.x-trace.initial.x,trace.final.z-trace.initial.z)>2);
 assert.ok(trace.minHead<=0.51);
 assert.equal(trace.frames[0].at(-1),7.93);
 assert.deepEqual(trace.scanAt.map(x=>x.n),[1,2,3]);
 assert.ok(trace.scanAt.every(x=>x.sales===trace.before.sales&&x.served===trace.before.served));
 assert.equal(trace.after.served,trace.before.served+1);
 assert.ok(Math.abs(trace.after.sales-trace.before.sales-7.10)<=1e-8);
 assert.deepEqual(errors,[]);
} finally { await browser.close(); }
