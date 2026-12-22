/** Descriptive diagnostics on a single, fictional receipt/footfall fixture. */
import {makeRetailData,SAMPLE} from './retail-sample.mjs?v=20261222-copy1';
let fixture;
const data=()=>fixture??=(makeRetailData());
export const VALUE_BANDS=Object.freeze([[0,2500],[2500,5000],[5000,7500],[7500,10000],[10000,null]].map(Object.freeze));
export const DAY_GROUPS=Object.freeze(['all','weekday','weekend']);
const sum=(values)=>values.reduce((a,b)=>a+b,0);
const sorted=(values)=>[...values].sort((a,b)=>a-b);
export const quantile=(values,p)=>values.length?sorted(values)[Math.ceil(values.length*p)-1]:null;
const int=(n,min,max)=>{if(!Number.isInteger(n)||n<min||n>max)throw RangeError('Invalid setting');return n;};
export const clock=(minute)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
export const isWeekend=(date)=>[0,6].includes(new Date(date+'T00:00:00Z').getUTCDay());
const matches=(date,group)=>group==='all'||isWeekend(date)===(group==='weekend');
const getStore=(id,d)=>{const s=d.stores.find(x=>x.id===id);if(!s)throw RangeError('Unknown store');return s;};
const checkGroup=(group)=>{if(!DAY_GROUPS.includes(group))throw RangeError('Unknown day group');};
export function demandStores(){return data().stores;}

function visitBins(visits,id,group){
 const bins=new Map(), dates=new Set();
 for(const row of visits){
  if(row.storeId!==id||!matches(row.date,group))continue;
  const point=bins.get(row.minute)??new Map();
  if(point.has(row.date)) throw Error('Duplicate visit bin');
  point.set(row.date,row.visitors);bins.set(row.minute,point);dates.add(row.date);
 }
 const rows=[...bins].sort((a,b)=>a[0]-b[0]).map(([minute,observations])=>{
   const counts=[...observations.values()];
   return {minute,time:clock(minute),n:counts.length,p50:quantile(counts,.5),p90:quantile(counts,.9)};
 });
 return {n:dates.size,rows};
}
export function trafficPlan(id,reference,capacity=28,lead=20,group='all',d=data()){
 getStore(id,d);getStore(reference,d);int(capacity,8,90);int(lead,5,45);checkGroup(group);
 const a=visitBins(d.visits,id,group), b=id===reference?a:visitBins(d.visits,reference,group);
 const lookup=new Map(b.rows.map(r=>[r.minute,r]));
 const rows=a.rows.map(row=>({...row,referenceP90:lookup.get(row.minute)?.p90??null,referenceN:lookup.get(row.minute)?.n??0,above:Math.max(0,row.p90-capacity)}));
 const peak=rows.reduce((x,y)=>!x||y.p90>x.p90?y:x,null);
 const rushWindows=[];
 for(const point of rows){
   if(!point.above)continue;
   const last=rushWindows.at(-1), endMinute=point.minute+SAMPLE.binMinutes;
   if(last?.endMinute===point.minute){
     last.endMinute=endMinute;
     last.peakP90=Math.max(last.peakP90,point.p90);
   }else rushWindows.push({startMinute:point.minute,endMinute,
     prepMinute:Math.max(0,point.minute-lead),peakP90:point.p90});
 }
 const peakIndex=peak?rows.indexOf(peak):-1;
 const start=peak?Math.max(0,Math.min(peakIndex-3,rows.length-8)):0;
 return {source:'synthetic',id,reference,group,primaryDays:a.n,comparisonDays:b.n,capacity,lead,rows,detail:rows.slice(start,start+8),peak,
   overSlots:rows.filter(r=>r.above>0).length,
   rushWindows,earliestPrepare:rushWindows.length?clock(rushWindows[0].prepMinute):null,
   scale:Math.ceil(Math.max(capacity,...rows.flatMap(r=>[r.p90,r.referenceP90??0]))/10)*10};
}

