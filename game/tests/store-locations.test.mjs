import test from 'node:test';
import assert from 'node:assert/strict';
import {STORE_LOCATIONS,storeLocation} from '../store-locations.mjs';
import {STORES as retail,makeRetailData} from '../retail-sample.mjs';
import {STORES as friday,compare,receipt} from '../decision-lab-engine.mjs';
import {CASES} from '../month-end.mjs';
test('All illustrative places share canonical labels and retain technical IDs',()=>{
 assert.equal(Object.keys(STORE_LOCATIONS).length,6);
 assert.equal(new Set(Object.values(STORE_LOCATIONS)).size,6);
 assert.deepEqual(retail.map(s=>s.id),['FF-07','FF-12','FF-19','FF-23']);
 for(const store of retail)assert.equal(store.name,storeLocation(store.id));
 for(const [id,store] of Object.entries(friday))assert.equal(store.label,storeLocation(id));
 assert.ok(CASES.mix.startsWith(storeLocation('FF-07')));
 assert.ok(CASES.signal.startsWith(storeLocation('FF-12')));
 assert.ok(CASES.missing.startsWith(storeLocation('FF-19')));
 assert.equal(receipt(compare('ff-07',42,'cashier'),'test').input.storeId,'ff-07');
 assert.throws(()=>storeLocation('__proto__'),RangeError);
});
