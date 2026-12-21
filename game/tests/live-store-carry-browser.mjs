/** Browser coverage at the real sandbox entry point, with WebGL enabled. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8792/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
function sample(){
 const sim=window.__ffSim;
 return sim.agents.filter(a=>a.prop).map(a=>{
  const group=a.body.group,p=a.prop;
  const point=(bone,x,y,z)=>{const hand=a.body.bones?.[bone];if(!hand)return null;
   const target=p.position.clone().set(x,y,z);p.localToWorld(target);
   return hand.getWorldPosition(target.clone()).distanceTo(target);};
  const grips=p.visible?(a.basket?[point('RightHand',0,0,0)]:a.cart?
   [point('LeftHand',0.23,1.02,0),point('RightHand',-0.23,1.02,0)]:
   [point('LeftHand',0.30,0.24,0),point('RightHand',-0.30,0.24,0)]):[];
  return {id:a.id,role:a.role,rig:!!a.body.glb,visible:p.visible,owned:p.parent===group,
    cart:a.cart,basket:a.basket,crate:a.crate,phase:a.phase,mode:a.mode,state:a.state,y:p.position.y,grips,
    goods:p.getObjectByName('cargo').children.filter(x=>x.visible).length,
    expected:a.crate?a.refillVisualCount:Math.min(6,Math.max(0,a.cargoItems.length-(a.state==='queue'?(a.scanned||0):0)))};
 });
}
async function run(blockModels,mobile=false){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:840},ignoreHTTPSErrors:true});
 await ctx.route('**/*',route=>{
   const url=route.request().url();
   return url.startsWith(origin)&&!(blockModels&&url.includes('/assets/glb/char_'))?route.continue():route.abort();
 });
 await ctx.addInitScript(()=>{
   const req=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
   const synthetic=new Map(),normal=new Map();let seq=0,hold=false;
   window.requestAnimationFrame=function(fn){
     const id=++seq;
     if(hold)synthetic.set(id,fn);
     else normal.set(id,req(t=>{normal.delete(id);fn(t);}));
     return id;
   };
   window.cancelAnimationFrame=function(id){synthetic.delete(id);if(normal.has(id)){cancel(normal.get(id));normal.delete(id);}};
   window.ffTestPauseFrames=()=>{hold=true;};
   window.ffTestRenderFrame=()=>{const f=[...synthetic.values()];synthetic.clear();f.forEach(fn=>fn(performance.now()));};
 });
 const p=await ctx.newPage(),errors=[];p.on('pageerror',err=>errors.push(String(err)));

 try{
  assert.equal((await p.goto(new URL('?lang=en',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
  await p.locator('#showcaseLive').click();
  await p.evaluate(()=>ffTestPauseFrames());
  await p.getByRole('heading',{name:'Keep the store moving'}).waitFor();
  assert.equal(await p.getByText('What you are watching',{exact:true}).count(),0);
  assert.match(await p.getByText(/Start with one change/).innerText(),/open another checkout/);
  const until=await p.locator('#lsCashiers').inputValue();
  await p.locator('#ff-language').selectOption('de');
  assert.equal(await p.locator('#lsCashiers').inputValue(),until);
  await p.getByRole('heading',{name:'Den Filialbetrieb im Blick'}).waitFor();
  await p.locator('#ff-language').selectOption('en');
  await p.waitForFunction(()=>window.__ffSim?.agents?.length>10&&window.__ffSim.agents.some(a=>a.prop),{},{timeout:45000,polling:150}).catch(async e=>{console.log(await p.evaluate(()=>({status:document.querySelector("#ff3dError")?.innerText,agents:window.__ffSim?.agents?.length,webgl:!!window.FF3D})),errors);throw e;});

  if(!blockModels)await p.waitForFunction(()=>window.__ffSim.agents.filter(a=>a.body.glb).length>=12,{},{timeout:75000,polling:150});
  await p.evaluate(()=>{window.__ffSim.speed=0;window.FF3D.fastForward(0.1);});
  let s=await p.evaluate(sample);
  assert.ok(s.every(a=>a.owned));
  if(blockModels){assert.ok(s.every(a=>!a.visible));return;}
  assert.ok(s.some(a=>a.cart&&a.visible));
  assert.ok(s.some(a=>a.basket&&a.visible));
  assert.ok(s.filter(a=>a.cart&&a.visible).every(a=>a.y===0));
  const baseline=Math.max(...s.flatMap(a=>a.grips));
  await p.locator('#lsRestockers').evaluate(el=>{el.value='3';el.dispatchEvent(new Event('input',{bubbles:true}));});
  // Prime a repeatable warehouse pickup and shelf shortage without changing
  // production fixtures. The existing brain still performs fetch/refill.
  await p.evaluate(()=>{
   const sim=window.__ffSim;sim.stock.produce=50;
   const c=sim.agents.find(a=>a.role==='restocker');
   Object.assign(c,{phase:'fetch',restockDept:'produce',path:[],wait:0});
   FF3D.fastForward(0.15);
  });
  s=await p.evaluate(sample);
  const crate=s.find(a=>a.role==='restocker'&&a.visible);
  assert.ok(crate&&crate.phase==='refill'&&crate.goods===6);
  assert.ok(s.filter(a=>a.visible).every(a=>a.goods===a.expected));
  const loaded=Math.max(...s.flatMap(a=>a.grips));
  assert.ok(s.filter(a=>a.basket&&a.visible).every(a=>a.grips[0]<0.002));
  if(process.env.FF_SCREENSHOT&&!mobile){await p.evaluate(()=>ffTestRenderFrame());await p.locator('#storeCanvas').screenshot({path:process.env.FF_SCREENSHOT,timeout:60000});}
  await p.locator('#lsRestockers').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await p.evaluate(()=>FF3D.fastForward(0.2));
  s=await p.evaluate(sample);
  assert.ok(s.filter(a=>a.role==='restocker').every(a=>!a.visible&&!a.crate&&a.phase===null));
  // Existing store controls, activity and fallback routing remain intact.
  assert.equal(await p.locator('#ff3dError').count(),0);
  assert.deepEqual(errors,[]);
  console.log(`3D ${mobile?'mobile':'desktop'}: agents own props, cart grounded, restocker cargo/disable, max wrist distance ${baseline.toFixed(3)} / ${loaded.toFixed(3)} m`);
  assert.ok(baseline<0.20&&loaded<0.20,`grip distance too large: ${baseline}, ${loaded}`);
 }finally{await ctx.close();}
}
try{await run(false);await run(true);if(!process.env.FF_DESKTOP_ONLY)await run(false,true);}finally{await browser.close();}
