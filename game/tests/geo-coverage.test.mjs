import test from 'node:test';
import assert from 'node:assert/strict';
import {coverage} from '../geo-coverage.mjs';
test('overlapping cells are counted once; boundary-centres are included',()=>{
 const r=coverage();
 assert.deepEqual(r.counts,{left:3,right:4,shared:3,neither:4,unknown:1});
 assert.equal(r.uniqueCovered,10); assert.equal(r.known,14); assert.equal(r.total,15);
 assert.deepEqual(r.rows[8].results,[{state:'within',value:5},{state:'within',value:0}]);
 assert.equal(r.measurement,'NOT_MEASURED');
});
test('closure changes routing instead of rounding unknown and isolated to zero',()=>{
 const r=coverage({closure:true});
 assert.equal(r.counts.shared,0); assert.equal(r.uniqueCovered,9);
 assert.deepEqual(r.rows[8].results[0],{state:'outside',value:12});
 assert.deepEqual(r.rows[14].results[0],{state:'unknown',reason:'unmapped',value:null});
 assert.deepEqual(r.rows[4].results[0],{state:'unreachable',reason:'isolated',value:null});
 assert.ok(!r.edges.some(e=>e.a===7&&e.b===8));
});
test('circle is in metres, independent of graph, with direct distance evidence only',()=>{
 const r=coverage({mode:'direct',closure:true});
 assert.equal(r.selection.radiusMetres,400); assert.equal(r.selection.closure,false);
 assert.equal(r.edges,null); assert.equal(r.counts.shared,5); assert.equal(r.known,15);
 assert.deepEqual(r.rows[8].results[0],{state:'within',value:400});
 assert.ok(r.rows.every(c=>c.results.every(t=>Number.isFinite(t.value))));
});
test('order symmetry, valid controls and serialization throughout the fixture',()=>{
 for(const a of ['FF-07','FF-12','FF-19','FF-23'])for(const b of ['FF-07','FF-12','FF-19','FF-23']){
  if(a===b)continue;
  for(const minutes of [5,8,12])for(const mode of ['walk','direct'])for(const closure of [false,true]){
   const x=coverage({a,b,minutes,mode,closure}),y=coverage({a:b,b:a,minutes,mode,closure});
   assert.equal(x.counts.left,y.counts.right); assert.equal(x.counts.shared,y.counts.shared);
   assert.equal(Object.values(x.counts).reduce((a,b)=>a+b),x.total);
   assert.deepEqual(JSON.parse(JSON.stringify(x)),x);
  }
 }
 for(const opts of [{a:'__proto__'},{b:'FF-07'},{minutes:0},{mode:'zephyr'},{closure:1}]){
  assert.throws(()=>coverage(opts),RangeError);
 }
});
