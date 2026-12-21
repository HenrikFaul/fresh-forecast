/** Drives the actual staffing input and 3D checkout. Run against a served game directory. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8809/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  for(const phase of ['scanning','payment','capacity']){
    const context=await browser.newContext({viewport:{width:1250,height:800}});
    await context.route('**/*',r=>{
      const u=r.request().url();
      if(process.env.FF_TEST_BUNDLE && u.includes('/store3d.bundle.js'))return r.fulfill({path:process.env.FF_TEST_BUNDLE,contentType:'text/javascript'});
      return u.startsWith(origin)&&(!u.includes('/assets/')||u.includes('.json'))?r.continue():r.abort();
    });
    await context.addInitScript(()=>{window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    assert.equal((await page.goto(new URL('?screen=livestore&lang=en',origin).href,{waitUntil:'domcontentloaded'})).status(),200);
    await page.waitForFunction(()=>window.__ffSim?.agents?.length>10, {}, {timeout:30000,polling:150});
    const slider=page.locator('#lsCashiers');
    if(phase==='capacity'){
      await slider.fill('1');
      const line=await page.evaluate(()=>{
        const sim=window.__ffSim;
        sim._spawnAt=sim.t+600000;
        for(const a of sim.agents.filter(a=>!a.staff)){
          Object.assign(a,{state:'shop',wait:0,path:[],visits:7,justTalked:true,
            pickedItems:1,spent:3,cargoItems:['bakery']});
          a.params.patience=1000;
        }
        const before={sales:sim.salesEur,served:sim.served,lost:sim.lostSales};
        FF3D.fastForward(1/60);
        return {before,sales:sim.salesEur,served:sim.served,lost:sim.lostSales,
          slots:sim.agents.filter(a=>a.state==='queue').map(a=>[a.till,a.slot,a.tz]),
          overflow:sim.agents.filter(a=>!a.staff&&a.state==='exit').map(a=>[a.slot,a.pickedItems,a.cargoItems.length])};
      });
      console.log(JSON.stringify({phase,...line}));
      assert.deepEqual(line.slots.map(([t,i])=>[t,i]),Array.from({length:13},(_,i)=>[0,i]));
      assert.ok(line.slots.every(([, ,z])=>z>=-15.45&&z<=15.45));
      assert.deepEqual(line.overflow,Array.from({length:3},()=>[-1,0,0]));
      assert.equal(line.lost-line.before.lost,3);
      assert.equal(line.sales,line.before.sales);
      assert.equal(line.served,line.before.served);
      assert.deepEqual(errors,[]);
      await context.close();
      continue;
    }
    await slider.fill('2');
    await page.evaluate(()=>{
      const sim=window.__ffSim;
      sim._spawnAt=sim.t+600000;
      const cashiers=sim.agents.filter(a=>a.role==='cashier');
      const [head,follower]=sim.agents.filter(a=>!a.staff&&!a.prop);
      window.qaClosing={head,follower};
      for(const o of sim.agents)if(!o.staff)Object.assign(o,{state:'talk',wait:300,path:[],vx:0,vz:0});
      // Fixtures put the shopper at their counter before starting a real transaction;
      // the follower must move to the other till through the simulation after closure.
      for(const c of cashiers.slice(0,2))Object.assign(c,{x:c.x,z:11.2,path:[],mode:'till',phase:null,wait:0});
      const x=cashiers[1].x-2.33;
      Object.assign(head,{x,z:7.93,heading:0,state:'queue',wait:0,till:1,slot:0,checkoutPhase:'waiting',
        pickedItems:8,items:8,scanned:0,scanT:0,paymentT:0,basketEur:40,spent:40,cargoItems:Array(8).fill('bakery')});
      Object.assign(follower,{x,z:6.23,heading:0,state:'queue',wait:0,till:1,slot:1,checkoutPhase:'waiting',
        pickedItems:2,items:2,scanned:0,scanT:0,paymentT:0,basketEur:7.1,spent:7.1,cargoItems:['bakery','produce']});
      follower.params.patience=1000;
    });
    const checkpoint=await page.evaluate(phase=>{
      const {head}=window.qaClosing, s=window.__ffSim;
      for(let i=0;i<600;i++){
        FF3D.fastForward(1/60);
        if(phase==='scanning'?head.scanned===3:head.checkoutPhase==='payment'&&head.paymentT>.3)break;
      }
      return {phase:head.checkoutPhase,scanned:head.scanned,payment:head.paymentT,sales:s.salesEur,served:s.served};
    },phase);
    assert.equal(checkpoint.phase,phase,JSON.stringify(checkpoint));
    assert.equal(checkpoint.sales,0);
    assert.equal(checkpoint.served,0);
    await slider.fill('1');
    const result=await page.evaluate(()=>{
      const {head,follower}=window.qaClosing,s=window.__ffSim;
      const snapshots=[];
      for(let i=0;i<7200;i++){
        FF3D.fastForward(1/60);
        if((i%600===0)||s.served===2){
          snapshots.push({i,head:[head.till,head.state,head.scanned],follower:[follower.till,follower.state,follower.scanned],
            sales:s.salesEur,served:s.served});
          if(s.served===2)break;
        }
      }
      FF3D.fastForward(5);
      return {snapshots,sales:s.salesEur,served:s.served};
    });
    console.log(JSON.stringify({checkpoint,...result}));
    assert.equal(await slider.inputValue(),'1');
    assert.equal(result.served,2);
    assert.ok(Math.abs(result.sales-47.1)<1e-8);
    assert.deepEqual(errors,[]);
    await context.close();
  }
} finally { await browser.close(); }
