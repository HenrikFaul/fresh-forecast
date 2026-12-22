import test from 'node:test';
import assert from 'node:assert/strict';
import {staffConstraint,generateForecast,compare,run,receipt,verifyReceipt,MAX_RECEIPT_BYTES,basketProfile,PRODUCTS,SLOT_NAMES} from '../decision-lab-engine.mjs';
test('same fixture replay is identical, policy changes only measured outcomes',()=>{
 const a=compare('ff-07',42,'cashier'), b=compare('ff-07',42,'cashier');
 assert.deepEqual(a,b);assert.equal(a.status,'READY');
 assert.equal(a.baseline.metrics.arrivals,a.alternative.metrics.arrivals);
 assert.equal(a.baseline.metrics.demandUnits,a.alternative.metrics.demandUnits);
 assert.deepEqual(a.baseline.opening,a.alternative.opening);
 assert.equal(a.difference.waitSeconds,-25);assert.equal(a.difference.contribution,-2250);
});
test('refill makes the stock-versus-wait trade-off explicit',()=>{
 const r=compare('ff-07',42,'refill'); assert.ok(r.difference.availability>0);assert.ok(r.difference.waitSeconds>0);
});
test('stale input refuses comparison rather than showing zero KPIs',()=>{
 const r=compare('ff-19',42,'balanced');assert.equal(r.status,'HOLD');assert.equal(r.baseline.reason,'HOLD_STALE_STOCK');assert.equal(r.difference,null);
 assert.equal(receipt(r).dataClass,'synthetic');
});
test('every posted receipt has unique identity, lines and a completed service',()=>{
 for (const id of ['baseline','cashier','refill','balanced']) {
 const r=run('ff-07',42,id), m=r.metrics, used=new Set();
 assert.equal(m.arrivals,m.paid+m.abandoned+m.empty+m.censored);
 assert.equal(m.paid,r.ledger.length);
 assert.equal(m.revenue,r.ledger.reduce((t,q)=>t+q.amount,0));
 assert.equal(m.cogs,r.ledger.reduce((t,q)=>t+q.cost,0));
 assert.equal(m.contribution,m.revenue-m.cogs-m.staffingCost);
 for(const q of r.ledger){assert.ok(!used.has(q.receiptId));used.add(q.receiptId);assert.ok(q.paidAt>q.serviceAt&&q.serviceAt>=q.queueAt);assert.equal(q.amount,q.lines.reduce((a,b)=>a+b.price,0));assert.equal(new Set(q.lines.map(l=>l.lineId)).size,q.lines.length);assert.equal(q.lines.every(l=>PRODUCTS.some(p=>p.id===l.sku)),true);}
 }
});
test('forecast input and result do not change with selected operating policy',()=>{
 const a=generateForecast('ff-07',42);
 assert.equal(a.length,SLOT_NAMES.length);assert.ok(a.every(x=>x.p50<=x.p90&&x.p50>=0));assert.deepEqual(a,generateForecast('ff-07',42));
 assert.notDeepEqual(a,generateForecast('ff-12',42));
});
test('basket metrics deduplicate SKU within a receipt but not distinct lines',()=>{
 const one={receiptId:1,amount:1850,lines:[{sku:'bread'},{sku:'milk'},{sku:'bread'}]};
 const two={receiptId:2,amount:500,lines:[{sku:'milk'}]};
 const r=basketProfile([one,two]);assert.equal(r.n,2);assert.equal(r.p90,1850);assert.deepEqual(r.links,[]);
 const many=basketProfile(Array.from({length:36},(_,i)=>({...i<18?one:two,receiptId:i+1})));
 assert.equal(many.links[0].joint,18);assert.equal(many.links[0].support,.5);
 assert.throws(()=>basketProfile([one,one]),/Duplicate receipt/);
});
test('qualified cashier constraint blocks only plans that require the extra cashier',()=>{
 const b=compare('ff-25',42,'cashier');
 assert.equal(b.status,'HOLD');
 assert.equal(b.baseline.status,'READY');
 assert.equal(b.alternative.reason,'HOLD_NO_CASHIER_CERTIFICATION');
 assert.equal(compare('ff-25',42,'refill').status,'READY');
});

