/* Department-level live basket receipts; artwork is representative, not SKU pricing. */
(function(g){
 'use strict';
 const ids={produce:['banana','tomato','apple'],bakery:['croissant','bread','muffin'],dairy:['milk','yogurt','kefir'],meat:['chicken','ham','salami'],frozen:['icecream','pizza','fries'],drinks:['water','cola','orange-juice'],promo:['milk-chocolate','honey','wafer']};
 function itemId(dept,agentId,index){const set=ids[dept]||ids.produce;return set[((Math.abs(agentId||0)+index)%set.length)];}
 function image(id){return (g.FF_CATALOG||[]).find(p=>p.id===id)?.image||null;}
 function record(a,dept,price){a.cargoItems??=[];a.cargoImages??=[];a.checkoutPrices??=[];a.cargoImages.push(itemId(dept,a.id,a.cargoItems.length));a.cargoItems.push(dept);a.checkoutPrices.push(price);a.pickedItems=a.cargoItems.length;a.spent=(a.spent||0)+price;}
 function clear(a){a.cargoItems=[];a.cargoImages=[];a.checkoutPrices=[];a.pickedItems=0;a.spent=0;a.basketEur=0;a.pickVisual=null;a.pickPending=false;}
 function value(a){if(a.staff||a.dead||a.state==='exit'||a.state==='pack'||a.checkoutPhase==='complete'&&a.state==='queue')return 0;
  if(!(a.pickedItems>0))return 0;
  return a.state==='queue'?Math.max(0,Number(a.basketEur??a.spent)||0):Math.max(0,Number(a.spent)||0);}
 function snapshot(agents){return agents.filter(a=>value(a)>0).map(a=>({id:a.id,value:value(a),count:a.pickedItems,images:(a.cargoImages||[]).slice(),phase:a.state==='queue'?'queue':'shop'}));}
 g.FFBasket={itemId,image,record,clear,value,snapshot};
 if(typeof module!=='undefined'&&module.exports)module.exports=g.FFBasket;
})(typeof window==='undefined'?globalThis:window);
