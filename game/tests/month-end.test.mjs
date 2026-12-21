import test from 'node:test';
import assert from 'node:assert/strict';
import {basketComparison,monthEndOffset,promotionComparison} from '../month-end.mjs';

test('month-end uses Budapest local dates, including all month lengths',()=>{
 for(const boundary of ['2025-02-28T22:59:59Z','2024-02-29T22:59:59Z','2026-04-30T21:59:59Z','2026-12-31T22:59:59Z']){
  const ms=Date.parse(boundary);
  assert.equal(monthEndOffset(ms),0);
  assert.equal(monthEndOffset(ms-2*86400000),2);
  assert.ok(monthEndOffset(ms+1000)>=27);
 }
});
test('mix shift creates a false raw signal and zero adjusted change',()=>{
 const r=basketComparison('mix');
 assert.deepEqual(r.raw,{reference:3700,monthEnd:3300,delta:-400});
 assert.deepEqual(r.matched,{reference:3500,monthEnd:3500,delta:0});
 assert.equal(promotionComparison('mix').reason,'MIX_ONLY');
 assert.equal(promotionComparison('mix').result,null);
});
test('same-mix signal is descriptive only and promotion destroys margin',()=>{
 assert.equal(basketComparison('signal').matched.delta,-200);
 const p=promotionComparison('signal');
 assert.equal(p.reason,'REJECT_MARGIN');
 assert.equal(p.result.control.eligibleVisitors,p.result.treatment.eligibleVisitors);
 assert.equal(p.result.unitsDelta,20);assert.equal(p.result.netDeltaFt,-4100);
 assert.equal(p.result.breakEvenUnits,139);
 assert.ok(138*220-500<30000&&139*220-500>=30000);
});
test('missing receipts and missing footfall are null rather than zero',()=>{
 const r=basketComparison('missing');
 assert.equal(r.raw,null);assert.equal(r.matched,null);assert.equal(r.conversion,null);
 assert.equal(promotionComparison('missing').reason,'HOLD_RECEIPT_COVERAGE');
 assert.equal(promotionComparison('missing').result,null);
 assert.throws(()=>basketComparison('__proto__'),RangeError);
});
