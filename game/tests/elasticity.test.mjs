/* Price elasticity + catalogue price linking tests.
 * Literature parameters (elasticity.js), FF_PRICE persistence/linking,
 * brain dept elasticity sync, catalogue sort by effective price. */
import { createRequire } from 'node:module';
import {
  DEPT_ELASTICITY, FOOTFALL_ELASTICITY, demandFactor, deptElasticity,
  expectedDemandChangePct, footfallTarget, deptWeights, buyDecision, mulberry,
} from '../brain.js';

const require = createRequire(import.meta.url);

/* fake localStorage before loading elasticity.js (persistence test) */
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};
const FF = require('../elasticity.js');
require('../catalog-data.js');
const catalog = globalThis.FF_CATALOG;
const byId = id => catalog.find(p => p.id === id);

let fail = 0, total = 0;
function check(name, ok, detail = '') {
  total++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fail++;
}
const near = (a, b, tol = 0.15) => Math.abs(a - b) <= tol;

/* --- literature parameter shape --- */
{
  const C = FF.CATEGORY_ELASTICITY;
  check('staples inelastic |eps|<1 (bakery/dairy/dry/fresh)',
    ['bakery', 'dairy', 'dry', 'fresh'].every(k => Math.abs(C[k]) < 1),
    JSON.stringify({ bakery: C.bakery, dairy: C.dairy, dry: C.dry }));
  check('discretionary elastic (nonfood/parkside |eps|>1)',
    Math.abs(C.nonfood) > 1 && Math.abs(C.parkside) > 1.4);
  check('drinks/frozen/meat more elastic than bakery/dairy',
    Math.abs(C.drinks) > Math.abs(C.dairy) && Math.abs(C.frozen) > Math.abs(C.bakery) &&
    Math.abs(C.meat) > Math.abs(C.dairy));
  check('all 13 catalogue categories have an elasticity',
    globalThis.FF_CATEGORIES.every(c => isFinite(C[c.id])));
  check('categoryElasticity callable + map access agree',
    FF.categoryElasticity('dairy') === FF.categoryElasticity.dairy &&
    FF.categoryElasticity('produce') === C.fresh);
  check('brain DEPT_ELASTICITY in sync with elasticity.js',
    Object.keys(DEPT_ELASTICITY).every(k => DEPT_ELASTICITY[k] === FF.DEPT_ELASTICITY[k]));
  check('promo dept eps = Nijs median -1.75', DEPT_ELASTICITY.promo === -1.75);
  check('sources cited with URLs', FF.SOURCES.length >= 8 &&
    FF.SOURCES.every(s => /^https?:\/\//.test(s.url) && s.cite.length > 30));
}

/* --- demand math: constant elasticity + reference-price asymmetry --- */
{
  check('demandFactor dairy +10% ≈ -6.8% (eps -0.59 x1.25 loss aversion)',
    near((demandFactor(-0.59, 10) - 1) * 100, -6.8, 0.2),
    ((demandFactor(-0.59, 10) - 1) * 100).toFixed(2) + '%');
  check('demandFactor dairy -10% ≈ +5.4% (x0.85 gain factor)',
    near((demandFactor(-0.59, -10) - 1) * 100, 5.4, 0.2),
    ((demandFactor(-0.59, -10) - 1) * 100).toFixed(2) + '%');
  check('asymmetry: rise hurts more than equal cut helps',
    Math.abs(FF.categoryDemandChangePct('dairy', 10)) >
    Math.abs(FF.categoryDemandChangePct('dairy', -10)));
  check('zero price change -> zero demand change',
    FF.demandChangePct(byId('banana'), 0) === 0 &&
    FF.categoryDemandChangePct('meat', 0) === 0);
  check('category scope inelastic, product scope (switching) more elastic',
    Math.abs(FF.demandChangePct(byId('banana'), 10, { scope: 'product' })) >
    Math.abs(FF.demandChangePct(byId('banana'), 10, { scope: 'store' })),
    'sku ' + FF.demandChangePct(byId('banana'), 10).toFixed(1) +
    '% vs store ' + FF.demandChangePct(byId('banana'), 10, { scope: 'store' }).toFixed(1) + '%');
  check('SKU elasticity capped at Bijmolt mean -2.62, floored -0.25',
    catalog.every(p => { const e = FF.productElasticity(p); return e >= -2.62 && e <= -0.25; }));
  check('parkside SKU more elastic than dairy SKU',
    Math.abs(FF.productElasticity(catalog.find(p => p.category === 'parkside'))) >
    Math.abs(FF.productElasticity(catalog.find(p => p.category === 'dairy'))));
  const f = FF.demandForecast(byId('banana'), -10, { scope: 'store' });
  check('forecast: cut lifts demand, revenue = price x volume',
    f.demandChangePct > 0 && f.expectedDailyDemand > byId('banana').baseDemand &&
    near(f.revenueChangePct, (0.9 * (1 + f.demandChangePct / 100) - 1) * 100, 0.01));
  check('substitution: meat +10% lifts frozen/processed demand',
    FF.substitutionEffects({ category: 'meat' }, 10).frozen > 0 &&
    FF.substitutionEffects({ category: 'meat' }, 10).processed > 0);
}

/* --- promo decomposition / stockpiling (van Heerde + Nijs) --- */
{
  const pantry = catalog.find(p => p.category === 'dry' && p.shelfLifeDays >= 90) ||
                 catalog.find(p => p.category === 'dry');
  const fresh = byId('banana');
  const dPantry = FF.promoDecomposition(pantry, 30);
  const dFresh = FF.promoDecomposition(fresh, 30);
  const sum = dPantry.switchingShare + dPantry.stockpilingShare + dPantry.expansionShare;
  check('promo decomposition shares sum to 1', near(sum, 1, 0.001));
  check('switching share ≈ 33% (van Heerde unit decomposition)',
    near(dPantry.switchingShare, 0.33, 0.06), dPantry.switchingShare.toFixed(2));
  check('storable line stockpiles more than fresh',
    dPantry.stockpilingShare > dFresh.stockpilingShare,
    dPantry.stockpilingShare.toFixed(2) + ' vs ' + dFresh.stockpilingShare.toFixed(2));
  check('promo lift positive, post-promo dip negative (borrowed volume)',
    dPantry.liftPct > 20 && dPantry.postPromoDipPct < 0);
}

/* --- footfall: literature-scale, not the old -1.8 ad-hoc rule --- */
{
  check('footfall eps -0.55: -20% level -> +11% trips (not +36%)',
    near(FF.footfallChangePct(-20, false), 11.0, 0.6),
    FF.footfallChangePct(-20, false).toFixed(1) + '%');
  check('footfall +20% level -> about -12% trips (asymmetric)',
    near(FF.footfallChangePct(20, false), -11.8, 0.6),
    FF.footfallChangePct(20, false).toFixed(1) + '%');
  check('promo week footfall +12% at baseline prices',
    near(FF.footfallChangePct(0, true), 12, 0.01));
  check('brain footfallTarget uses FF_PRICE when loaded',
    footfallTarget(17, -20, false) > footfallTarget(17, 0, false) &&
    footfallTarget(17, 20, false) < footfallTarget(17, 0, false));
  check('FOOTFALL_ELASTICITY exported = -0.55', FOOTFALL_ELASTICITY === -0.55);
}

/* --- FF_PRICE linking: level, override, persistence, events --- */
{
  const banana = byId('banana'); // base 649 Ft
  FF.reset();
  check('baseline effective price = catalogue price',
    FF.effectivePrice(banana) === banana.price && FF.levelPct === 0);
  let events = 0;
  const off = FF.onChange(() => events++);
  FF.setLevelPct(-10);
  check('uniform -10% level applies to catalogue price (649 -> 584)',
    FF.effectivePrice(banana) === 584, String(FF.effectivePrice(banana)));
  check('level applies to every catalogue product',
    catalog.every(p => FF.effectivePrice(p) === Math.max(1, Math.round(p.price * 0.9))));
  FF.setOverride('banana', 499);
  check('per-product override wins over level', FF.effectivePrice(banana) === 499);
  check('override does not leak to other products',
    FF.effectivePrice(byId('tomato')) === Math.round(byId('tomato').price * 0.9));
  check('priceChangePct reflects override vs base',
    near(FF.priceChangePct(banana), (499 / 649 - 1) * 100, 0.01));
  check('demandChangePct() defaults to current effective price change',
    FF.demandChangePct(banana) > 0); // cheaper -> more demand
  check('onChange fired for level + override', events === 2, 'events=' + events);
  off();
  const saved = JSON.parse(store.get(FF.LS_KEY));
  check('state persisted to localStorage',
    saved.levelPct === -10 && saved.overrides.banana === 499);
  FF.setOverride('banana', null);
  check('clearing override returns to level price', FF.effectivePrice(banana) === 584);
  FF.setLevelPct(999);
  check('level clamped to +50%', FF.levelPct === 50);
  FF.reset();
  check('reset restores baseline everywhere',
    FF.levelPct === 0 && Object.keys(FF.overrides).length === 0 &&
    FF.effectivePrice(banana) === banana.price);
}

/* --- brain uses category elasticity --- */
{
  check('expectedDemandChangePct: drinks respond more than bakery at +20%',
    Math.abs(expectedDemandChangePct('drinks', 20)) >
    Math.abs(expectedDemandChangePct('bakery', 20)),
    expectedDemandChangePct('drinks', 20).toFixed(1) + '% vs ' +
    expectedDemandChangePct('bakery', 20).toFixed(1) + '%');
  check('deptElasticity override param wins',
    deptElasticity('dairy', { dairy: -2 }) === -2);
  const bargain = { list: ['dairy', 'drinks'], priceSensitivity: 1.5,
                    promoAffinity: 0.85, loyalty: 0.3 };
  const premium = { ...bargain, priceSensitivity: 0.35 };
  const stock = { produce: 80, bakery: 80, dairy: 80, meat: 80, frozen: 80, drinks: 80, promo: 80 };
  const wBargainUp = deptWeights(bargain, 20, false, stock);
  const wPremiumUp = deptWeights(premium, 20, false, stock);
  const wBase = deptWeights(bargain, 0, false, stock);
  check('price up -> dept weights fall, bargain shoppers fall more',
    wBargainUp.drinks < wBase.drinks && wBargainUp.drinks < wPremiumUp.drinks);
  const buyRate = (params, dept, price, promo = false) => {
    const r = mulberry(99); let n = 0;
    for (let i = 0; i < 4000; i++) if (buyDecision(r, params, dept, price, promo).buy) n++;
    return n / 4000;
  };
  check('buyDecision: +20% hurts drinks conversion more than bakery',
    (buyRate(bargain, 'drinks', 0) - buyRate(bargain, 'drinks', 20)) >
    (buyRate(bargain, 'bakery', 0) - buyRate(bargain, 'bakery', 20)));
  check('buyDecision: promo endcap converts far above baseline',
    buyRate(bargain, 'promo', 0, true) > buyRate(bargain, 'promo', 0, false) + 0.1);
  const dec = buyDecision(mulberry(1), bargain, 'frozen', -20, false);
  check('buyDecision exposes elasticity/demand/qty (stockpiling > 1 on cut)',
    dec.elasticity < 0 && dec.demandChangePct > 0 && dec.qtyMultiplier > 1 &&
    dec.referencePrice > 0);
}

/* --- catalogue UI: sort by effective price --- */
{
  const ui = require('../catalog-ui.js');
  FF.reset();
  FF.setOverride('banana', 100); // cheapest in the store now
  const sorted = ui.filterCatalog(catalog, { query: '', category: 'all', sort: 'price-asc' });
  check('catalogue price sort uses effective (override) price',
    sorted[0].id === 'banana');
  FF.reset();
  check('fmtHUF unchanged', ui.fmtHUF(12345) === '12 345 Ft');
}

/* --- catalogue UI render (minimal DOM stub: template + bindings) --- */
{
  const ui = require('../catalog-ui.js');
  FF.reset();
  const listeners = {};
  const mkEl = sel => ({
    sel, value: '', textContent: '', innerHTML: '', dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener(ev, fn) { (listeners[sel + ':' + ev] = listeners[sel + ':' + ev] || []).push(fn); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getAttribute() { return null; }, focus() {}, setSelectionRange() {},
    insertAdjacentHTML() {}, remove() {},
  });
  const els = {};
  const container = {
    _html: '',
    set innerHTML(v) { this._html = v; },
    get innerHTML() { return this._html; },
    querySelector(sel) { return els[sel] || (els[sel] = mkEl(sel)); },
    querySelectorAll() { return []; },
  };
  globalThis.document = {
    getElementById: () => ({}), createElement: () => mkEl('style'),
    head: { appendChild() {} }, activeElement: null,
  };
  const handle = ui.renderCatalog(container, { lang: 'hu', pageSize: 12 });
  const html = container.innerHTML;
  check('catalogue renders price-level slider + science panel + sources',
    html.includes('ffc-level-range') && html.includes('ffc-science') &&
    html.includes('ksh.hu') && html.includes('Andreyeva'));
  check('catalogue renders per-product price editors',
    (html.match(/data-edit-for=/g) || []).length === 12);
  check('catalogue card shows SKU/category elasticity pair',
    /ε -\d\.\d\d \/ -\d\.\d\d/.test(html));
  /* slider input -> FF_PRICE level (the Live Store link) */
  const range = els['#ffc-level-range'];
  range.value = -10;
  (listeners['#ffc-level-range:input'] || []).forEach(fn => fn());
  check('catalogue slider sets FF_PRICE levelPct', FF.levelPct === -10);
  check('visible banana price follows level in refreshPrices',
    FF.effectivePrice(byId('banana')) === 584);
  handle.destroy();
  FF.reset();
  delete globalThis.document;
}

console.log(`\nelasticity: ${total - fail}/${total} OK`);
if (fail) process.exit(1);
