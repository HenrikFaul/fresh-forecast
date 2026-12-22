import test from 'node:test';
import assert from 'node:assert/strict';
import {locationComparison,shiftReceiptName,compare} from '../decision-lab-engine.mjs';
import {premiumPilot} from '../assortment-pilot.mjs';

test('location chart has a shared absolute ruler and repeatable P90 numbers',()=>{
  const x=locationComparison('ff-07','ff-12',42);
  const y=locationComparison('ff-12','ff-19',42);
  assert.equal(x.scale,y.scale);
  assert.equal(x.scale,40);
  assert.equal(x.a.forecast[4].p90,34);
  assert.equal(x.b.forecast[4].p90,30);
  assert.deepEqual(x.a.forecast,locationComparison('ff-12','ff-07',42).b.forecast);
  assert.equal(y.b.cashier.status,'HOLD');
});
test('same added labor has different synthetic wait effects by location',()=>{
  const x=locationComparison('ff-07','ff-12',42);
  assert.deepEqual([x.a.cashier.baseline.metrics.waitSeconds,x.a.cashier.alternative.metrics.waitSeconds],[140,115]);
  assert.deepEqual([x.b.cashier.baseline.metrics.waitSeconds,x.b.cashier.alternative.metrics.waitSeconds],[174,174]);
  assert.equal(x.a.cashier.alternative.metrics.staffingCost,x.b.cashier.alternative.metrics.staffingCost);
});
test('download file names retain fixture, scenario, store and seed identity',()=>{
  assert.equal(shiftReceiptName(compare('ff-07',42,'refill')),'fresh-forecast-friday-fixture-2-ff-07-refill-seed-42.json');
  assert.match(shiftReceiptName(compare('ff-19',49,'cashier')),/ff-19-cashier-seed-49/);
});
test('matched pilot keeps the control and audience assignment unchanged in placebo',()=>{
 const x=premiumPilot('mixed'), y=premiumPilot('mixed','placebo');
 assert.deepEqual(x,premiumPilot('mixed'));
 assert.deepEqual(x.control,y.control);
 assert.equal(x.treatment.exposures,y.treatment.exposures);
 assert.equal(y.treatment.premium,0);
 assert.equal(y.availability,null);
 assert.equal(y.verdict,'PLACEBO');
 assert.ok(y.interval[0]<0&&y.interval[1]>0);
});
test('premium pilot accounts for substitution, unit contribution, waste and shelf capacity',()=>{
 const x=premiumPilot('scarce');
 assert.ok(x.treatment.displaced>0);
 assert.ok(x.blocks.every(b=>b.premiumSold<=11&&b.tNet===260*b.tRegular+525*b.premiumSold-410*b.discard-850));
 assert.equal(x.verdict,'HOLD_SHELF');
 assert.ok(x.availability<x.limits.availability);
});
test('premium pilot suppresses small samples and exposes ambiguous evidence',()=>{
 assert.equal(premiumPilot('short').verdict,'HOLD_SAMPLE');
 assert.equal(premiumPilot('mixed').verdict,'CONTINUE_MEASURING');
 assert.throws(()=>premiumPilot('__proto__'),RangeError);
});
