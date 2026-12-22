import {storeLocation} from './store-locations.mjs';
/** Deterministic portfolio fixture, not a forecasting service or live retailer data. */
export const VERSION = 'friday-fixture-2';
export const DATA_CLASSES = Object.freeze({ arrivals:'synthetic fixture', staffing:'synthetic capacity', products:'synthetic product attributes', stores:'illustrative catchments' });
export const SLOT_NAMES = ['15:15','15:30','15:45','16:00','16:15','16:30','16:45','17:00'];
const DURATION = SLOT_NAMES.length * 900;
const CHARGE = 2250;
const OPEN_SHIFT = Object.freeze({available:[[0,DURATION]],breaks:[],limitMinutes:30});
const BREAK_SHIFT = Object.freeze({...OPEN_SHIFT,breaks:[[3900,4500]]});
export const STORES = Object.freeze({
  'ff-07': { label:storeLocation('ff-07'), context:'Szimulált délutáni csúcs közlekedési csomópontnál', drivers:['Átszálló gyalogos forgalom','Munka utáni bevásárlás'], arrival:[10,13,16,30,31,20,15,12], opening:[44,45,24,17,28], qualified:true, dataReady:true, walkMin:7 },
  'ff-12': { label:storeLocation('ff-12'), context:'Fiktív lakónegyed, elnyújtott terhelés', drivers:['Lakóövezeti környezet','Egyenletesebb esti terhelés'], arrival:[12,15,18,23,26,24,17,16], opening:[48,43,20,19,32], qualified:true, dataReady:true, walkMin:12 },
  'ff-25': { label:storeLocation('ff-25'), context:'Fiktív kisebb bolt, ma nincs átirányítható kasszás', drivers:['A feltöltő rendelkezésre áll','Nincs plusz kasszajogosultság'], arrival:[10,13,16,30,31,20,15,12], opening:[44,45,24,17,28], qualified:false, dataReady:true, walkMin:null },
  'ff-26': { label:storeLocation('ff-26'), context:'Fiktív bolt, szünettel átfedő kasszanyitás', drivers:['Tervezett szünet 16:20–16:30'], arrival:[10,13,16,30,31,20,15,12], opening:[44,45,24,17,28], qualified:true, dataReady:true, walkMin:null, coverage:BREAK_SHIFT },
  'ff-19': { label:storeLocation('ff-19'), context:'A bemeneti készletjel nem elég friss', drivers:['Hiányzó készletadat'], arrival:[9,10,14,23,25,26,18,11], opening:[36,29,25,19,28], qualified:false, dataReady:false, walkMin:null }
});
const sku = [
  {id:'bread',label:'Kenyér',price:690,cost:420,detail:'pékáru'},
  {id:'tomato',label:'Paradicsom',price:890,cost:550,detail:'friss termék'},
  {id:'pasta',label:'Tészta',price:720,cost:450,detail:'kamra'},
  {id:'sauce',label:'Paradicsomszósz',price:820,cost:510,detail:'kamra'},
  {id:'milk',label:'Tej',price:570,cost:380,detail:'hűtött'}
];
export const PRODUCTS = Object.freeze(sku.map(Object.freeze));
export const POLICIES = Object.freeze({
  baseline:{label:'Jelenlegi terv', extra:[0,0], stockAt:4500, refill:[35,30,24,24,28], labor:0, flexibleMinutes:0, restockMinutes:0, desc:'Két alap kassza; normál feltöltés 16:30-kor.'},
  cashier:{label:'Plusz kassza', extra:[2700,4500], stockAt:4500, refill:[35,30,24,24,28], labor:CHARGE, flexibleMinutes:30, restockMinutes:0, desc:'Harmadik kassza 16:00–16:30 között; az alap feltöltés megmarad.'},
  refill:{label:'Korábbi feltöltés', extra:[0,0], stockAt:2460, refill:[35,30,24,24,28], labor:980, flexibleMinutes:15, restockMinutes:15, desc:'Ugyanaz az áru 15:56-kor kerül ki; nincs plusz kassza.'},
  balanced:{label:'Szétosztott kapacitás', extra:[2880,3780], stockAt:2520, refill:[35,30,24,24,28], labor:1710, flexibleMinutes:30, restockMinutes:15, desc:'15 perc feltöltés, utána 16:03–16:18 között harmadik kassza.'}
});
function rng(seed) { let a=seed>>>0;return ()=>{ a=(1664525*a+1013904223)>>>0;return a/4294967296; }; }
function randInt(r, a,b){return a+Math.floor(r()*(b-a+1));}
function q(sorted,p){return sorted.length ? sorted[Math.max(0,Math.ceil(p*sorted.length)-1)] : null;}
const asc = (a,b)=>a-b;
function store(storeId) { if (!Object.hasOwn(STORES,storeId)) throw new RangeError('Unknown store'); return STORES[storeId]; }
function seedValue(seed) { if(!Number.isInteger(seed)||seed<0||seed>2147483647) throw new RangeError('Invalid fixture seed');return seed; }
function makeFixture(storeId,seed){
  const s=store(storeId); const arrivalRng=rng(seedValue(seed)); const basketRng=rng(seed+5957);
  const visitors=s.arrival.flatMap((n,i)=>{
    const count=Math.max(0,n+randInt(arrivalRng,-4,4));
    return Array.from({length:count},()=>{
      const arrival=i*900+randInt(arrivalRng,0,894);
      const desired=[randInt(basketRng,0,4)];
      const size=randInt(basketRng,1,6);
      while(desired.length<size)desired.push(randInt(basketRng,0,4));
      return {arrival,desired,patience:randInt(basketRng,120,540),serviceBase:randInt(basketRng,36,82)};
    });
  });
  visitors.sort((a,b)=>a.arrival-b.arrival);
  return visitors.map((o,i)=>({...o,id:i+1}));
}
export function generateForecast(storeId,seed) {
  const fixtures=Array.from({length:21},(_,i)=>makeFixture(storeId,(seedValue(seed)+1000+i*19)%2147483647));
  return SLOT_NAMES.map((time,i)=>{
    const counts=fixtures.map(rows=>rows.filter(r=>Math.floor(r.arrival/900)===i).length).sort(asc);
    return {time,p50:q(counts,.5),p90:q(counts,.9)};
  });
}
function shiftCoverage(s){
  if (!s.dataReady) return null;
  const c=s.coverage||OPEN_SHIFT;
  return {available:c.available.map(x=>[...x]),breaks:c.breaks.map(x=>[...x]),
    limitMinutes:c.limitMinutes,roles:s.qualified?['checkout','restock']:['restock']};
}
function shiftTasks(p){
  return [
    ...(p.extra[0]!==p.extra[1]?[{role:'checkout',start:p.extra[0],end:p.extra[1]}]:[]),
    ...(p.restockMinutes?[{role:'restock',start:p.stockAt-p.restockMinutes*60,end:p.stockAt}]:[])
  ];
}
/** A single synthetic worker; half-open intervals in seconds from 15:15. */
export function staffConstraint(coverage,tasks){
  if (!tasks.length) return null;
  if (!coverage) return 'HOLD_STAFF_UNKNOWN';
  const {available,breaks,limitMinutes,roles}=coverage;
  const valid=(start,end)=>Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=DURATION;
  if(tasks.some(({start,end})=>!valid(start,end))) return 'HOLD_STAFF_WINDOW';
  if(tasks.some(({role})=>!roles.includes(role))) return tasks.some(t=>t.role==='checkout'&&!roles.includes('checkout'))?'HOLD_NO_CASHIER_CERTIFICATION':'HOLD_NO_ROLE';
  const sorted=[...tasks].sort((a,b)=>a.start-b.start);
  if(sorted.some((t,i)=>i>0&&t.start<sorted[i-1].end)) return 'HOLD_STAFF_OVERLAP';
  if(sorted.reduce((sum,t)=>sum+t.end-t.start,0)>limitMinutes*60) return 'HOLD_STAFF_CAPACITY';
  if(sorted.some(t=>breaks.some(([a,b])=>t.start<b&&t.end>a))) return 'HOLD_STAFF_BREAK';
  const windows=[...available].sort(([a],[b])=>a-b).reduce((acc,[a,b])=>{
    const last=acc.at(-1);
    if(last&&a<=last[1]) last[1]=Math.max(last[1],b);
    else acc.push([a,b]);
    return acc;
  },[]);
  if(sorted.some(t=>!windows.some(([a,b])=>t.start>=a&&t.end<=b))) return 'HOLD_STAFF_UNAVAILABLE';
  return null;
}
function canRun(s,p){
  if (!s.dataReady) return 'HOLD_STALE_STOCK';
  return staffConstraint(shiftCoverage(s),shiftTasks(p));
}
export function run(storeId,seed,policyId) {
  const s=store(storeId);
  if (!Object.hasOwn(POLICIES,policyId)) throw new RangeError('Unknown policy');
  const p=POLICIES[policyId];
  const hold=canRun(s,p);
  if (hold) return {status:'HOLD',reason:hold,storeId,seed,policyId,version:VERSION};
  const arrivals=makeFixture(storeId,seed), opening=[...s.opening], stock=[...opening], refilled=Array(5).fill(0), reviewed=[];
  const busy=[null,null,null], queue=[], waits=[], ledger=[], abandoned=[], empty=[];
  let next=0, servedUnits=0, demandUnits=0, stockFound=0, substitutes=0;
  let revenue=0, cogs=0;
  const paid=new Set();
  for(let t=0;t<=DURATION;t++){
    if(t===p.stockAt) stock.forEach((v,i)=>{stock[i]+=p.refill[i]; refilled[i]+=p.refill[i];});
    for(let i=0;i<busy.length;i++){
      const b=busy[i];if(!b||b.finish!==t)continue;
      if(paid.has(b.o.id)) throw new Error('Duplicate paid receipt');
      paid.add(b.o.id); waits.push(b.wait); servedUnits+=b.o.lines.length;
      const lines=b.o.lines.map((sku,i)=>({lineId:i+1,sku:PRODUCTS[sku].id,price:PRODUCTS[sku].price,cost:PRODUCTS[sku].cost}));
      const amount=lines.reduce((sum,line)=>sum+line.price,0), cost=lines.reduce((sum,line)=>sum+line.cost,0);
      ledger.push({receiptId:b.o.id,queueAt:b.o.arrival,serviceAt:b.start,paidAt:t,amount,cost,lines});
      revenue+=amount;cogs+=cost;busy[i]=null;
    }
    while(next<arrivals.length && arrivals[next].arrival===t) {
      const o=arrivals[next++];const lines=[];
      for(const wanted of o.desired){
        demandUnits++;
        if(stock[wanted]>0){stock[wanted]--;stockFound++;lines.push(wanted);continue;}
        // Fixture allowlist: for the recipe use only sauce instead of tomato, not an allergy claim.
        const alternative=wanted===1?3:null;
        if(alternative!==null&&stock[alternative]>0){stock[alternative]--;substitutes++;lines.push(alternative);}
      }
      if(lines.length)queue.push({...o,lines});else empty.push(o.id);
    }
    for(let i=0;i<queue.length;){
      const o=queue[i];if(t-o.arrival<o.patience){i++;continue;}
      abandoned.push(o.id);o.lines.forEach(i=>stock[i]++);queue.splice(i,1);
    }
    for(let i=0;i<busy.length;i++){
      const enabled=i<2 || (t>=p.extra[0]&&t<p.extra[1]);
      if(enabled&&!busy[i]&&queue.length&&t<DURATION){
        const o=queue.shift(), finish=t+o.serviceBase+9*o.lines.length;
        busy[i]={o,finish,start:t,wait:t-o.arrival};
      }
    }
    if(t%900===0 && t<DURATION) reviewed.push({time:SLOT_NAMES[t/900],queueLength:queue.length,availableTills:2+Number(t>=p.extra[0]&&t<p.extra[1]),shelf:[...stock]});
  }
  const inFlight=busy.filter(Boolean).length;
  return {status:'READY',runId:VERSION+'-'+storeId+'-'+seed+'-'+policyId,version:VERSION,storeId,seed,policyId,opening,refilled,closing:stock,reviewed,ledger,
    metrics:{arrivals:arrivals.length,paid:paid.size,revenue,cogs,staffingCost:p.labor,contribution:revenue-cogs-p.labor,
      demandUnits,stockFound,substitutes,servedUnits,availability:demandUnits?stockFound/demandUnits:null,waitSeconds:q(waits.sort(asc),.9),abandoned:abandoned.length,empty:empty.length,censored:queue.length+inFlight}};
}
export function compare(storeId,seed,policyId){
  const baseline=run(storeId,seed,'baseline'), alternative=run(storeId,seed,policyId);
  return {status:baseline.status===alternative.status?baseline.status:'HOLD',baseline,alternative,
    difference:baseline.status==='READY'&&alternative.status==='READY'?
      Object.fromEntries(['waitSeconds','availability','contribution','paid','abandoned'].map(k=>[k, Number.isFinite(baseline.metrics[k])&&Number.isFinite(alternative.metrics[k])?alternative.metrics[k]-baseline.metrics[k]:null])):null};
}
const RECEIPT_SCHEMA='2.1';
export const MAX_RECEIPT_BYTES=512*1024;
function comparisonInput({storeId,seed,policyId}){
  const s=store(storeId);
  const plan=id=>{
    const p=POLICIES[id];
    return {extraTillSeconds:[...p.extra],restockSecond:p.stockAt,
      refill:[...p.refill],laborHuf:p.labor,flexibleMinutes:p.flexibleMinutes,staffTasks:shiftTasks(p)};
  };
  return {
    fixtureVersion:VERSION,storeId,seed,policyId,durationSeconds:DURATION,
    nominalArrivals:[...s.arrival],openingUnits:[...s.opening],stockReady:s.dataReady,staffCoverage:shiftCoverage(s),
    catalog:PRODUCTS.map(({id,price,cost})=>({id,priceHuf:price,costHuf:cost})),
    baselinePlan:plan('baseline'),alternativePlan:plan(policyId)
  };
}
export function receipt(result,build){
  const input=comparisonInput(result.alternative);
  return {schemaVersion:RECEIPT_SCHEMA,fixtureVersion:VERSION,build:build||null,dataClass:'synthetic',origin:'local browser simulation',
    comparisonId:[VERSION,input.storeId,input.seed,input.policyId].join('-'),
    input,
    comparison:'same seed; same exogenous arrival and basket fixtures; only operating policy differs',
    metricRules:{waitSeconds:'P90 queue join→service start across paid receipts only; excluded/abandoned shown separately',availability:'requested units found as requested, excludes substitutions',contribution:'simulated net sales minus COGS minus incremental execution cost; no claimed profit, tax, full overhead or measured store impact'},
    sourceMap:{arrival:'seeded interval arrivals',capacity:'explicit cashier/filler schedule and qualification fixture',stock:'opening and timed replenishment fixture',sales:'paid receipt headers and per-item lines'},
    evidence:{kind:'deterministic local replay',releaseCertification:'NOT_RUN'},result};
}
function sameJson(expected,actual){
  if(expected===actual)return true;
  if(!expected||!actual||typeof expected!=='object'||typeof actual!=='object'||Array.isArray(expected)!==Array.isArray(actual))return false;
  const keys=Object.keys(expected);
  return keys.length===Object.keys(actual).length&&keys.every(k=>Object.hasOwn(actual,k)&&sameJson(expected[k],actual[k]));
}
export function verifyReceipt(raw,build){
  if(typeof raw!=='string')return {status:'FAIL',reason:'invalidFile'};
  if(raw.length>MAX_RECEIPT_BYTES||new TextEncoder().encode(raw).length>MAX_RECEIPT_BYTES)return {status:'FAIL',reason:'tooLarge'};
  let imported;
  try {imported=JSON.parse(raw);} catch {return {status:'FAIL',reason:'invalidFile'};}
  if(!imported||typeof imported!=='object'||Array.isArray(imported))return {status:'FAIL',reason:'invalidFile'};
  const {input}=imported;
  if(typeof build!=='string'||!build||!imported.schemaVersion||!imported.fixtureVersion||!imported.build||!input||
    typeof input!=='object'||!['storeId','seed','policyId'].every(k=>Object.hasOwn(input,k)))
    return {status:'HOLD',reason:'missingOrigin'};
  if(imported.schemaVersion!==RECEIPT_SCHEMA||imported.fixtureVersion!==VERSION||imported.build!==build)
    return {status:'HOLD',reason:'differentBuild'};
  let result;
  try {
    seedValue(input.seed);
    if(typeof input.storeId!=='string'||typeof input.policyId!=='string')return {status:'FAIL',reason:'invalidInput'};
    result=compare(input.storeId,input.seed,input.policyId);
  } catch {return {status:'FAIL',reason:'invalidInput'};}
  const expected=receipt(result,build);
  if(!sameJson(expected.input,input))return {status:'FAIL',reason:'inputChanged'};
  if(!sameJson(expected,imported))return {status:'FAIL',reason:'resultChanged'};
  return {status:result.status==='READY'?'PASS':'HOLD',
    reason:result.status==='READY'?'match':'runHeld',comparisonId:expected.comparisonId,build};
}
/** Receipt-grain KPIs. SKU co-occurrence counts a basket once, even with repeated SKU lines. */
export function basketProfile(ledger){
  if (!Array.isArray(ledger)) throw new TypeError('Expected paid receipts');
  const counts=new Map(), pairs=new Map(), amounts=[], seen=new Set();
  for(const record of ledger){
    if(seen.has(record.receiptId))throw new Error('Duplicate receipt in basket profile');
    seen.add(record.receiptId);amounts.push(record.amount);
    const ids=[...new Set(record.lines.map(line=>line.sku))].sort();
    for(let i=0;i<ids.length;i++){
      const left=ids[i];counts.set(left,1+(counts.get(left)||0));
      for(let j=i+1;j<ids.length;j++){
        const key=left+'|'+ids[j];pairs.set(key,1+(pairs.get(key)||0));
      }
    }
  }
  const n=amounts.length;amounts.sort(asc);
  const links=[...pairs.entries()].flatMap(([key,joint])=>{
    if(joint<10||n<30)return [];
    const [left,right]=key.split('|');
    return [{left,right,joint,support:joint/n,lift:joint*n/(counts.get(left)*counts.get(right))}];
  }).sort((a,b)=>b.joint-a.joint||a.left.localeCompare(b.left)||a.right.localeCompare(b.right));
  return {n,p10:q(amounts,.1),p50:q(amounts,.5),p90:q(amounts,.9),links};
}

/** One shared zero-to-ceiling ruler, independent of which two profiles are shown. */
export function locationComparison(selected, reference, seed){
  const series=id=>({id,label:store(id).label, dataReady:store(id).dataReady,
    forecast:generateForecast(id,seed),cashier:compare(id,seed,'cashier')});
  const a=series(selected), b=selected===reference?a:series(reference);
  const maximum=Math.max(1,...Object.keys(STORES).flatMap(id=>generateForecast(id,seed).map(x=>x.p90)));
  return {a,b,scale:Math.ceil(maximum/10)*10};
}
export function shiftReceiptName(result){
  return ['fresh-forecast', VERSION, result.alternative.storeId, result.alternative.policyId, 'seed-'+result.alternative.seed].join('-')+'.json';
}
