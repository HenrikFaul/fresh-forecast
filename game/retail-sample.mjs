import {storeLocation} from './store-locations.mjs';
/** Synthetic point-of-sale and door-counter fixture, not real retail evidence. */
export const SAMPLE = Object.freeze({id:'leda-retail-2026-autumn-v1', seed:20260901, start:'2026-09-01', end:'2026-11-30',
  timezone:'Europe/Budapest', binMinutes:15, opens:8*60, closes:21*60, synthetic:true});
export const STORES = Object.freeze([
  {id:'FF-07',name:storeLocation('FF-07'),location:'transit',base:4.7,ages:[.34,.33,.23,.10],mix:[.76,.08,.07,.09]},
  {id:'FF-12',name:storeLocation('FF-12'),location:'residential',base:4.0,ages:[.18,.34,.26,.22],mix:[.72,.11,.09,.08]},
  {id:'FF-19',name:storeLocation('FF-19'),location:'office',base:3.6,ages:[.30,.38,.24,.08],mix:[.58,.12,.10,.20]},
  {id:'FF-23',name:storeLocation('FF-23'),location:'suburban',base:4.2,ages:[.15,.42,.26,.17],mix:[.66,.15,.11,.08]},
].map(s=>Object.freeze({...s,ages:Object.freeze(s.ages),mix:Object.freeze(s.mix)})));
export const AGE_GROUPS=Object.freeze(['18–29','30–44','45–59','60+']);
const CATEGORIES=Object.freeze(['produce','bakery','dairy','meat','frozen','drinks','pantry']);
const TIERS=Object.freeze(['standard','bio','freeFrom','premium']);
const tiers=[1,1.42,1.30,1.82];
const shelf=[32,26,34,25,24,44,32];
const names=[
  ['Seasonal fruit','Bio apples','Unsweetened fruit purée','Premium berries'],
  ['Country loaf','Organic rye loaf','Gluten-free rolls','Artisan sourdough'],
  ['Plain yoghurt','Organic natural yoghurt','Lactose-free milk','Premium aged cheese'],
  ['Chicken portions','Organic chicken','Gluten-free turkey slices','Premium cured ham'],
  ['Garden vegetables','Organic frozen peas','Gluten-free frozen meal','Premium frozen dessert'],
  ['Still water','Organic apple juice','Sugar-free iced tea','Premium pressed juice'],
  ['Pasta','Organic oats','Gluten-free pasta','Premium olive oil'],
];
const PRODUCT_NAMES_HU=[
  ['Idénygyümölcs','Bioalma','Cukrozatlan gyümölcspüré','Válogatott bogyós gyümölcs'],
  ['Házi jellegű kenyér','Bio rozskenyér','Gluténmentes zsemle','Kézműves kovászos kenyér'],
  ['Natúr joghurt','Bio natúr joghurt','Laktózmentes tej','Prémium érlelt sajt'],
  ['Darabolt csirke','Bio csirkehús','Gluténmentes pulykafelvágott','Prémium érlelt sonka'],
  ['Zöldségkeverék','Bio fagyasztott borsó','Gluténmentes fagyasztott készétel','Prémium fagyasztott desszert'],
  ['Szénsavmentes víz','Bio almalé','Cukormentes jeges tea','Prémium préselt gyümölcslé'],
  ['Száraztészta','Bio zabpehely','Gluténmentes tészta','Prémium olívaolaj'],
];
const PRODUCT_NAMES_DE=[
  ['Saisonobst','Bio-Äpfel','Ungesüßtes Fruchtpüree','Ausgewählte Beeren'],
  ['Landbrot','Bio-Roggenbrot','Glutenfreie Brötchen','Handwerkliches Sauerteigbrot'],
  ['Naturjoghurt','Bio-Naturjoghurt','Laktosefreie Milch','Gereifter Premiumkäse'],
  ['Hähnchenteile','Bio-Hähnchen','Glutenfreier Putenaufschnitt','Gereifter Premiumschinken'],
  ['Gemüsemischung','Bio-Tiefkühlerbsen','Glutenfreies Tiefkühlgericht','Premium-Tiefkühldessert'],
  ['Stilles Wasser','Bio-Apfelsaft','Zuckerfreier Eistee','Frisch gepresster Premiumsaft'],
  ['Nudeln','Bio-Haferflocken','Glutenfreie Nudeln','Premium-Olivenöl'],
];
const bases=[570,440,530,1210,680,360,760];
export const PRODUCTS=Object.freeze(CATEGORIES.flatMap((category,c)=>TIERS.map((segment,t)=>{
  const priceHuf=Math.round(bases[c]*tiers[t]/10)*10;
  const capacity=Math.max(9,Math.round(shelf[c]*[1,.49,.42,.52][t]));
  return Object.freeze({id:category+'-'+segment,category,segment,priceHuf,
    costHuf:Math.round(priceHuf*[.69,.67,.68,.64][t]),capacity,reorderPoint:Math.ceil(capacity*.33),
    name:names[c][t],nameEn:names[c][t],nameHu:PRODUCT_NAMES_HU[c][t],nameDe:PRODUCT_NAMES_DE[c][t]});
})));
function random(seed) { let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);
  t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;}; }
