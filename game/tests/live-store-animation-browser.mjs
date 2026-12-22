/** Deterministic motion and checkout checks through the existing Live Store. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8792/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});

try {
  const c=await browser.newContext({viewport:{width:950,height:700}});
  await c.route('**/*',r=>{
    const url=r.request().url();
    // Models and app assets stay real; skip nonessential raster decoration.
    return url.startsWith(origin)&&!(/\/assets\/.+\.(?:png|webp|svg)(?:\?|$)/i.test(url))
      ?r.continue():r.abort();
  });
  await c.addInitScript(()=>{
    const request=window.requestAnimationFrame.bind(window);
    let hold=false;
    window.requestAnimationFrame=callback=>hold?0:request(callback);
    window.qaHoldFrames=()=>{hold=true;};
  });
  const page=await c.newPage(),errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  assert.equal((await page.goto(new URL('?screen=livestore&lang=en',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
  await page.evaluate(()=>window.qaHoldFrames());
  await page.waitForFunction(()=>window.__ffSim?.agents?.filter(a=>a.body?.glb).length>=12,
    {},{timeout:100000,polling:150});
  const evidence=await page.evaluate(()=>{
    const sim=window.__ffSim;
    sim.speed=0;
    // All shoppers now use carts or baskets; gait still applies to planted feet.
    const a=sim.agents.find(a=>!a.staff&&a.body.glb&&a.basket);
    const v=n=>a.body.glb.getObjectByName(n).getWorldPosition(a.body.glb.position.clone());
    const pose=()=>({offset:a.body.glb.position.y,ground:a.body.glbGroundY,x:a.x,z:a.z,
      speed:a.dispSpeed,gait:a.body.walkWeight,clip:a.body.action.time,
      toeGap:Math.abs(v('LeftToeBase').y-v('RightToeBase').y)});
    const steady={state:'shop',wait:20,path:[],vx:0,vz:0};
    for(const o of sim.agents)if(!o.staff)Object.assign(o,steady,{path:[]});
    FF3D.fastForward(.5);
    const idle=pose();
    Object.assign(a,{x:0,z:13.8,vx:0,vz:0,heading:Math.PI/2,viewHeading:Math.PI/2,
      wait:0,path:[{x:6,z:13.8}]});
    FF3D.fastForward(.55);
    const walk=pose();
    Object.assign(a,steady,{path:[]});
    FF3D.fastForward(1);
    const stop=pose();
    const [empty,small]=sim.agents.filter(o=>!o.staff&&o!==a);
    const ledger=()=>({sales:sim.salesEur,paid:sim.served});
    const tally0=ledger();
    // Prime the last visit: real decision logic chooses whether one walks
    // out empty or joins a staffed checkout with a recorded cheap basket.
    Object.assign(empty,{state:'shop',wait:0,path:[],visits:7,justTalked:true,
      pickedItems:0,spent:0,till:-1,slot:-1,cargoItems:[]});
    FF3D.fastForward(1/60);
    const emptyResult={state:empty.state,till:empty.till,ledger:ledger()};
    Object.assign(small,{state:'shop',wait:0,path:[],visits:7,justTalked:true,
      pickedItems:1,spent:1.33,till:-1,slot:-1,cargoItems:['bakery']});
    FF3D.fastForward(1/60);
    const admitted={state:small.state,items:small.items,basket:small.basketEur,till:small.till};
    // Prime physical arrival without bypassing the actual scanner/payment.
    // The corresponding cashier is prevented from wandering before service.
    const desk=sim.agents.find(c=>c.staff&&c.role==='cashier'&&c.tillIdx===small.till);
    // Tills may be relaid out; the initially staffed model is the point of reference.
    const deskX=desk.tx??desk.x,deskZ=desk.tz??desk.z;
    Object.assign(desk,{mode:'till',phase:null,path:[],wait:0,x:deskX,z:deskZ,vx:0,vz:0});
    Object.assign(small,{path:[],wait:0,x:small.tx,z:small.tz,vx:0,vz:0});
    let afterScan=null;
    for(let i=0;i<180&&sim.served===tally0.paid;i++){
      FF3D.fastForward(1/60);
      if(!afterScan&&small.scanned===1)afterScan=ledger();
    }
    return {idle,walk,stop,emptyResult,admitted,tally0,afterScan,paid:ledger()};
  });
  const {idle,walk,stop,emptyResult,admitted,tally0,afterScan,paid}=evidence;
  assert.ok(Math.abs(idle.offset-idle.ground)<.001,JSON.stringify(evidence));
  assert.ok(Math.abs(stop.offset-stop.ground)<.001,JSON.stringify(evidence));
  assert.ok(walk.gait>.7&&walk.speed>.3&&walk.x>.25,JSON.stringify(evidence));
  assert.notEqual(walk.clip,idle.clip);
  assert.ok(stop.gait<.05&&stop.toeGap<.015,JSON.stringify(evidence));
  assert.deepEqual(emptyResult,{state:'exit',till:-1,ledger:tally0});
  assert.equal(admitted.state,'queue');
  assert.equal(admitted.items,1);
  assert.equal(admitted.basket,1.33);
  assert.deepEqual(afterScan,tally0);
  assert.equal(paid.paid,tally0.paid+1);
  assert.ok(Math.abs(paid.sales-tally0.sales-1.33)<.00001);
  assert.deepEqual(errors,[]);
  console.log('Live Store animation and checkout:',JSON.stringify(evidence));
} finally { await browser.close(); }
