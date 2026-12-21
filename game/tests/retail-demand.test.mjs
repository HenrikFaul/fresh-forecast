import test from 'node:test';
import assert from 'node:assert/strict';
import {basketDistribution,shelfPlan,trafficPlan,quantile} from '../retail-demand.mjs';
import {makeRetailData} from '../retail-sample.mjs';
const dataset=makeRetailData();
test('paired footfall counts include all 52 bins, 65 weekdays and same comparison clock',()=>{
 const r=trafficPlan('FF-07','FF-12',18,20,'weekday');
 assert.equal(r.primaryDays,65);
 assert.equal(r.comparisonDays,65);
 assert.equal(r.rows.length,52);
 assert.equal(r.peak.time,'16:45');
 assert.equal(r.peak.p90,20);
 assert.ok(r.rows.every(x=>x.n===65&&x.referenceN===65&&x.p50<=x.p90&&x.p90<=r.scale));
 const observed=dataset.visits.filter(x=>x.storeId==='FF-07'&&x.minute===1005&&[1,2,3,4,5].includes(new Date(x.date).getUTCDay())).map(x=>x.visitors);
 assert.equal(r.peak.p90,quantile(observed,.9));
 assert.ok(trafficPlan('FF-07','FF-12',90,20,'weekday').earliestPrepare===null);
 assert.notEqual(trafficPlan('FF-07','FF-12',18,20,'weekend').peak.time,r.peak.time);
});
test('receipt grain: quantities, value bands and one occurrence of repeat items',()=>{
 const transactions=Array.from({length:40},(_,i)=>({items:i<10?[{id:'a',priceHuf:700,qty:2},{id:'a',priceHuf:700,qty:1},{id:'b',priceHuf:500,qty:1}]:[{id:'a',priceHuf:700,qty:1}]}));
 const r=basketDistribution(transactions), a=r.products.find(x=>x.id==='a');
 assert.equal(r.n,40);assert.equal(r.bands[0].n,30);assert.equal(r.bands[1].n,10);
 assert.equal(r.p90,2600);assert.equal(r.p50,700);
 assert.equal(a.baskets,40);assert.equal(a.units,60);assert.equal(r.links[0].joint,10);assert.equal(r.links[0].lift,1);
 assert.equal(r.sizeBands.find(x=>x.units===4).n,10);
 assert.deepEqual(basketDistribution([]).links,[]);
});
test('shelf residuals are P90 cumulative paid units against actual fixture shelf assumptions',()=>{
 const r=shelfPlan('FF-07','weekday',20);
 assert.equal(r.status,'READY');assert.equal(r.days,65);
 assert.equal(r.basket.n,16215);
 assert.equal(r.basket.bands.reduce((a,b)=>a+b.n,0),r.basket.n);
 assert.equal(r.basket.sizeBands.reduce((a,b)=>a+b.n,0),r.basket.n);
 assert.ok(r.priorities.length>=20&&r.priorities[0].criticalAt);
 for(const p of r.priorities){
   assert.equal(p.exposure.length,52);assert.ok(p.daysAtRisk<=r.days);
   p.exposure.forEach((v,i)=>{assert.equal(v.left,Math.max(0,p.capacity-v.usedP90));if(i)assert.ok(v.usedP90>=p.exposure[i-1].usedP90);});
 }
 const next=shelfPlan('FF-07','weekday',45);
 assert.equal(r.priorities[0].criticalAt,next.priorities[0].criticalAt);
 assert.ok(next.priorities[0].inspectAt<=r.priorities[0].inspectAt);
});
test('invalid input and missing observations are not silently treated as evidence',()=>{
 assert.throws(()=>trafficPlan('BAD','FF-12',18),RangeError);
 assert.throws(()=>trafficPlan('FF-07','FF-12',999),RangeError);
 assert.throws(()=>shelfPlan('FF-07','someday'),RangeError);
 assert.equal(shelfPlan('FF-07','all',20,{...dataset,visits:[],transactions:[]}).status,'HOLD_SAMPLE');
 const t=trafficPlan('FF-07','FF-12',18,20,'all',{...dataset,visits:[]});
 assert.equal(t.peak,null);
 assert.equal(t.earliestPrepare,null);
});

test('preparation follows every distinct above-threshold rush, not just the first or largest',()=>{
 const r=trafficPlan('FF-07','FF-12',14,20,'weekday');
 assert.equal(r.peak.time,'16:45');
 assert.equal(r.earliestPrepare,'08:25');
 assert.deepEqual(r.rushWindows,[{startMinute:525,endMinute:585,prepMinute:505,peakP90:18},
  {startMinute:945,endMinute:1080,prepMinute:925,peakP90:20}]);
 assert.equal(r.overSlots,r.rushWindows.reduce((sum,w)=>sum+(w.endMinute-w.startMinute)/15,0));
 assert.deepEqual(trafficPlan('FF-07','FF-12',20,20,'weekday').rushWindows,[]);
});