export function basketDistribution(transactions){
  const n=transactions.length, values=[], sizes=[], productStats=new Map(), pairs=new Map();
  for(const t of transactions){
    const unique=new Set();let value=0, size=0;
    for(const i of t.items){
      const stat=productStats.get(i.id)??{id:i.id,category:i.category,segment:i.segment,baskets:0,units:0,revenue:0};
      if(!unique.has(i.id))stat.baskets++;
      stat.units+=i.qty;stat.revenue+=i.qty*i.priceHuf;
      productStats.set(i.id,stat);value+=i.qty*i.priceHuf;size+=i.qty;
      unique.add(i.id);
    }
    const ids=[...unique].sort();
    ids.forEach((left,index)=>ids.slice(index+1).forEach(right=>{const key=left+'|'+right;pairs.set(key,(pairs.get(key)||0)+1);}));
    values.push(value);sizes.push(size);
  }
  const bands=VALUE_BANDS.map(([min,max])=>({min,max,n:values.filter(x=>x>=min&&(max===null||x<max)).length}));
  const sizeBands=[1,2,3,4,5,6].map(units=>({units,n:sizes.filter(x=>units===6?x>=6:x===units).length}));
  const products=[...productStats.values()].map(x=>({...x,reach:n?x.baskets/n:null}));
  const links=[...pairs.entries()].flatMap(([key,joint])=>{
    if(joint<10||n<30)return [];
    const [left,right]=key.split('|');
    return [{left,right,joint,support:joint/n,lift:joint*n/(productStats.get(left).baskets*productStats.get(right).baskets)}];
  }).sort((a,b)=>b.joint-a.joint||a.left.localeCompare(b.left)||a.right.localeCompare(b.right));
  return {n,bands,sizeBands,products,links,p10:quantile(values,.1),p50:quantile(values,.5),p90:quantile(values,.9),
    mean:n?sum(values)/n:null,units:sum(sizes),value:sum(values),medianUnits:quantile(sizes,.5)};
}

const cache=new Map();
export function shelfPlan(id,group='all',advance=20,sample){
 getStore(id,sample??data());checkGroup(group);int(advance,5,45);
 const cacheKey=[id,group,advance].join(':');
 if(!sample&&cache.has(cacheKey))return cache.get(cacheKey);
 const d=sample??data(), sales=d.transactions.filter(r=>r.storeId===id&&matches(r.date,group));
 const visits=visitBins(d.visits,id,group);
 const dates=[...new Set(d.visits.filter(r=>r.storeId===id&&matches(r.date,group)).map(r=>r.date))].sort();
 const basket=basketDistribution(sales);
 const spendByDay=new Map(), byDate=new Map(dates.map(date=>[date,new Map()]));
 for(const r of sales){
  const time=Math.floor(r.minute/15)*15, day=byDate.get(r.date), total=r.items.reduce((a,i)=>a+i.qty*i.priceHuf,0);
  const spend=spendByDay.get(r.date)??{value:0,n:0};spend.value+=total;spend.n++;spendByDay.set(r.date,spend);
  if(!day)continue;
  const bin=day.get(time)??new Map();for(const line of r.items)bin.set(line.id,(bin.get(line.id)||0)+line.qty);
  day.set(time,bin);
 }
 const slots=visits.rows.map(r=>r.minute);
 const priorities=d.products.flatMap(p=>{
  const capacity=p.capacity,reorderPoint=p.reorderPoint;
  if(!Number.isFinite(capacity)||!Number.isFinite(reorderPoint)||reorderPoint<0||capacity<1||reorderPoint>=capacity)return [];
  const cumulative=dates.map(date=>{
    const bins=byDate.get(date);let n=0;
    return slots.map(time=>n+=(bins.get(time)?.get(p.id)||0));
  });
  const exposure=slots.map((time,i)=>({time:clock(time+15),minute:time+15,usedP90:quantile(cumulative.map(a=>a[i]),.9)}));
  for(const row of exposure)row.left=row.usedP90===null?null:Math.max(0,capacity-row.usedP90);
  const first=exposure.find(x=>x.left!==null&&x.left<=reorderPoint), tail=exposure.at(-1), closeLeft=tail?.left??null;
  const daysAtRisk=cumulative.filter(arr=>arr.length&&capacity-arr.at(-1)<=reorderPoint).length;
  return [{id:p.id,category:p.category,segment:p.segment,capacity,reorderPoint,daysAtRisk,closeLeft,exposure,
    criticalAt:first?.time??null,criticalMinute:first?.minute??Infinity,inspectAt:first?clock(Math.max(slots[0],first.minute-advance)):null}];
 }).sort((a,b)=>a.criticalMinute<b.criticalMinute?-1:a.criticalMinute>b.criticalMinute?1:b.daysAtRisk-a.daysAtRisk||a.id.localeCompare(b.id));
 const reason=dates.length<10?'HOLD_SAMPLE':!basket.n?'HOLD_RECEIPTS':'READY';
 const out={source:'synthetic',id,group,advance,days:dates.length,status:reason,basket,priorities,
  slots,meanBasketByDate:dates.map(date=>({date,n:spendByDay.get(date)?.n??0,mean:spendByDay.has(date)?spendByDay.get(date).value/spendByDay.get(date).n:null}))};
 if(!sample){if(cache.size>=24)cache.delete(cache.keys().next().value);cache.set(cacheKey,out);}
 return out;
}
