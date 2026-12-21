/** Descriptive diagnostics on synthetic receipts. No inference about real people or shops. */
export const MAX_PROMOTION_UPLIFT=50;
export const SEGMENTS=Object.freeze(['bio','freeFrom','premium']);
const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const dayOfWeek=date=>new Date(date+'T00:00:00Z').getUTCDay();
const weekend=date=>[0,6].includes(dayOfWeek(date));
const bounds=[-Infinity,Infinity];

function grouped(values,key){
 const result=new Map();
 for(const x of values){const k=key(x);if(!result.has(k))result.set(k,[]);result.get(k).push(x);}
 return result;
}
function hasTag(item,tag){
 const tags=item.tags??item.flags;
 if(Array.isArray(tags))return tags.includes(tag);
 return Boolean(tags?.[tag]??item[tag]??(item.segment===tag));
}
const qty=i=>i.qty??i.quantity??1;
const price=i=>i.priceHuf??i.price??i.unitPriceHuf;
const unitCost=i=>i.costHuf??i.cost??i.unitCostHuf;
const storeId=r=>r.storeId??r.store;
const ageId=r=>r.ageGroup??r.age??r.cohort;
const dateId=r=>r.date??r.day;
const itemsOf=r=>r.items??r.lines??[];
const receiptValue=r=>itemsOf(r).reduce((s,i)=>s+qty(i)*price(i),0);
const tagged=(r,tag)=>itemsOf(r).some(i=>hasTag(i,tag)&&qty(i)>0);
function choose(receipts,store='all',age='all'){
 return receipts.filter(r=>(store==='all'||storeId(r)===store)&&(age==='all'||ageId(r)===age));
}

/** Average receipt metric and approximate day-cluster interval. Equal receipts in point
 * estimate; unequal day volumes are handled by daily score residuals in variance. */
