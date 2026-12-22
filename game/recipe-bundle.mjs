/** FF-221/222: read-only, synthetic whole-pack snapshot. No dietary advice. */
export const BUNDLE_VERSION='recipe-shelf-v1';
export const AS_OF='2026-11-20T15:00:00+01:00';
export const RECIPE=Object.freeze({
 id:'pantry-dinner',version:1,servings:4,
 requirements:Object.freeze([
  Object.freeze({id:'lentils',amount:.45,unit:'kg'}),
  Object.freeze({id:'side',amount:300,unit:'g'}),
  Object.freeze({id:'tomato',amount:400,unit:'g'}),
 ]),
});
const row=(sku,ingredient,size,unit,mapping,label)=>Object.freeze({sku,ingredient,size,unit,mapping,label,source:'synthetic-pack-register-v1'});
export const PACKS=Object.freeze([
 row('lentils-250','lentils',250,'g','primary','documented'),
 row('lentils-450','lentils',.45,'kg','primary','documented'),
 row('rice-300','side',300,'g','primary','documented'),
 row('tomato-400','tomato',400,'g','primary','documented'),
 row('tomato-alt-400','tomato',.4,'kg','approved','documented'),
 row('sauce-400','tomato',400,'ml','approved','documented'),
 row('tomato-unknown','tomato',400,'g','approved','unknown'),
 row('tomato-unapproved','tomato',400,'g','unapproved','documented'),
]);
const LOT_SOURCE='synthetic-inventory-snapshot-v1';
const lot=(sku,id,count,days,extra={})=>Object.freeze({sku,id,count,days,source:LOT_SOURCE,...extra});
export const SNAPSHOTS=Object.freeze({
 'FF-07':Object.freeze([
  lot('lentils-250','L01',2,3),lot('lentils-250','L02',2,21),lot('lentils-450','L03',3,28),
  lot('rice-300','R01',5,90),lot('tomato-400','T01',1,2),lot('tomato-400','T00',4,0),
  lot('tomato-alt-400','A01',0,9),lot('sauce-400','S01',8,8),lot('tomato-unknown','U01',7,9),lot('tomato-unapproved','Q01',6,10),
 ]),
 'FF-12':Object.freeze([
  lot('lentils-250','L11',5,20,{reserved:1}),lot('lentils-450','L12',2,25),
  lot('rice-300','R11',4,90),lot('tomato-400','T11',0,2),
  lot('tomato-alt-400','A13',2,10),lot('tomato-alt-400','A12',1,3),
  lot('sauce-400','S11',5,8),lot('tomato-unknown','U11',4,9),lot('tomato-unapproved','Q11',5,10),
 ]),
});
const conversions={g:['mass',1],kg:['mass',1000],ml:['volume',1],l:['volume',1000],each:['count',1]};
export function normalise(amount,unit){
 const c=Object.hasOwn(conversions,unit)?conversions[unit]:null;
 if(!c||typeof amount!=='number'||amount<=0||!Number.isSafeInteger(amount*c[1]))return null;
 return {dimension:c[0],value:amount*c[1],unit:c[0]==='mass'?'g':c[0]==='volume'?'ml':'each'};
}
const asc=(a,b)=>a<b?-1:a>b?1:0;
const lotOrder=(a,b)=>a.days-b.days||asc(a.id,b.id);
export function planBundle({recipe=RECIPE,packs=PACKS,lots,exclude=null}){
 if(!Array.isArray(lots)||!Array.isArray(packs)||!Number.isSafeInteger(recipe?.servings)||recipe.servings<=0||
    !Array.isArray(recipe.requirements)||!recipe.requirements.length)throw new TypeError('Invalid bundle input');
 if(new Set(packs.map(p=>p.sku)).size!==packs.length||new Set(lots.map(l=>l.id)).size!==lots.length||
    new Set(recipe.requirements.map(r=>r.id)).size!==recipe.requirements.length)throw new RangeError('Duplicate SKU, lot or ingredient');
 const lines=recipe.requirements.map(r=>{
  const need=normalise(r.amount,r.unit);
  if(!need)throw new RangeError('Invalid recipe requirement');
  const groups=[];
  const candidates=packs.filter(p=>p.ingredient===r.id).map(p=>{
   const size=normalise(p.size,p.unit);
   const audit={sku:p.sku,mapping:p.mapping,pack:size,source:p.source??null,usable:null,maxBundles:0,packCount:null,excludedPacks:0};
   const deny=reason=>({...audit,reason});
   if(!p.source)return deny('SOURCE_MISSING');
   if(!['approved','primary'].includes(p.mapping))return deny('NOT_APPROVED');
   if(!size||need.dimension!==size.dimension)return deny('UNIT_MISMATCH');
   if(p.label!=='documented')return deny('LABEL_UNKNOWN');
   if(p.sku===exclude)return deny('SCENARIO_EXCLUDED');
   const seen=lots.filter(l=>l.sku===p.sku);
   if(!seen.length||seen.some(l=>!l.source))return deny('STOCK_UNKNOWN');
   if(seen.some(l=>!Number.isInteger(l.count)||l.count<0||!Number.isInteger(l.days)||!Number.isInteger(l.reserved??0)||
      (l.reserved??0)<0||(l.reserved??0)>l.count))return deny('STOCK_INVALID');
   const eligible=seen.filter(l=>l.days>0).sort(lotOrder).map(l=>({...l,usable:l.count-(l.reserved??0)}));
   const usable=eligible.reduce((sum,l)=>sum+l.usable,0);
   const count=Math.ceil(need.value/size.value);
   const maxBundles=Math.floor(usable/count);
   // Each bundle uses sealed packs of one SKU for this ingredient. FEFO
   // consumes the earliest usable lot for that SKU, not expired stock.
   if(maxBundles){
    const first=eligible.find(l=>l.usable>0);
    groups.push({sku:p.sku,mapping:p.mapping,perBundle:count,size,remaining:maxBundles,earliest:first.days,
     lots:eligible.map(l=>({id:l.id,days:l.days,left:l.usable}))});
   }
   return {...audit,usable,maxBundles,packCount:count,excludedPacks:seen.reduce((sum,l)=>sum+l.count,0)-usable,
    sources:[...new Set(seen.map(l=>l.source))],reason:maxBundles?'ELIGIBLE':usable?'INSUFFICIENT_PACKS':'NO_USABLE_STOCK'};
  });
  const uncertain=!candidates.length||candidates.some(c=>['STOCK_UNKNOWN','STOCK_INVALID','SOURCE_MISSING'].includes(c.reason));
  return {id:r.id,need,candidates,groups,uncertain,capacity:candidates.reduce((n,c)=>n+c.maxBundles,0)};
 });
 const complete=Math.min(...lines.map(l=>l.capacity));
 const uncertain=lines.some(l=>l.uncertain);
 // Only reserve a recipe equivalent when every required ingredient is available.
 for(const line of lines){
  line.picks=[];
  for(let i=0;i<complete;i++){
   const group=line.groups.filter(g=>g.remaining>0).sort((a,b)=>a.earliest-b.earliest||
    Number(a.mapping!=='primary')-Number(b.mapping!=='primary')||asc(a.sku,b.sku))[0];
   let left=group.perBundle;
   for(const l of group.lots){
    const count=Math.min(l.left,left);
    if(!count)continue;
    left-=count;l.left-=count;
    line.picks.push({bundle:i+1,sku:group.sku,lot:l.id,days:l.days,count,size:group.size,mapping:group.mapping});
    if(!left)break;
   }
   group.remaining--;
   group.earliest=group.lots.find(l=>l.left>0)?.days??Infinity;
  }
  delete line.groups;
 }
 return {version:BUNDLE_VERSION,recipe:{id:recipe.id,version:recipe.version,servings:recipe.servings},
  complete,servings:complete*recipe.servings,uncertain,status:complete?(uncertain?'LOWER_BOUND':'READY'):(uncertain?'HOLD':'BLOCKED'),
  bottlenecks:lines.filter(line=>line.capacity===complete).map(line=>line.id),lines};
}
export function sampleBundle(storeId,stockout=false){
 if(!Object.hasOwn(SNAPSHOTS,storeId))throw new RangeError('Unknown snapshot');
 const exclude=stockout?(storeId==='FF-07'?'tomato-400':'tomato-alt-400'):null;
 const lots=SNAPSHOTS[storeId];
 return {storeId,asOf:AS_OF,source:LOT_SOURCE,exclude,...planBundle({lots,exclude})};
}