const draw=(rng, weights)=>{
  let x=rng()*weights.reduce((sum,w)=>sum+w,0);
  for(let i=0;i<weights.length;i++){x-=weights[i];if(x<0)return i;}
  return weights.length-1;
};
const bell=(slot,center,width)=>Math.exp((-0.5*((slot-center)/width)**2));
const peak=(slot,s,dow)=>{
  const weekend=dow===0||dow===6;
  if(s===0) return weekend?5.8*bell(slot,14,4)+4*bell(slot,28,5):6.4*bell(slot,5,3)+9.5*bell(slot,dow===5?33:36,3.8);
  if(s===1) return weekend?8.6*bell(slot,13,4):6.7*bell(slot,39,5)+3.6*bell(slot,10,5);
  if(s===2) return weekend?2.1*bell(slot,15,4):10.7*bell(slot,17,3.8)+6*bell(slot,34,4);
  return weekend?10.3*bell(slot,15,5.6)+4.2*bell(slot,28,5):7.8*bell(slot,38,5.5);
};
function poisson(lambda,rng) {
  let p=1,n=0;const limit=Math.exp(-lambda);
  do {n++;p*=rng();} while(p>limit);
  return n-1;
}
const cohortMix=[[.82,1.12,1.18,1.20],[1,1.07,1.18,1.04],[1.08,1.08,.94,.98],[1.28,.96,.84,.72]];
const endPressure=[[.19,.10,.11,.01],[.15,.07,.08,.03],[.04,.01,.025,.03],[.13,.09,.045,.02]];
const standardWeights=[2.6,2.1,2.4,1.65,1.25,2.0,1.7];
const MS=86_400_000, from=Date.parse(SAMPLE.start+'T00:00:00Z'), through=Date.parse(SAMPLE.end+'T00:00:00Z');
let standardSample;
export function makeRetailData(seed=SAMPLE.seed) {
  if(seed===SAMPLE.seed&&standardSample)return standardSample;
  const rng=random(seed),visits=[],transactions=[];
  for(let day=from;day<=through;day+=MS){
    // UTC here only increments civil calendar dates; all recorded minutes are Budapest local wall time.
    const d=new Date(day),date=d.toISOString().slice(0,10),dow=d.getUTCDay();
    const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    const finalDays=d.getUTCDate()>last-5;
    for(const [si,store] of STORES.entries()){
      const dailyNoise=.80+rng()*.42;
      for(let minute=SAMPLE.opens;minute<SAMPLE.closes;minute+=SAMPLE.binMinutes){
        const bin=(minute-SAMPLE.opens)/SAMPLE.binMinutes;
        const lambda=(store.base+peak(bin,si,dow))*dailyNoise*(bin>45?.70:1)*(si===2&&(dow===0||dow===6)?.72:1);
        const visitors=poisson(lambda,rng);
        visits.push({storeId:store.id,date,minute,visitors});
        for(let v=0;v<visitors;v++){
          if(rng()>([.67,.73,.60,.75][si]))continue;
          const age=draw(rng,store.ages);
          const pressure=finalDays?endPressure[si][age]:0;
          const distinct=Math.max(1,Math.min(7,1+poisson((2.35+(si===3?.6:0)+(dow===6?.45:0))*(1-pressure),rng)));
          const tierWeights=store.mix.map((w,idx)=>w*cohortMix[age][idx]*(idx===3?1-pressure*1.6:1));
          const lines=new Map();
          let lastCategory=-1;
          for(let n=0;n<distinct;n++){
            // Bakery + drinks at commuter peaks and dairy + bakery on residential mornings.
            const bias=standardWeights.map((w,i)=>w*
              ((si===0&&bin>=29&&bin<=40&&(i===1||i===5))?1.55:1)*
              ((si===1&&bin<14&&(i===1||i===2))?1.28:1)*
              ((lastCategory===1&&(i===2||i===5))?1.44:1));
            const c=draw(rng,bias),t=draw(rng,tierWeights),product=PRODUCTS[c*4+t];
            const qty=1+(rng()<(.19+(si===3?.12:0))?1:0)+(rng()<.035?1:0);
            const previous=lines.get(product.id);
            if(previous)previous.qty+=qty;
            else lines.set(product.id,{id:product.id,category:product.category,segment:product.segment,qty,
              priceHuf:product.priceHuf,costHuf:product.costHuf});
            lastCategory=c;
          }
          transactions.push({storeId:store.id,ageGroup:AGE_GROUPS[age],date,
            minute:minute+Math.floor(rng()*SAMPLE.binMinutes),items:[...lines.values()]});
        }
      }
    }
  }
  const sample={version:SAMPLE.id,seed,synthetic:true,transactions,visits,stores:STORES,ageGroups:AGE_GROUPS,products:PRODUCTS};
  if(seed===SAMPLE.seed) standardSample=sample;
  return sample;
}
