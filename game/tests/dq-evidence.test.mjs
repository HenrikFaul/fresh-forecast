import test from 'node:test';
import assert from 'node:assert/strict';
import {CUTS,makeFixture,reconcile} from '../dq-evidence.mjs';
test('each source row is accounted for exactly once with revenue from Silver only',()=>{
 const rows=makeFixture(), initial=reconcile(rows,CUTS.initial);
 assert.equal(rows.length,27);
 assert.deepEqual(initial.counts,{SILVER:17,REPLAY:2,QUARANTINE:6,DEFERRED:2});
 assert.equal(new Set(initial.audit.map(r=>r.rowId)).size,rows.length);
 assert.equal(Object.values(initial.counts).reduce((a,b)=>a+b),initial.bronzeRows);
 assert.equal(initial.revenueHuf,24060);
 assert.deepEqual(reconcile([...rows].reverse(),CUTS.initial),initial);
 assert.notDeepEqual(makeFixture(7),rows);
});
test('all arrived copies of conflicting event are quarantined; exact replay adds no revenue',()=>{
 const rows=makeFixture(), initial=reconcile(rows,CUTS.initial);
 assert.equal(initial.reasons.PAYLOAD_CONFLICT,3);
 assert.ok(initial.audit.filter(r=>r.eventId==='EV-107').every(r=>r.outcome==='QUARANTINE'));
 const replay={...rows[0],rowId:'B990'};
 const repeated=reconcile([...rows,replay],CUTS.initial);
 assert.equal(repeated.counts.REPLAY,3);
 assert.equal(repeated.revenueHuf,initial.revenueHuf);
});
test('invalid input remains quarantined; later snapshot backfills without rewriting prior output',()=>{
 const rows=makeFixture(), initial=reconcile(rows,CUTS.initial);
 assert.equal(initial.reasons.INVALID_KEY,1);
 assert.equal(initial.reasons.INVALID_TIMESTAMP,1);
 assert.equal(initial.reasons.INVALID_VALUE,1);
 const later=reconcile(rows,CUTS.backfill);
 assert.deepEqual(later.counts,{SILVER:19,REPLAY:2,QUARANTINE:6,DEFERRED:0});
 assert.equal(later.backfillRows,2);
 assert.equal(later.revenueHuf-initial.revenueHuf,3360);
 assert.equal(initial.reasons.AFTER_CUTOFF,2);
 assert.throws(()=>reconcile(rows,'2026-02-31T14:00:00.000Z'),RangeError);
});
