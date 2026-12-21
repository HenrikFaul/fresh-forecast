/** Real GLB clerk, scan state and Three.js counter surfaces. Positions seeded at till. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8809/';
const proxyUrl=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=proxyUrl?{server:proxyUrl.origin,
 username:proxyUrl.username?decodeURIComponent(proxyUrl.username):undefined,
 password:proxyUrl.password?decodeURIComponent(proxyUrl.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 for(const width of [1280,390]){
  const c=await browser.newContext({viewport:{width,height:840},ignoreHTTPSErrors:!!proxy});
  await c.route('**/*',r=>{
    const url=r.request().url();
    return url.startsWith(origin)&&!(/\/assets\/.+\.(?:png|webp|svg)(?:\?|$)/i.test(url))
      ?r.continue():r.abort();
  });
  await c.addInitScript(()=>{window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  await p.goto(new URL('?screen=livestore&lang=de',origin).href,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__ffSim?.agents?.length>10&&window.__ffSim.agents.some(a=>a.role==='cashier'&&a.body?.bones?.RightHand),
    {},{timeout:100000,polling:150});
  await p.locator('#lsCashiers').fill('2');
  const results=await p.evaluate(()=>{
    const s=__ffSim, box=s.agents.find(a=>a.role==='cashier'&&a.tillIdx===1);
    const [a,b]=s.agents.filter(a=>!a.staff);
    s._spawnAt=s.t+600000;
    for(const o of s.agents)if(!o.staff)Object.assign(o,{state:'shop',wait:300,path:[],vx:0,vz:0});
    const body=box.body,scene=body.group.parent, bag=scene.getObjectByName('bag1');
    const read=()=>({sales:s.salesEur,served:s.served,bag:bag.scale.y,
       scan:window.FF3D.metrics().checkoutVisuals?.[1]??null,foot:body.glb.position.y});
    const wrist=()=>body.group.worldToLocal(body.bones.RightHand.getWorldPosition(body.group.position.clone())).toArray();
    const cashierX=box.x;
    const prep=n=>Object.assign(n,{state:'queue',wait:0,path:[],till:1,slot:0,x:cashierX-2.33,z:7.93,
      heading:0,vx:0,vz:0,checkoutPhase:'waiting',pickedItems:4,items:4,scanned:0,scanT:0,paymentT:0,
      basketEur:9.75,spent:9.75,checkoutPrices:[1.15,3.10,2.50,3],cargoItems:['bakery','produce','dairy','bakery']});
    box.heading=-Math.PI/2;box.faceTarget=-Math.PI/2;
    FF3D.fastForward(.1);
    const idle=wrist();
    prep(a);
    const samples=[];
    for(let i=0;i<35;i++){
      FF3D.fastForward(1/60);
      if(a.checkoutPhase==='scanning')samples.push(wrist());
    }
    const mid=read();
    for(let i=0;i<300&&s.served===0;i++)FF3D.fastForward(1/60);
    const paid=read();
    FF3D.fastForward(.28);
    const restored=wrist();
    prep(b);
    FF3D.fastForward(1/60);
    const next=read();
    window.qaCloseVisuals={read,b};
    return {idle,samples,mid,paid,restored,next};
  });
  console.log(JSON.stringify({width,...results,samples:results.samples.slice(0,2)}));
  const dist=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));
  assert.ok(results.samples.length>8);
  assert.ok(Math.max(...results.samples.map(p=>dist(p,results.idle)))>.1);
  assert.ok(Math.max(...results.samples.map(p=>dist(p,results.samples[0])))>.025);
  assert.equal(results.mid.sales,0);
  assert.equal(results.mid.served,0);
  assert.ok(results.mid.scan.active&&results.mid.scan.beltItems>=1&&results.mid.scan.beltItems<=4);
  assert.notEqual(results.mid.scan.total,9.75/2); // exact line amounts, not mean item price
  assert.equal(results.next.scan.flash,0);
  assert.equal(results.mid.foot,results.paid.foot);
  assert.equal(results.paid.sales,9.75);assert.equal(results.paid.served,1);
  assert.equal(results.paid.bag,.25);
  assert.equal(results.paid.scan.active,false);
  assert.equal(results.paid.scan.beltItems,0);
  assert.equal(results.paid.scan.total,0);
  assert.ok(dist(results.restored,results.idle)<.07);
  assert.equal(results.next.scan.total,0);
  assert.equal(results.next.bag,.25);
  assert.equal(results.next.served,1);
  await p.locator('#lsCashiers').fill('1');
  const closed=await p.evaluate(()=>{
    const {read,b}=qaCloseVisuals;
    FF3D.fastForward(1/60);
    const draining=read();
    for(let i=0;i<300&&b.checkoutPhase!=='complete';i++)FF3D.fastForward(1/60);
    return {draining,clear:read()};
  });
  assert.equal(closed.draining.scan.draining,true);
  assert.equal(closed.draining.served,1);
  assert.equal(closed.clear.served,2);
  assert.equal(closed.clear.sales,19.5);
  assert.equal(closed.clear.scan.active,false);
  assert.equal(closed.clear.scan.draining,false);
  assert.equal(closed.clear.scan.beltItems,0);
  assert.equal(closed.clear.bag,.25);
  assert.deepEqual(errors,[]);
  await c.close();
 }
} finally { await browser.close(); }
