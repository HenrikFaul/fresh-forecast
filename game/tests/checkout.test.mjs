import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { scanIntervalSec } from '../brain.js';

// Run the actual 3D store customer brain without constructing a WebGL scene.
const source = readFileSync(new URL('../store3d.js', import.meta.url), 'utf8');
const basketSource=readFileSync(new URL('../live-basket.js', import.meta.url), 'utf8');
const logic = source.slice((source.includes('const PAYMENT_SECONDS=') ? source.indexOf('const PAYMENT_SECONDS=') : source.indexOf('function decide(a,dt)')), source.indexOf('function restockBrain('));
const dt = 1 / 60;

function fixture(options = {}) {
  const { staffed = true, mode = 'till', open = 1, sandbox = true } = options;
  const agent = {
    staff: false, state: 'queue', path: [], wait: 0, till: 0, slot: 0,
    checkoutPhase: 'waiting', items: 8, scanned: 0, scanT: 0, paymentT: 0,
    params: { patience: 100 }, queueWaited: 0, pickedItems: 8, basketEur: 40, spent: 40,
  };
  const cashier = { staff: true, role: 'cashier', mode, tillIdx: 0, x: 1.78, z: 11.2, params: { skill: 0.8, fatigue: 0.8 } };
  const agents = staffed ? [agent, cashier] : [agent];
  const e = { promoItems: 2, marginEur: 0, basketSum: 0, basketN: 0 };
  const sim = { sandbox, salesEur: 0, served: 0, picked: 8 };
  const scanFx = [];
  let checkoutEvents = 0;
  let openTills = open;
  const ctx = createContext({
    hooks: { params: () => ({ price: 100 }), openTills: () => openTills },
    econ: () => e, sim, agents, TILLS: [0], scanFx, performance, scanIntervalSec,
    satisfy() {}, rng: () => 0.5, goTo(a) { a.path = [1]; }, marginRate: () => 0.25,
    decideCount(type) { if (type === 'checkout') checkoutEvents++; },
  });
  runInContext('globalThis.window=globalThis;',ctx);runInContext(basketSource,ctx);runInContext(logic, ctx);
  const decide = runInContext('decide', ctx);
  return {
    agent, cashier, agents, sim, e, scanFx, unpaid(){return ctx.FFBasket.value(agent)}, get checkoutEvents() { return checkoutEvents; },
    setOpen(n) { openTills = n; },
    tick(n = 1) { for (let i = 0; i < n; i++) decide(agent, dt); },
    until(predicate) { for (let i = 0; i < 1000 && !predicate(); i++) decide(agent, dt); assert.ok(predicate()); },
  };
}

function assertUnpaid(f) {
  assert.equal(f.unpaid(),40,'all scans belong to the still-unpaid basket until settlement');
  assert.deepEqual([f.sim.salesEur, f.sim.served, f.e.marginEur, f.e.basketSum, f.e.basketN, f.checkoutEvents], [0, 0, 0, 0, 0, 0]);
}

test('8 items with slow cashier cannot book an incomplete scan or a pending payment', () => {
  const f = fixture();
  f.tick(305);
  assert.equal(f.agent.scanned, 7);
  assert.equal(f.agent.state, 'queue');
  assertUnpaid(f);
  f.until(() => f.agent.scanned === 8);
  assert.equal(f.scanFx[0].scanned, 8);
  assert.equal(f.agent.checkoutPhase, 'payment');
  f.tick(59);
  assertUnpaid(f);
  f.tick();
  assert.equal(f.agent.checkoutPhase, 'complete');
  assert.equal(f.agent.state, 'pack');
  assert.equal(f.unpaid(),0,'paid basket is removed from open value');
  f.tick(240); // continue through packing and departure
  assert.deepEqual([f.sim.salesEur, f.sim.served, f.e.marginEur, f.e.basketSum, f.e.basketN, f.checkoutEvents], [40, 1, 10, 40, 1, 1]);
});

test('missing cashier for 30 seconds never scans or books; recovery works once staffed', () => {
  const f = fixture({ staffed: false });
  f.tick(1800);
  assert.equal(f.agent.scanned, 0);
  assert.equal(f.agent.state, 'queue');
  assert.equal(f.scanFx[0], undefined);
  assertUnpaid(f);
  f.agents.push(f.cashier);
  f.until(() => f.sim.served === 1);
  assert.equal(f.agent.scanned, 8);
  assert.equal(f.checkoutEvents, 1);
});

test('off-position or closed till does not process; cashier leaving pauses payment', () => {
  const f = fixture({ open: 0 });
  f.tick(360);
  assert.equal(f.agent.scanned, 0);
  f.setOpen(1);
  f.cashier.x = 2.5;
  f.tick(360);
  assert.equal(f.agent.scanned, 0);
  assertUnpaid(f);
  f.cashier.x = 1.78;
  f.until(() => f.agent.scanned === 8);
  f.tick(30);
  f.cashier.mode = 'restock';
  f.tick(360);
  assertUnpaid(f);
  f.cashier.mode = 'till';
  f.until(() => f.sim.served === 1);
  assert.equal(f.checkoutEvents, 1);
});

test('non-sandbox journey checks out but does not book sandbox ledger', () => {
  const f = fixture({ sandbox: false });
  f.until(() => f.agent.state === 'pack');
  assert.deepEqual([f.agent.scanned, f.sim.salesEur, f.sim.served, f.e.marginEur, f.e.basketN, f.checkoutEvents], [8, 0, 0, 0, 0, 1]);
});

test('checkout visual totals follow exact line prices and clear on payment',()=>{
  const f=fixture();
  f.agent.checkoutPrices=[1,2.75,3.25,4,5,6,8,10];
  f.until(()=>f.agent.scanned===2);
  assert.equal(f.scanFx[0].price,2.75);
  assert.equal(f.scanFx[0].total,3.75);
  assertUnpaid(f);
  f.until(()=>f.agent.checkoutPhase==='payment');
  assert.equal(f.scanFx[0].total,40);
  assertUnpaid(f);
  f.until(()=>f.sim.served===1);
  assert.equal(f.scanFx[0],undefined);
  assert.equal(f.sim.salesEur,40);
  assert.equal(f.checkoutEvents,1);
});
