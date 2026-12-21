import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRetailData} from '../retail-sample.mjs';
import {analysisPeriod,productMix,assortmentRanking,monthEndSignal,promotionScenario} from '../retail-segments.mjs';

const item=(segment,priceHuf=500,costHuf=300,qty=1)=>({segment,priceHuf,costHuf,qty});
const receipt=(date,items,storeId='FF-A',ageGroup='18–29')=>({date,items,storeId,ageGroup});
const actual=makeRetailData();
test('a tagged basket is counted once per group, receipts may contribute to several groups',()=>{
 const rows=[receipt('2026-09-20',[item('bio'),item('bio'),item('premium')]),receipt('2026-09-21',[item('standard')])];
 const result=productMix(rows,['FF-A'],['18–29','60+']);
 assert.equal(result[0].baskets,2);
 assert.equal(result[0].segments.bio.count,1);
 assert.equal(result[0].segments.bio.value,0.5);
 assert.equal(result[0].segments.premium.value,0.5);
 assert.equal(result[0].segments.freeFrom.value,0);
 assert.equal(result[0].segments.bio.interval,null);
 assert.equal(result[1].segments.bio.value,null);
});
test('month-end grouping handles unequal months and does not treat the buffer day as either group',()=>{
 assert.equal(analysisPeriod('2026-10-31'),'end');
 assert.equal(analysisPeriod('2026-10-29'),'end');
 assert.equal(analysisPeriod('2026-10-28'),null);
 assert.equal(analysisPeriod('2026-10-27'),null);
 assert.equal(analysisPeriod('2026-10-26'),'reference');
 assert.equal(analysisPeriod('2026-09-27'),null);
 assert.equal(analysisPeriod('2026-09-26'),null);
 assert.equal(analysisPeriod('2026-09-25'),'reference');
 assert.equal(analysisPeriod('2028-02-29'),'end');
 assert.equal(analysisPeriod('2028-02-15'),'reference');
 assert.equal(analysisPeriod('2028-02-14'),'reference');
 assert.equal(analysisPeriod('2028-02-13'),null);
});
test('equal weighting removes a pure weekday-weekend mix shift; missing strata stay unknown',()=>{
 const rows=[];
 const weekendEnd=[];
 for(const [month,last] of [['09',30],['10',31],['11',30]])for(let day=1;day<=last;day++){
  const date='2026-'+month+'-'+String(day).padStart(2,'0'),period=analysisPeriod(date);
  if(!period)continue;
  const isWeekend=[0,6].includes(new Date(date+'T00:00:00Z').getUTCDay());
  if(period==='end'&&isWeekend)weekendEnd.push(date);
  const receipts=period==='reference'?(isWeekend?4:20):(isWeekend?20:12);
  for(let i=0;i<receipts;i++)rows.push(receipt(date,[item('standard',isWeekend?1600:800)]));
 }
 const r=monthEndSignal(rows,'FF-A','18–29');
 assert.ok(r.periods.reference.raw<r.periods.end.raw);
 assert.equal(r.adjusted.reference,(800+1200+1200)/3);
 assert.deepEqual(r.matches.map(m=>m.types),[1,2,2]);
 assert.equal(r.adjusted.end,r.adjusted.reference);
 assert.equal(r.adjusted.delta,0);
 assert.deepEqual(r.adjusted.interval,[0,0]);
 assert.equal(r.status,'inconclusive');
 assert.equal(monthEndSignal(rows.filter(r=>!weekendEnd.includes(r.date)),'FF-A','18–29').status,'insufficient');
});
test('zero discount, uplift and set-up cost leave contribution unchanged; discount can make breakeven impossible',()=>{
 const change=(discount,uplift,setup)=>promotionScenario(actual.transactions,{store:'FF-07',age:'all',tag:'premium',discount,uplift,setup});
 assert.ok(Math.abs(change(0,0,0).delta)<1e-8);
 assert.equal(change(0,0,0).breakEvenUplift,0);
 assert.ok(change(10,3,2000).delta<0);
 assert.equal(change(50,5,0).breakEvenUplift,null);
 assert.throws(()=>change(51,0,0),RangeError);
 assert.ok(change(10,3,0).baseMargin>change(10,3,0).promoMargin);
 assert.ok(change(10,25,2000).promoMargin>change(10,3,2000).promoMargin);
});
test('actual shared fixture produces different ranks and multiple month-end outcome classes',()=>{
 const ranking=assortmentRanking(actual.transactions,actual.stores.map(s=>s.id));
 assert.equal(ranking[0].store,'FF-19');
 assert.ok(ranking[0].share.interval[0]>ranking.at(-1).share.interval[1]);
 assert.ok(ranking.every(r=>r.premium>0&&r.premium<r.share.n&&r.adequate));
 assert.equal(ranking.reduce((total,row)=>total+row.share.n,0),actual.transactions.length);
 const outcome=actual.stores.flatMap(s=>actual.ageGroups.map(a=>monthEndSignal(actual.transactions,s.id,a).status));
 assert.ok(outcome.includes('lower'));
 assert.ok(outcome.includes('inconclusive'));
 assert.ok(outcome.includes('insufficient'));
});

test('a modeled break-even can be above the input range without being impossible',()=>{
 const fixture={store:'FF-07',age:'all',tag:'premium',discount:26,uplift:50,setup:2000};
 const r=promotionScenario(actual.transactions,fixture);
 assert.ok(r.adequate);
 assert.ok(Math.abs(r.breakEvenUplift-55.17740561587348)<1e-8);
 assert.ok(Math.abs(r.delta+16907.435637149203)<1e-8);
 assert.throws(()=>promotionScenario(actual.transactions,{...fixture,uplift:51}),RangeError);
 assert.equal(promotionScenario(actual.transactions,{...fixture,discount:50}).breakEvenUplift,null);
});
