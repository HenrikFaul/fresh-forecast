import {storeLocation} from './store-locations.mjs';
/** Deterministic portfolio fixtures. No production estimates or inferred customer traits. */
export const MONTH_END_VERSION='month-end-fixtures-1';
export const TIME_ZONE='Europe/Budapest';
const parts=new Intl.DateTimeFormat('en-CA',{timeZone:TIME_ZONE,year:'numeric',month:'numeric',day:'numeric'});
export function monthEndOffset(instant){
 const local=Object.fromEntries(parts.formatToParts(instant).map(x=>[x.type,+x.value]));
 return new Date(Date.UTC(local.year,local.month,0)).getUTCDate()-local.day;
}
export const CASES=Object.freeze({
 mix:storeLocation('FF-07')+' · Változó hétköznap–hétvége arány',
 signal:storeLocation('FF-12')+' · Eltérés azonos összetétel mellett',
 missing:storeLocation('FF-19')+' · Hiányos nyugtaadat'
});
export const PERIODS=Object.freeze({reference:'Hó vége előtti 4–14. nap',monthEnd:'Utolsó 3 helyi naptári nap'});
const strata=['weekday','weekend'];
const counts={reference:[30,70],monthEnd:[70,30]};
export function basketComparison(caseId){
 if(!Object.hasOwn(CASES,caseId))throw new RangeError('Unknown basket fixture');
 const reference=[3000,4000];
 const monthEnd=caseId==='signal'?[2800,3800]:reference;
 const buckets={reference:[],monthEnd:[]};
 for(const [period,values] of Object.entries({reference,monthEnd})){
  buckets[period]=strata.map((stratum,i)=>{
   const n=period==='monthEnd'&&i===1&&caseId==='missing'?null:counts[period][i];
   return {stratum,completePaidReceipts:n,basketValueFt:n===null?null:values[i],fixedWeight:.5};
  });
 }
 const mean=(rows,fixedWeights)=>rows.reduce((sum,row)=>sum+row.basketValueFt*(fixedWeights?row.fixedWeight:row.completePaidReceipts/rows.reduce((x,r)=>x+r.completePaidReceipts,0)),0);
 const complete=Object.values(buckets).flat().every(r=>r.completePaidReceipts!==null&&r.completePaidReceipts>0);
 const comparison=fixed=>Object.fromEntries(Object.entries(buckets).map(([p,rows])=>[p,Math.round(mean(rows,fixed))]));
 const raw=complete?comparison(false):null, matched=complete?comparison(true):null;
 if(raw)raw.delta=raw.monthEnd-raw.reference;
 if(matched)matched.delta=matched.monthEnd-matched.reference;
 return {fixtureVersion:MONTH_END_VERSION,caseId,source:'synthetic',timezone:TIME_ZONE,periods:PERIODS,comparisonUnit:'complete paid receipt',buckets,raw,matched,
   footfall:null,conversion:null,reason:!complete?'HOLD_RECEIPT_COVERAGE':matched.delta===0?'MIX_ONLY':'DESCRIPTIVE_SIGNAL'};
}
export function promotionComparison(caseId){
 const diagnostic=basketComparison(caseId);
 if(diagnostic.reason!=='DESCRIPTIVE_SIGNAL')return {diagnostic,result:null,reason:diagnostic.reason};
 const control={eligibleVisitors:1000,units:100,unitContributionFt:300,fixedCostFt:0};
 const treatment={eligibleVisitors:1000,units:120,unitContributionFt:220,fixedCostFt:500};
 for(const x of [control,treatment]){
  x.netFt=x.units*x.unitContributionFt-x.fixedCostFt;
  x.netPerVisitorFt=x.netFt/x.eligibleVisitors;
 }
 const result={control,treatment,unitsDelta:treatment.units-control.units,netDeltaFt:treatment.netFt-control.netFt,
  breakEvenUnits:Math.ceil((control.netFt+treatment.fixedCostFt)/treatment.unitContributionFt)};
 return {diagnostic,result,reason:result.netDeltaFt<0?'REJECT_MARGIN':'REVIEW_CONTROLLED_TEST'};
}
