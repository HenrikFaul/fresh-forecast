import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalise,planBundle,sampleBundle,PACKS,SNAPSHOTS} from '../recipe-bundle.mjs';

test('FF-221 normalises kg to g, not ml; rejects fractional packs and unknown units',()=>{
 assert.deepEqual(normalise(.45,'kg'),normalise(450,'g'));
 assert.notEqual(normalise(400,'g').dimension,normalise(.4,'l').dimension);
 for(const [n,u] of [[.5,'each'],['400','g'],[1,'constructor'],[0,'g'],[Infinity,'ml']])
  assert.equal(normalise(n,u),null);
});
test('FF-221 whole sealed packs: two 250 g packs or one 450 g pack, no leftover reuse',()=>{
 const r=sampleBundle('FF-07');
 const l=r.lines[0];
 assert.equal(l.capacity,5);
 assert.equal(l.candidates[0].packCount,2);
 assert.equal(l.candidates[1].packCount,1);
 assert.deepEqual(l.picks.map(p=>[p.lot,p.count]),[['L01',2]]);
 assert.equal(r.complete,1);
 assert.equal(r.servings,4);
 assert.deepEqual(r.bottlenecks,['tomato']);
 assert.equal(r.source,'synthetic-inventory-snapshot-v1');
});
test('FF-222 approves only documented mass alternatives and allocates earliest eligible lots',()=>{
 const r=sampleBundle('FF-12');
 assert.deepEqual([r.status,r.complete,r.servings],['READY',3,12]);
 const t=r.lines.find(l=>l.id==='tomato');
 assert.deepEqual(t.picks.map(p=>[p.sku,p.lot]),[
  ['tomato-alt-400','A12'],['tomato-alt-400','A13'],['tomato-alt-400','A13'],
 ]);
 assert.deepEqual(Object.fromEntries(t.candidates.map(c=>[c.sku,c.reason])),{
  'tomato-400':'NO_USABLE_STOCK','tomato-alt-400':'ELIGIBLE','sauce-400':'UNIT_MISMATCH',
  'tomato-unknown':'LABEL_UNKNOWN','tomato-unapproved':'NOT_APPROVED',
 });
 assert.equal(r.lines[0].candidates[0].excludedPacks,1);
 assert.equal(sampleBundle('FF-07').lines[2].candidates[0].excludedPacks,4);
 for(const id of ['FF-07','FF-12']){
  const knock=sampleBundle(id,true);
  assert.deepEqual([knock.status,knock.complete],['BLOCKED',0]);
  assert.ok(knock.lines.every(l=>l.picks.length===0));
  assert.ok(knock.lines[0].capacity>0);
 }
});
test('FF-221/222 rejects duplicate records and separates unknown, invalid and known zero',()=>{
 const src=SNAPSHOTS['FF-07'];
 assert.throws(()=>planBundle({lots:[...src,src[0]]}),/Duplicate/);
 assert.throws(()=>planBundle({lots:src,packs:[...PACKS,PACKS[0]]}),/Duplicate/);
 const sourceMissing=PACKS.map(p=>p.sku==='tomato-400'?{...p,source:undefined}:p);
 assert.equal(planBundle({lots:src,packs:sourceMissing}).lines[2].candidates[0].reason,'SOURCE_MISSING');
 const removed=src.filter(l=>l.sku!=='tomato-400');
 assert.equal(planBundle({lots:removed}).status,'HOLD');
 const invalid=src.map(l=>l.id==='T01'?{...l,count:-1}:l);
 assert.equal(planBundle({lots:invalid}).lines[2].candidates[0].reason,'STOCK_INVALID');
 const unknown=planBundle({lots:src.filter(l=>l.sku!=='tomato-alt-400')});
 assert.equal(unknown.status,'LOWER_BOUND'); assert.equal(unknown.complete,1);
 const recipe={servings:4,requirements:[{id:'unknown',unit:'g',amount:3}]};
 const unsupported=planBundle({recipe,lots:src});
 assert.equal(unsupported.status,'HOLD');
 assert.equal(unsupported.lines[0].uncertain,true);
});
