import test from 'node:test';
import assert from 'node:assert/strict';
import {generateForecast,compare,run,receipt,basketProfile,PRODUCTS,SLOT_NAMES} from '../decision-lab-engine.mjs';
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
