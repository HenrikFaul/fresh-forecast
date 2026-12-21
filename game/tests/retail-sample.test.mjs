import test from 'node:test';
import assert from 'node:assert/strict';
import {SAMPLE, makeRetailData} from '../retail-sample.mjs';

const data=makeRetailData();
test('synthetic door-counter data covers every store, calendar day and quarter-hour exactly once',()=>{
  const keys=new Set();
  for(const row of data.visits){
    const id=[row.storeId,row.date,row.minute].join('/');
    assert.ok(!keys.has(id)); keys.add(id);
    assert.ok(row.date>=SAMPLE.start&&row.date<=SAMPLE.end);
    assert.ok(row.minute>=SAMPLE.opens&&row.minute<SAMPLE.closes&&row.minute%15===0);
    assert.ok(Number.isInteger(row.visitors)&&row.visitors>=0);
  }
  assert.equal(keys.size,4*91*52);
  assert.equal(data.synthetic,true);
  assert.ok(data.visits.some(row=>row.visitors===0));
});
test('receipts reconcile to paid purchase counts without conflating them with door counts',()=>{
  const counts=new Map(data.visits.map(v=>[v.storeId+'/'+v.date+'/'+v.minute,v.visitors]));
  const products=new Map(data.products.map(p=>[p.id,p]));
  for(const tx of data.transactions){
    const key=tx.storeId+'/'+tx.date+'/'+(tx.minute-tx.minute%15);
    assert.ok(counts.get(key)>0);counts.set(key,counts.get(key)-1);
    assert.ok(data.ageGroups.includes(tx.ageGroup));
    assert.ok(tx.items.length>=1);
    assert.equal(new Set(tx.items.map(p=>p.id)).size,tx.items.length);
    for(const i of tx.items){
      const p=products.get(i.id);
      assert.equal(i.segment,p.segment);
      assert.equal(i.priceHuf,p.priceHuf);
      assert.equal(i.costHuf,p.costHuf);
      assert.ok(i.qty>=1&&Number.isInteger(i.qty)&&p.capacity>p.reorderPoint);
    }
  }
  assert.ok([...counts.values()].reduce((s,n)=>s+n,0)>0);
});
test('seed has stable case evidence and localized names; alternative seeds produce genuinely different visits',()=>{
  assert.equal(data.transactions.length,83631);
  assert.equal(data.products.length,28);
  assert.ok(data.products.every(p=>p.nameHu&&p.nameDe&&p.nameEn));
  assert.deepEqual(makeRetailData(data.seed).visits,data.visits);
  const a=makeRetailData(2),b=makeRetailData(2);
  assert.deepEqual(a.visits,b.visits);
  assert.deepEqual(a.transactions.slice(0,10),b.transactions.slice(0,10));
  assert.notDeepEqual(a.visits.slice(0,10),data.visits.slice(0,10));
});
