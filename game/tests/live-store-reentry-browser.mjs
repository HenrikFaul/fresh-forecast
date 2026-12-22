/** Real WebGL: repeat visit resets camera and congestion history. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const u=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=u?{server:u.origin,username:u.username?decodeURIComponent(u.username):undefined,password:u.password?decodeURIComponent(u.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 for(const width of [1280,390]){
  const c=await browser.newContext({viewport:{width,height:840},hasTouch:width<600,ignoreHTTPSErrors:!!proxy});
  await c.route('**/*',r=>r.request().url().startsWith(origin)&&!(/\/assets\/.+\.(?:png|webp|svg)(?:\?|$)/i.test(r.request().url()))?r.continue():r.abort());
  await c.addInitScript(()=>{
   let raf=new Map(),seq=0,stamp=0;
   window.requestAnimationFrame=f=>{raf.set(++seq,f);return seq;};
   window.cancelAnimationFrame=id=>raf.delete(id);
   window.testFrames=n=>{
    const thrown=[];
    for(let i=0;i<n;i++){
     const current=raf;raf=new Map();stamp=Math.max(performance.now(),stamp+34);
     for(const cb of current.values())try{cb(stamp);}catch(e){thrown.push(String(e));}
    }
    return thrown;
   };
  });
  const p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  const response=await p.goto(new URL('?screen=livestore&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  const checkActive=()=>p.waitForFunction(()=>window.__ffSim?.threeD&&window.FF3D?.metrics().agents>0,{},{timeout:90000,polling:150});
  const tick=(n=1)=>p.evaluate(n=>window.testFrames(n),n);
  const nav=()=>p.locator('.topbar [data-nav=livestore]').evaluate(e=>e.click());
  const read=()=>p.evaluate(()=>({zoom:FF3D.zoomDistance(),az:FF3D.azimuth(),preset:FF3D.presetName(),
    debug:FF3D.debugOn(),congestion:FF3D.metrics().congestion,labels:[...document.querySelectorAll('.ff3d-label')].filter(e=>e.style.display==='flex').length}));
  await checkActive();
  await p.evaluate(()=>{__ffSim.speed=0;});
  assert.deepEqual(await tick(),[]);
  const initial=await read();
  assert.ok(initial.labels>0);
  assert.equal(initial.debug,false);
  // Advance natural simulation without rendering every movement frame.
  const prior=await p.evaluate(()=>{
    let seconds=0;
    while(seconds<60&&!FF3D.metrics().congestion.deadlocks){FF3D.fastForward(10);seconds+=10;}
    window.previous=__ffSim;
    return {seconds,counters:FF3D.metrics().congestion};
  });
  assert.ok(Object.values(prior.counters).some(n=>n>0),JSON.stringify(prior));
  await p.locator('#lsDebug').evaluate(e=>e.click());
  await p.locator('#lsLabels').evaluate(e=>e.click());
  await p.locator('#lsCamNext').evaluate(e=>e.click());
  assert.deepEqual(await tick(2),[]);
  assert.equal((await read()).debug,true);
  assert.equal((await read()).labels,0);
  await p.locator('#brandBtn').evaluate(e=>e.click());
  await nav();await checkActive();
  await p.evaluate(()=>{__ffSim.speed=0;});
  assert.deepEqual(await tick(2),[]);
  const fresh=await read();
  const old=await p.evaluate(()=>previous.congestion);
  console.log(JSON.stringify({width,prior,initial,fresh,old}));
  assert.deepEqual(fresh.congestion,initial.congestion,'congestion counts belong to a visit');
  assert.equal(fresh.preset,initial.preset);
  assert.equal(fresh.debug,false);
  assert.ok(fresh.labels>0,'fresh labels reflect the enabled button');
  assert.ok(Math.abs(fresh.zoom-initial.zoom)<.15,'no stale preset tween');
  assert.ok(Math.abs(fresh.az-initial.az)<.5,'no stale preset orientation');
  assert.deepEqual(old,prior.counters,'old simulation is not modified by new session');
  await p.evaluate(()=>FF3D.fastForward(10));
  assert.deepEqual(await p.evaluate(()=>previous.congestion),prior.counters,'new simulation must not mutate previous counters');
  assert.deepEqual(errors,[]);
  await c.close();
 }
}finally{await browser.close();}
