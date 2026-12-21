/** Deterministic, in-browser synthetic POS-line fixture. No API or customer data. */
export const FIXTURE_ID='FF-DQ-POS-01/v1';
export const CUTS=Object.freeze({
  initial:'2026-10-25T18:00:00.000Z',
  backfill:'2026-10-25T21:00:00.000Z',
});
const match=/^[A-Z0-9-]{1,35}$/;
const time = s => {
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s))return NaN;
  const n=Date.parse(s);
  return Number.isFinite(n)&&new Date(n).toISOString()===s?n:NaN;
};
const iso=n=>new Date(n).toISOString();
const payload=r=>[r.storeId,r.receiptId,r.lineId,r.sku,r.units,r.unitHuf,r.occurredAt];
const minute=60000;
export function makeFixture(seed=42109){
  let x=seed>>>0;
  const int=(m)=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x%m;};
  const base=time('2026-10-25T13:00:00.000Z');
  const raw=Array.from({length:18},(_,i)=>{
    const occurred=base+(i*11+int(7))*minute;
    return {rowId:'B'+(101+i),eventId:'EV-'+(101+i),receiptId:'R-'+(80+Math.floor(i/2)),lineId:'L-'+(1+i%2),
      storeId:'FF-07',sku:['WATER','BREAD','APPLE'][int(3)],units:1+int(4),unitHuf:210+50*int(11),
      occurredAt:iso(occurred),receivedAt:iso(occurred+minute)};
  });
  const put=(source,id,patch)=>({...raw[source],rowId:'B'+id,...patch});
  raw.push(put(2,201,{receivedAt:iso(base+210*minute)}));
  raw.push(put(3,202,{receivedAt:iso(base+211*minute)}));
  raw.push(put(6,203,{unitHuf:raw[6].unitHuf+100,receivedAt:iso(base+212*minute)}));
  raw.push(put(4,204,{eventId:'',receivedAt:iso(base+213*minute)}));
  raw.push(put(5,205,{eventId:'EV-205',units:0,receivedAt:iso(base+214*minute)}));
  raw.push(put(7,206,{eventId:'EV-206',occurredAt:'2026-02-31T14:00:00.000Z'}));
  raw.push(put(6,209,{receivedAt:iso(base+215*minute)})); // Unchanged copy of an already conflicted event.
  raw.push(put(8,207,{eventId:'EV-207',receiptId:'R-190',receivedAt:'2026-10-25T18:05:00.000Z'}));
  raw.push(put(9,208,{eventId:'EV-208',receiptId:'R-191',receivedAt:'2026-10-25T18:17:00.000Z'}));
  return raw;
}
function validate(r){
  if(![r.eventId,r.storeId,r.receiptId,r.lineId,r.sku].every(k=>typeof k==='string'&&match.test(k)))return 'INVALID_KEY';
  const event=time(r.occurredAt),arrival=time(r.receivedAt);
  if(!Number.isFinite(event)||!Number.isFinite(arrival)||arrival<event)return 'INVALID_TIMESTAMP';
  if(!Number.isSafeInteger(r.units)||r.units<1||r.units>1000||!Number.isSafeInteger(r.unitHuf)||r.unitHuf<0||r.unitHuf>10000000)return 'INVALID_VALUE';
  return null;
}
export function reconcile(source,cutoff,originalCutoff=CUTS.initial){
  const at=time(cutoff),original=time(originalCutoff);
  if(!Number.isFinite(at)||!Number.isFinite(original))throw new RangeError('INVALID_CUTOFF');
  const audit=[], groups=new Map();
  const mark=(r,outcome,reason)=>audit.push({rowId:r.rowId,eventId:r.eventId||null,outcome,reason,
    occurredAt:r.occurredAt,receivedAt:r.receivedAt,revenueHuf:outcome==='SILVER'?r.units*r.unitHuf:0});
  for(const r of source){
    // Valid future arrivals are outside the snapshot regardless of payload content.
    if(time(r.receivedAt)>at){mark(r,'DEFERRED','AFTER_CUTOFF');continue;}
    const issue=validate(r);
    if(issue){mark(r,'QUARANTINE',issue);continue;}
    if(!groups.has(r.eventId))groups.set(r.eventId,[]);
    groups.get(r.eventId).push(r);
  }
  for(const records of groups.values()){
    const candidates=[...records].sort((a,b)=>a.receivedAt.localeCompare(b.receivedAt)||a.rowId.localeCompare(b.rowId));
    if(new Set(candidates.map(r=>JSON.stringify(payload(r)))).size>1){
      for(const row of candidates)mark(row,'QUARANTINE','PAYLOAD_CONFLICT');
    }else{
      mark(candidates[0],'SILVER',time(candidates[0].receivedAt)>original?'BACKFILLED':'ACCEPTED');
      for(const row of candidates.slice(1))mark(row,'REPLAY','IDENTICAL_REPLAY');
    }
  }
  audit.sort((a,b)=>a.rowId.localeCompare(b.rowId));
  const counts={SILVER:0,REPLAY:0,QUARANTINE:0,DEFERRED:0},reasons={};
  let revenueHuf=0,backfillRows=0;
  for(const r of audit){
    counts[r.outcome]++; reasons[r.reason]=(reasons[r.reason]||0)+1;
    revenueHuf+=r.revenueHuf;backfillRows+=Number(r.reason==='BACKFILLED');
  }
  return {fixtureId:FIXTURE_ID,source:'synthetic-pos-lines',cutoff,bronzeRows:source.length,
    counts,reasons,revenueHuf,backfillRows,audit};
}
