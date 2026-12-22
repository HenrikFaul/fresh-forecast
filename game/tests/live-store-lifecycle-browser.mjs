/** Real WebGL: natural end-of-day navigation and camera shortcut isolation. */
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
  const response=await p.goto(new URL('?screen=store&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  const checkActive=()=>p.waitForFunction(()=>window.__ffSim?.threeD&&window.FF3D?.metrics().agents>0,{},{timeout:90000,polling:150});
  const tick=(n=1)=>p.evaluate(n=>window.testFrames(n),n);
  const nav=()=>p.locator('.topbar [data-nav=livestore]').evaluate(e=>e.click());
  const canvas=p.locator('#storeCanvas');
  await checkActive();
  assert.deepEqual(await tick(),[]);
  assert.ok(await p.evaluate(()=>FF3D.metrics().calls>0),'an actual frame was rendered');
  await p.evaluate(()=>{window.oldDay=__ffSim;__ffSim.t=__ffSim.duration-1;__ffSim.speed=5;});
  const endErrors=await tick(2);
  assert.equal(await p.evaluate(()=>__FF_QA__.getState().phase),'dashboard');
  assert.equal(await canvas.count(),0);
  assert.deepEqual(await p.evaluate(()=>({stopped:__ffSim===null,done:oldDay.finished,
    dayResults:__FF_QA__.getState().dayResults.filter(Boolean).length, agents:FF3D.metrics().agents})),
    {stopped:true,done:true,dayResults:1,agents:0});
  await nav();await checkActive();
  await p.evaluate(()=>{__ffSim.speed=0;FF3D.setAzimuth(75);});
  await canvas.focus();
  await p.keyboard.down('s');const keyErrors=await tick(3);await p.keyboard.up('s');
  const cameraStayed=await canvas.count();
  if(cameraStayed){
   assert.deepEqual(await p.evaluate(()=>({fresh:__ffSim!==oldDay,t:__ffSim.t,sandbox:__ffSim.sandbox})),{fresh:true,t:0,sandbox:true});
   const labels=await p.locator('#stage canvas').count();assert.equal(labels,1);
   await p.locator('#brandBtn').evaluate(e=>{e.focus();});
   await p.keyboard.press('s');
   assert.equal(await canvas.count(),0,'S outside camera still opens Security');
   assert.deepEqual(await tick(2),[]);
   await nav();await checkActive();
   assert.deepEqual(await tick(),[]);assert.ok(await p.evaluate(()=>FF3D.metrics().calls>0));
  }
  console.log(JSON.stringify({width,endErrors,keyErrors,cameraStayed}));
  assert.deepEqual({endErrors,keyErrors,cameraStayed,errors},{endErrors:[],keyErrors:[],cameraStayed:1,errors:[]});
  await c.close();
 }
}finally{await browser.close();}
