/** Camera input lifetime in actual WebGL Live Store; DOM emulates touch, not handset hardware. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH||'playwright');
const origin=process.env.FF_TEST_ORIGIN||'http://127.0.0.1:8805/';
const u=process.env.FF_TEST_PROXY && new URL(process.env.FF_TEST_PROXY);
const proxy=u?{server:u.origin,username:u.username?decodeURIComponent(u.username):undefined,password:u.password?decodeURIComponent(u.password):undefined}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,proxy,
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const angle=(a,b)=>Math.abs((b-a+540)%360-180);
try {
  for(const width of [1280,390]){
    const c=await browser.newContext({viewport:{width,height:840},hasTouch:width<600,ignoreHTTPSErrors:!!proxy});
    await c.route('**/*',r=>r.request().url().startsWith(origin)&&!(/\/assets\/.+\.(?:png|webp|svg)(?:\?|$)/i.test(r.request().url()))?r.continue():r.abort());
    await c.addInitScript(()=>{
      let queue=new Map(),seq=0,stamp=0;
      window.requestAnimationFrame=f=>{queue.set(++seq,f);return seq;};
      window.cancelAnimationFrame=id=>queue.delete(id);
      // Advance the real camera render callback at controlled intervals to avoid software GPU contention.
      window.testStep=n=>{for(let i=0;i<n;i++){const prev=queue;queue=new Map();stamp=Math.max(performance.now(),stamp+34);for(const cb of prev.values())cb(stamp);}};
    });
    const p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    const resp=await p.goto(new URL('?screen=livestore&lang=hu',origin).href,{waitUntil:'domcontentloaded'});
    assert.equal(resp.status(),200);
    await p.waitForFunction(()=>window.FF3D?.metrics().agents>0&&window.__ffSim,{},{timeout:90000,polling:150});
    const canvas=p.locator('#storeCanvas');
    await canvas.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.evaluate(()=>{window.__ffSim.speed=0; FF3D.setAzimuth(75);});
    const az=()=>p.evaluate(()=>FF3D.azimuth());
    const z=()=>p.evaluate(()=>FF3D.zoomTargetDistance());
    const ticks=(n=3)=>p.evaluate(n=>window.testStep(n),n);
    await ticks(2);
    assert.ok(await p.evaluate(()=>FF3D.metrics().calls>0),'an actual WebGL frame rendered');
    await canvas.focus();
    const before=await az();
    await p.keyboard.down('q'); await ticks(5);
    assert.ok(angle(before,await az())>2,'focused Q rotates the real camera');
    await p.evaluate(()=>{const el=document.createElement('button');el.id='camera-qa-outside';el.style.position='fixed';el.style.top='0';document.body.appendChild(el);el.focus();});
    await p.keyboard.up('q');
    await ticks();
    const afterBlur=await az(); await ticks(5);
    assert.ok(angle(afterBlur,await az())<.2,'key released off canvas must not keep rotating');
    await canvas.focus();
    const current=await az();
    await p.keyboard.down('e');await ticks(4);await p.keyboard.up('e');
    assert.ok(angle(current,await az())>2,'keyboard control restores after returning focus');
    if(width<600){
      const results=await canvas.evaluate(e=>{
        // An explicitly simulated pointer stream: synthetic pointers cannot own native capture.
        const capture=e.setPointerCapture,release=e.releasePointerCapture;
        e.setPointerCapture=()=>{};e.releasePointerCapture=()=>{};
        const emit=(type,id,x,pointerType='touch')=>e.dispatchEvent(new PointerEvent(type,{
          pointerId:id,pointerType,clientX:x,clientY:100,bubbles:true,button:0,buttons:1
        }));
        const z=()=>FF3D.zoomTargetDistance(), original=z();
        try{
          emit('pointerdown',1,137);emit('pointerdown',2,207);
          emit('pointermove',1,105);emit('pointermove',2,239);
          const pinch=z();
          emit('pointercancel',1,105);emit('lostpointercapture',2,239);emit('pointerup',2,239);
          emit('pointerdown',3,170);emit('pointermove',3,235);
          const canceled=z();
          emit('pointerup',3,235);
          emit('pointerdown',4,105);emit('pointerdown',5,239);
          emit('pointermove',4,130);emit('pointermove',5,215);
          const recovered=z();
          emit('pointerup',4,130);emit('pointerup',5,215);
          // A disconnected mouse must not act as the second finger of a pinch.
          emit('pointerdown',10,130,'mouse');emit('pointerdown',11,215);
          emit('pointermove',11,245);
          const mixed=z();
          emit('pointerup',11,245);emit('pointerup',10,130,'mouse');
          return {original,pinch,canceled,recovered,mixed};
        } finally {e.setPointerCapture=capture;e.releasePointerCapture=release;}
      });
      assert.ok(results.pinch<results.original-2,`two touch pointers zoom in: ${JSON.stringify(results)}`);
      assert.equal(results.canceled,results.pinch,'single touch after cancellation cannot resume a stale pinch');
      assert.ok(results.recovered>results.pinch+1,'next pinch starts cleanly and can zoom out');
      assert.equal(results.mixed,results.recovered,'mixed mouse and touch is not a pinch');

    }
    assert.deepEqual(errors,[]);
    console.log(width+': actual WebGL camera focus release'+(width<600?', synthetic pinch/cancel/new pinch/mixed input':'')+' PASS');
    await c.close();
  }
} finally { await browser.close(); }
