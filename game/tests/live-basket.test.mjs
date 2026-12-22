import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const cat=require('../catalog-data.js');globalThis.FF_CATALOG=cat.FF_CATALOG;
const B=require('../live-basket.js');
test('every department records same-scope picked value and representative artwork',()=>{
 const a={id:6,state:'shop'};
 for(const dept of ['produce','bakery','dairy','meat','frozen','drinks','promo'])B.record(a,dept,2);
 assert.equal(a.pickedItems,7);assert.equal(B.value(a),14);assert.deepEqual(a.checkoutPrices,Array(7).fill(2));
 assert.ok(a.cargoImages.every(id=>B.image(id)));
 assert.deepEqual(a.cargoImages,a.cargoItems.map((dept,i)=>B.itemId(dept,a.id,i)));
 a.state='queue';a.basketEur=a.spent;a.scanned=7;a.checkoutPhase='payment';assert.equal(B.value(a),14);
 a.checkoutPhase='complete';assert.equal(B.value(a),0);
 B.clear(a);assert.deepEqual(B.snapshot([a]),[]);
});
test('abandoned basket and staff are excluded; open and partially scanned baskets remain distinct',()=>{
 const a={id:1,state:'shop'},b={id:2,state:'shop'},staff={id:3,staff:true,state:'shop'};
 B.record(a,'produce',1.25);B.record(b,'meat',3.50);B.record(staff,'meat',10);
 b.state='queue';b.basketEur=3.50;b.scanned=1;b.checkoutPhase='payment';
 assert.equal(B.snapshot([a,b,staff]).reduce((s,c)=>s+c.value,0),4.75);
 a.state='exit';assert.equal(B.snapshot([a,b,staff]).reduce((s,c)=>s+c.value,0),3.50);
});