test('FF-205/410: independent same-build replay checks canonical setup, KPIs and every receipt',()=>{
 const build='build-example-r1', actual=compare('ff-07',42,'cashier');
 const normal=receipt(actual,build);
 assert.equal(normal.comparisonId,'friday-fixture-2-ff-07-42-cashier');
 assert.deepEqual(normal.input.openingUnits,actual.alternative.opening);
 assert.equal(normal.evidence.releaseCertification,'NOT_RUN');
 const check=r=>verifyReceipt(JSON.stringify(r),build);
 assert.equal(check(normal).status,'PASS');
 assert.equal(check(Object.fromEntries(Object.entries(normal).reverse())).status,'PASS','JSON object key order is irrelevant');
 for(const change of [
   r=>r.result.alternative.ledger[0].lines[0].price++,
   r=>r.result.difference.waitSeconds=0,
   r=>r.result.alternative.metrics.contribution++,
   r=>r.result.baseline.runId+='x',
   r=>r.comparisonId+='x',
   r=>r.evidence.releaseCertification='PASS',
   r=>r.extra='unsupported'
 ]){
   const tampered=structuredClone(normal);change(tampered);
   assert.deepEqual(check(tampered),{status:'FAIL',reason:'resultChanged'});
 }
 const changed=structuredClone(normal);changed.input.openingUnits[0]++;
 assert.deepEqual(check(changed),{status:'FAIL',reason:'inputChanged'});
 const invalid=structuredClone(normal);invalid.input.seed=-1;
 assert.deepEqual(check(invalid),{status:'FAIL',reason:'invalidInput'});
});

test('FF-205/410: blocked or unavailable provenance cannot become a green replay',()=>{
 const build='build-example-r1';
 for(const [store,policy] of [['ff-19','cashier'],['ff-25','balanced']]){
   const held=receipt(compare(store,42,policy),build);
   assert.equal(verifyReceipt(JSON.stringify(held),build).reason,'runHeld');
   assert.equal(verifyReceipt(JSON.stringify(held),build).status,'HOLD');
   held.result.difference={waitSeconds:0};
   assert.equal(verifyReceipt(JSON.stringify(held),build).status,'FAIL');
 }
 const ready=receipt(compare('ff-12',42,'refill'),build);
 assert.equal(verifyReceipt(JSON.stringify(ready),'a-newer-build').reason,'differentBuild');
 delete ready.input;
 assert.equal(verifyReceipt(JSON.stringify(ready),build).reason,'missingOrigin');
 assert.equal(verifyReceipt('not json',build).status,'FAIL');
 assert.equal(verifyReceipt('x'.repeat(MAX_RECEIPT_BYTES+1),build).reason,'tooLarge');
});

test('FF-202: one worker cannot overlap roles, work through breaks or exceed verified availability',()=>{
 const full={available:[[0,900],[900,1800]],breaks:[],roles:['checkout','restock'],limitMinutes:15};
 const row=(role,start,end)=>({role,start,end});
 const a=row('checkout',0,480), b=row('restock',480,900);
 assert.equal(staffConstraint(full,[a,b]),null);
 assert.equal(staffConstraint(full,[a,row('restock',420,840)]),'HOLD_STAFF_OVERLAP');
 assert.equal(staffConstraint(full,[a,row('restock',480,901)]),'HOLD_STAFF_CAPACITY');
 assert.equal(staffConstraint(full,[row('checkout',890,910)]),null);
 assert.equal(staffConstraint({...full,breaks:[[900,1200]]},[a,b]),null,'touching a boundary does not overlap');
 assert.equal(staffConstraint({...full,breaks:[[800,1200]]},[a,b]),'HOLD_STAFF_BREAK');
 assert.equal(staffConstraint({...full,available:[[0,479],[480,900]]},[a,b]),'HOLD_STAFF_UNAVAILABLE');
 assert.equal(staffConstraint({...full,available:[]},[a,b]),'HOLD_STAFF_UNAVAILABLE');
 assert.equal(staffConstraint(null,[a,b]),'HOLD_STAFF_UNKNOWN');
 assert.equal(staffConstraint(full,[row('checkout',7199,7201)]),'HOLD_STAFF_WINDOW');
 assert.equal(staffConstraint({...full,roles:['checkout']},[b]),'HOLD_NO_ROLE');
});

test('FF-202: scheduled break suppresses alternative KPIs, but shorter alternative and local replay work',()=>{
 const build='build-example-r2';
 const blocked=compare('ff-26',42,'cashier');
 assert.equal(blocked.alternative.reason,'HOLD_STAFF_BREAK');
 assert.equal(blocked.difference,null);
 assert.equal(Object.hasOwn(blocked.alternative,'metrics'),false);
 const restored=compare('ff-26',42,'balanced');
 assert.equal(restored.status,'READY');
 assert.deepEqual(restored.alternative.metrics,compare('ff-07',42,'balanced').alternative.metrics);
 const data=receipt(blocked,build);
 assert.deepEqual(data.input.staffCoverage.breaks,[[3900,4500]]);
 assert.deepEqual(data.input.alternativePlan.staffTasks,[{role:'checkout',start:2700,end:4500}]);
 assert.equal(verifyReceipt(JSON.stringify(data),build).status,'HOLD');
 data.input.staffCoverage.breaks=[];
 assert.equal(verifyReceipt(JSON.stringify(data),build).reason,'inputChanged');
});
