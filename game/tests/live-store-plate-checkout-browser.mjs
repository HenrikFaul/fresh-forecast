/** Exercises the real 2D fallback render loop and staffing input. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
  proxy:process.env.FF_TEST_PROXY?{server:process.env.FF_TEST_PROXY}:undefined,
  args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const [scenario,width] of [['no cashier',1280],['cashier leaves during payment',390],['scanning',390],['payment',1280],['intake',390]]) {
    const context=await browser.newContext({viewport:{width,height:820},ignoreHTTPSErrors:!!process.env.FF_TEST_PROXY});
    await context.route('**/*',r=>{
      const u=r.request().url();
      return u.startsWith(origin)&&!u.includes('store3d.bundle.js')&&!u.includes('/assets/')?r.continue():r.abort();
    });
    await context.addInitScript(()=>{
      let id=0, callbacks=new Map(), clock;
      window.requestAnimationFrame=fn=>{callbacks.set(++id,fn);return id;};
      window.cancelAnimationFrame=handle=>callbacks.delete(handle);
      window.qaPlateFrames=(n=1)=>{
        clock??=performance.now()+20;
        for(let i=0;i<n;i++){
          clock+=1000/30;
          const jobs=[...callbacks.values()];callbacks.clear();
          for(const run of jobs)run(clock);
        }
      };
    });
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(new URL('?screen=livestore&lang=en',origin).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__ffSim?.plate===true, {},{timeout:10000,polling:50});
    await page.locator('#lsCashiers').fill(scenario==='intake'?'1':'2');
    const before=await page.evaluate(scenario=>{
      const s=window.__ffSim;
      s._spawnAt=s.t+600000;
      const shoppers=s.agents.filter(a=>!a.staff);
      for(const a of shoppers)Object.assign(a,{state:'shop',wait:300,pickedVisit:true,path:[],vx:0,vy:0});
      const [head,follower]=shoppers, cashier=s.agents.find(a=>a.staff&&a.tillIdx===1);
      const put=(a,slot,items,basketEur)=>Object.assign(a,{px:.185+slot*.012,py:slot?.672:.712,
        state:'queue',till:1,slot,items,pickedItems:items,basketEur,paid:false,
        checkoutPhase:'waiting',scanned:0,scanT:0,paymentT:0,wait:0,path:[],vx:0,vy:0});
      window.qaPlate={head,follower,cashier};
      const read=()=>({served:s.served,sales:s.salesEur,scans:head.scanned,phase:head.checkoutPhase,
        head:head.till,follower:follower.till,headState:head.state,followersState:follower.state});
      window.qaPlateRead=read;
      if(scenario==='intake'){
        // Fixture holds five of the six spaces without a cashier. Other
        // shoppers use the real shop-to-queue decisions to fill the last
        // space, then are turned away without recording a purchase.
        const first=s.agents.findIndex(a=>a.staff&&a.tillIdx===0);
        s.agents.splice(first,1);
        shoppers.slice(0,5).forEach((a,i)=>Object.assign(a,{state:'queue',till:0,slot:i,items:1,
          pickedItems:1,scanned:0,scanT:0,paymentT:0,checkoutPhase:'waiting',basketEur:2.5,
          px:.075+i*.012,py:[.712,.672,.638,.606,.576][i],wait:0}));
        for(const a of shoppers.slice(5))Object.assign(a,{state:'enter',wait:0,pickedItems:1,px:.4,py:.42,path:[]});
        for(let i=0;i<240&&s.lostSales===0;i++)qaPlateFrames();
        const queue=s.agents.filter(a=>a.state==='queue');
        return {valid:queue.every(a=>a.items===1&&a.slot<6),lost:s.lostSales,sales:s.salesEur,
          slots:queue.map(a=>a.slot).sort((a,b)=>a-b),lastBasket:queue.find(a=>a.slot===5)?.basketEur};
      }
      put(head,0,8,40);
      if(scenario==='no cashier'){
        s.agents.splice(s.agents.indexOf(cashier),1);qaPlateFrames(210);return read();
      }
      put(follower,1,2,7.1);
      for(let i=0;i<160;i++){
        qaPlateFrames();
        if(scenario==='scanning'?head.scanned===3:head.scanned===8)break;
      }
      return read();
    },scenario);
    console.log(JSON.stringify({scenario,before}));
    if(scenario==='intake'){
      assert.ok(before.valid&&before.lost>0&&before.lastBasket>=2.2&&before.lastBasket<=5.6);
      assert.equal(before.sales,0);
      assert.deepEqual(before.slots,[0,1,2,3,4,5]);
    }else if(scenario==='no cashier'){
      assert.equal(before.sales,0);
      assert.equal(before.scans,0);
      const after=await page.evaluate(()=>{
        __ffSim.agents.unshift(qaPlate.cashier);qaPlateFrames(180);return qaPlateRead();
      });
      assert.equal(after.served,1);
      assert.equal(after.sales,40);
    }else if(scenario==='cashier leaves during payment'){
      assert.equal(before.phase,'payment');
      const result=await page.evaluate(()=>{
        const s=__ffSim, {head,cashier}=qaPlate;
        qaPlateFrames(6);
        const progress=head.paymentT;
        s.agents.splice(s.agents.indexOf(cashier),1);qaPlateFrames(90);
        const paused={progress:head.paymentT,served:s.served,sales:s.salesEur};
        s.agents.unshift(cashier);
        for(let i=0;i<45&&!s.served;i++)qaPlateFrames();
        return {progress,paused,served:s.served,sales:s.salesEur};
      });
      assert.ok(result.progress>0);
      assert.deepEqual(result.paused,{progress:result.progress,served:0,sales:0});
      assert.equal(result.served,1);
      assert.equal(result.sales,40);
    }else{
      assert.equal(before.scans,scenario==='scanning'?3:8);
      assert.equal(before.sales,0);
      await page.locator('#lsCashiers').fill('1');
      const after=await page.evaluate(()=>{
        qaPlateFrames(1);const transfer=qaPlateRead();qaPlateFrames(360);
        return {transfer,...qaPlateRead()};
      });
      console.log(JSON.stringify({scenario,after}));
      assert.equal(after.transfer.follower,0);
      assert.equal(after.transfer.head,1);
      assert.equal(after.served,2);
      assert.ok(Math.abs(after.sales-47.1)<1e-8);
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
} finally { await browser.close(); }
