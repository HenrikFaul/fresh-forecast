/** Synthetic matched-store assortment rehearsal; not a recommendation engine. */
export const PILOT_VERSION='premium-pairs-1';
export const PILOT_SEED=8041;
export const PILOT_PROFILES=Object.freeze({
  mixed:{label:'Városi profil · mérsékelt érdeklődés',share:.23,capacity:34,traffic:128,shrink:.07,days:21},
  scarce:{label:'Lakóövezeti profil · szűk polckapacitás',share:.31,capacity:11,traffic:105,shrink:.13,days:21},
  short:{label:'Próbaüzlet · hét megfigyelt nap',share:.3,capacity:34,traffic:115,shrink:.07,days:7}
});
const limits=Object.freeze({days:14,exposure:1200,availability:.90,margin:12});
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
function rng(seed){let s=seed>>>0;return ()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function binomial(n,p,r){let yes=0; for(let i=0;i<n;i++)if(r()<p)yes++;return yes;}
export function premiumPilot(profileId, design='assortment', seed=PILOT_SEED){
  if(!Object.hasOwn(PILOT_PROFILES,profileId)||!['assortment','placebo'].includes(design))throw RangeError('Unknown pilot setting');
  if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw RangeError('Invalid pilot seed');
  const p=PILOT_PROFILES[profileId], r=rng(seed);
  const blocks=Array.from({length:p.days},(_,day)=>{
    const traffic=p.traffic+Math.floor(r()*25)-12;
    const cTraffic=traffic+Math.floor(r()*9)-4, tTraffic=traffic+Math.floor(r()*9)-4;
    const categoryRate=.32+(r()-.5)*.11;
    const cRegular=binomial(cTraffic,categoryRate,r), tPotential=binomial(tTraffic,categoryRate,r);
    // Always consume these draws so previewing placebo does not change exposure or control.
    const switchers=binomial(tPotential,p.share,r), newDemand=binomial(tTraffic-tPotential,.036,r);
    const requested=design==='placebo'?0:switchers+newDemand;
    const premiumSold=Math.min(requested,p.capacity);
    const displaced=Math.min(switchers,premiumSold);
    const tRegular=tPotential-displaced;
    const unused=design==='placebo'?0:Math.max(0,p.capacity-premiumSold);
    const discard=Math.round(unused*p.shrink);
    const cNet=260*cRegular, tNet=260*tRegular+525*premiumSold-410*discard-(design==='placebo'?0:850);
    return {day:day+1,cTraffic,tTraffic,cRegular,tRegular,premiumSold,requested,displaced,discard,cNet,tNet,
      delta:tNet/tTraffic-cNet/cTraffic};
  });
  const sum=k=>blocks.reduce((a,b)=>a+b[k],0);
  const cN=sum('cTraffic'),tN=sum('tTraffic'), wanted=sum('requested');
  const difference=mean(blocks.map(x=>x.delta));
  const half=2.45*Math.sqrt(blocks.reduce((x,b)=>x+(b.delta-difference)**2,0)/(blocks.length*(blocks.length-1)));
  const interval=[difference-half,difference+half];
  const availability=wanted?sum('premiumSold')/wanted:null;
  const enough=blocks.length>=limits.days&&Math.min(cN,tN)>=limits.exposure;
  const verdict=!enough?'HOLD_SAMPLE':design==='placebo'?'PLACEBO':availability<limits.availability?'HOLD_SHELF':
    interval[1]<limits.margin?'HOLD_MARGIN':interval[0]>=limits.margin?'REVIEW_EXPANSION':'CONTINUE_MEASURING';
  return {version:PILOT_VERSION,seed,design,profileId,limits,blocks,verdict,control:{exposures:cN,regular:sum('cRegular'),profit:sum('cNet')},
    treatment:{exposures:tN,regular:sum('tRegular'),profit:sum('tNet'),premium:sum('premiumSold'),displaced:sum('displaced'),discard:sum('discard')},
    interval,difference,availability};
}