function dailyEstimate(rows,value,limit=bounds,minDays=6,minReceipts=24){
 const n=rows.length, m=mean(rows.map(value));
 const groups=grouped(rows,dateId), days=groups.size;
 let error=null;
 if(n>=minReceipts&&days>=minDays){
  const squared=[...groups.values()].reduce((s,day)=>s+day.reduce((d,r)=>d+value(r)-m,0)**2,0);
  error=Math.sqrt(squared*(days/(days-1)))/n;
 }
 const interval=error===null?null:[
  Math.max(limit[0],m-1.96*error),Math.min(limit[1],m+1.96*error)
 ];
 return {value:m,n,days,error,interval};
}
export function productMix(receipts,storeIds,ageGroups){
 return storeIds.flatMap(store=>ageGroups.map(age=>{
  const sample=choose(receipts,store,age);
  return {store,age,baskets:sample.length,days:grouped(sample,dateId).size,
   segments:Object.fromEntries(SEGMENTS.map(id=>{
    const report=dailyEstimate(sample,r=>tagged(r,id)?1:0,[0,1]);
    return [id,{...report,count:sample.filter(r=>tagged(r,id)).length}];
   }))};
 }));
}
export function assortmentRanking(receipts,storeIds){
 return storeIds.map(store=>{
  const sample=choose(receipts,store), premium=sample.filter(r=>tagged(r,'premium'));
  const share=dailyEstimate(sample,r=>tagged(r,'premium')?1:0,[0,1]);
  const adequate=share.interval!==null&&share.days>=10&&share.n>=80&&premium.length>=12&&premium.length<share.n;
  return {store,premium:premium.length,share,basketValue:mean(premium.map(receiptValue)),
   otherBasketValue:mean(sample.filter(r=>!tagged(r,'premium')).map(receiptValue)),adequate};
 }).sort((a,b)=>Number(b.adequate)-Number(a.adequate)||
  (b.share.interval?.[0]??-1)-(a.share.interval?.[0]??-1)||
  (b.share.value??-1)-(a.share.value??-1)||String(a.store).localeCompare(String(b.store)));
}
export function analysisPeriod(date){
 const [year,month,day]=date.split('-').map(Number);
 const last=new Date(Date.UTC(year,month,0)).getUTCDate();
 const remaining=last-day;
 if(remaining>=0&&remaining<3)return 'end';
 if(remaining>=5&&remaining<=15)return 'reference';
 return null;
}
export function monthEndSignal(receipts,store,age){
 const sample=choose(receipts,store,age).filter(r=>analysisPeriod(dateId(r))!==null);
 const periods=Object.fromEntries(['reference','end'].map(period=>{
  const members=sample.filter(r=>analysisPeriod(dateId(r))===period);
  const groups=[false,true].map(dayType=>dailyEstimate(members.filter(r=>weekend(dateId(r))===dayType),receiptValue,bounds,3,12));
  return [period,{n:members.length,days:grouped(members,dateId).size,raw:mean(members.map(receiptValue)),groups}];
 }));
 const monthRows=grouped(sample,r=>dateId(r).slice(0,7));
 const matches=[];
 let missingCells=0;
 for(const [month,rows] of monthRows){
  const [year,index]=month.split('-').map(Number);
  const last=new Date(Date.UTC(year,index,0)).getUTCDate();
  const calendar=Array.from({length:last},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
  const common=[false,true].filter(kind=>['reference','end'].every(p=>
   calendar.some(d=>analysisPeriod(d)===p&&weekend(d)===kind)));
  const cells=common.map(kind=>['reference','end'].map(p=>{
   const planned=calendar.filter(d=>analysisPeriod(d)===p&&weekend(d)===kind).length;
   const cell=rows.filter(r=>analysisPeriod(dateId(r))===p&&weekend(dateId(r))===kind);
   const report=dailyEstimate(cell,receiptValue,bounds,1,1);
   return {...report,adequate:report.n>=12&&report.days>=Math.min(3,planned)};
  }));
  missingCells+=cells.filter(c=>c.some(x=>!x.adequate)).length;
  if(cells.length&&cells.every(c=>c.every(x=>x.adequate))){
   const ref=mean(cells.map(x=>x[0].value)), end=mean(cells.map(x=>x[1].value));
   matches.push({month,types:cells.length,reference:ref,end,delta:end-ref});
  }
 }
 const valid=matches.length>=3&&!missingCells;
 const reference=valid?mean(matches.map(m=>m.reference)):null;
 const end=valid?mean(matches.map(m=>m.end)):null;
 const delta=valid?end-reference:null;
 // Equal weighting on common weekday/weekend support inside each month,
 // then equal weight per month. A conservative small-sample t range uses
 // 4.303 (df=2; conservative when more than three months are present).
 const error=valid?Math.sqrt(matches.reduce((sum,m)=>sum+(m.delta-delta)**2,0)/
    (matches.length-1)/matches.length):null;
 const interval=valid?[delta-4.303*error,delta+4.303*error]:null;
 const status=!valid?'insufficient':interval[1]<0?'lower':interval[0]>0?'higher':'inconclusive';
 return {store,age,periods,adjusted:{reference,end,delta,interval},matches,missingCells,status};
}
export function promotionScenario(receipts,{store,age,tag='premium',discount=10,uplift=3,setup=2000}={}){
 if(!SEGMENTS.includes(tag)||!Number.isFinite(discount)||discount<0||discount>50||
  !Number.isFinite(uplift)||uplift<0||uplift>MAX_PROMOTION_UPLIFT||!Number.isFinite(setup)||setup<0)
  throw new RangeError('Invalid promotion assumptions');
 const sample=choose(receipts,store,age).filter(r=>analysisPeriod(dateId(r))==='end');
 const targets=sample.flatMap(itemsOf).filter(i=>hasTag(i,tag)&&qty(i)>0&&
  Number.isFinite(price(i))&&Number.isFinite(unitCost(i)));
 const units=targets.reduce((s,i)=>s+qty(i),0), n=sample.length;
 const baseBuyerRate=n?sample.filter(r=>tagged(r,tag)).length/n:null;
 if(!units||!n||baseBuyerRate===null||baseBuyerRate===0)return null;
 const itemPrice=targets.reduce((s,i)=>s+price(i)*qty(i),0)/units;
 const cost=targets.reduce((s,i)=>s+unitCost(i)*qty(i),0)/units;
 const unitsPerBuyer=units/(n*baseBuyerRate);
 const eligible=n;
 const baselineUnits=units, maxUnits=n*unitsPerBuyer;
 const discountPrice=itemPrice*(1-discount/100);
 const baseMargin=baselineUnits*(itemPrice-cost);
 const promoUnitMargin=discountPrice-cost;
 const expectedUnits=Math.min(maxUnits,baselineUnits+uplift/100*n*unitsPerBuyer);
 const promoMargin=expectedUnits*promoUnitMargin-setup;
 const requiredUnits=promoUnitMargin>0?(baseMargin+setup)/promoUnitMargin:Infinity;
 return {eligible,baseBuyerRate,unitsPerBuyer,baselineUnits,expectedUnits,maxUnits,
  itemPrice,cost,discountPrice,baseMargin,promoMargin,delta:promoMargin-baseMargin,
  breakEvenUplift:requiredUnits<=maxUnits?Math.max(0,100*(requiredUnits-baselineUnits)/(n*unitsPerBuyer)):null,
  adequate:n>=24&&grouped(sample,dateId).size>=6};
}
