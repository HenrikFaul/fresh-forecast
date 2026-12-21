/* ============================================================================
 * shelf3d-spec.js — Instanced 3D shelf products + detailed checkout builder
 * Fresh Forecast / LÉDA Live Store. NOT imported yet: drop-in module spec.
 *
 * WHY: store3d.js currently fakes shelf stock with packShelfTexture() planes
 * (photoreal packshots painted on a flat strip) + a few instanced top boxes.
 * From a 360° orbit camera the flatness shows: no parallax between facings,
 * no gaps when stock depletes, products cannot be taken/restocked per facing.
 * This module replaces the *product layer* with real instanced geometry —
 * boxes / cans / bottles / jars / bags / cartons / tubs / trays / loaves /
 * produce blobs — each labelled from a packshot texture atlas, while keeping
 * the existing painted plane as a backdrop (depth filler + low-quality LOD).
 *
 * GROUND TRUTH this is built against (read 2026-12-20):
 *  - store3d.js: gondolas x=[-12,-6,0,6], z=-3, body 2.3w x 13d x 2.15h,
 *    side planes 12.8 x 1.95 at x=±1.16, centre y=1.12, 5 rows;
 *    endcaps 2.2 x 1.95 at z=±6.57; dairy fridge cx=-14 w=14.5, meat cx=2.5
 *    w=12.5, z=-14.6, front plane z=+0.82, 2.25h centre y=1.30, 5 rows;
 *    bakery cx=16.5 z=-12.6 front 9.1 x 2.1 centre y=1.25; freezer chest
 *    (-19,1) 3.2 x 9.5 glass top y=1.34; produce tables (17.5, z=-3.4/0/3.4)
 *    4.6 x 3 top y≈1.0; non-food cage (10.6,-1.5) 1.9 x 7.6.
 *  - brain.js: TILLS_X=[-15,-10,-5,0], till obstacle 2.7 x 3.4 at z=11,
 *    self-checkouts x=[6,8.6,11.2] z=11.4 obstacle 1.5 x 1.6.
 *    Queue slots: x=tillX-0.55, z=8.45-slot*1.18 (north, belt lane).
 *    Cashier stands at (tillX+1.78, 11.2) — east of the fixture, facing west.
 *  - sim.stock[dept] is 0..100 (percent) for produce/bakery/dairy/meat/
 *    frozen/drinks/promo; scanFx[ti]={at,price,scanned,items}.
 *  - catalog-data.js: 501 SKUs, 13 categories, fields id/name/nameEn/
 *    category/price(HUF)/unit/form/color/stock/baseDemand/hero/parkside/
 *    image. Packshots: assets/sprites/v14/catalog/<id>.webp (489) and
 *    assets/sprites/v14/products/<id>.webp (12 heroes), 320x320 opaque.
 *    `form` is precise for 255 SKUs but generic for 246 (dairy/meat/frozen/
 *    processed/chilled) — inferShape() below resolves those from the id.
 *  - vendor/three.module.js is r160; NO GLTFLoader is vendored, so the GLB
 *    checkout path takes an injected loader and always falls back to the
 *    procedural builder (which is the default, not an error state).
 *
 * DRAW-CALL BUDGET (the whole point of the design):
 *  - Shelf products: 1 InstancedMesh per (shape x atlas page). 10 shapes,
 *    ≤2 pages, combos actually used ≈ 12–18 draw calls for ~4–7k instances.
 *  - Price tags: 1 InstancedMesh (own text atlas) for ~1.5k tags.
 *  - Checkout: static parts merged per material bucket (8) + animated parts
 *    (belt/scanner/beam/lamp/sign faces/3 screens/divider/bag) ≈ 19 drawn
 *    calls/till + up to 8 pooled belt items when running; self-checkout
 *    ≈ 15. Whole row (4 tills + 3 self) ≈ 120 drawn calls worst case,
 *    vs ~45 meshes/till unmerged with material-array boxes (6 groups each).
 *    Belt items are a fixed pool, never allocated per scan.
 *  - Shelf products castShadow=false (they sit inside fixtures; depth-row
 *    shading + existing AO pools fake it) — removes them from shadow pass.
 *
 * INTEGRATION (store3d.js, ~15 lines, none of it done yet):
 *  1. import { createShelf3D, buildCheckoutSet } from './shelf3d-spec.js';
 *     import catalog via window.FF_CATALOG (catalog-data.js is a classic
 *     script) or fetch; pass it in — this module never reads globals.
 *  2. Shrink fixture cores so products sit INSIDE the current silhouette
 *     (obstacles/navmesh unchanged, agents never clip a facing):
 *       gondola body 2.3w -> 1.44w, side planes x=±1.16 -> ±0.73,
 *       shelf boards depth 0.07 -> 0.44 (addShelfGeometry face.at=±0.73);
 *       fridge front plane z 0.82 -> 0.45; bakery front 0.87 -> 0.50;
 *       endcap planes z=±6.57 -> ±6.17, gondola body depth 13 -> 12.2.
 *     Products then fill back-plane -> old plane line (depth ≈0.42m).
 *  3. const shelf = createShelf3D(THREE, { catalog: window.FF_CATALOG,
 *       quality: qualityDropped ? 'low' : 'high' }); scene.add(shelf.group);
 *  4. Per frame (replacing the deptStockMesh.count block):
 *       shelf.setAllStock(sim.stock); shelf.update(dt, camera);
 *     Optionally add dry/processed/chilled/sweets/household/nonfood/parkside keys to
 *     sim.stock init so those gondolas deplete too (else they stay full),
 *     or pass opts.deptAlias={dry:'drinks',...} to piggyback a dept.
 *  5. Checkouts: const tills = buildCheckoutSet(THREE,{});
 *     tills.group.position... already placed at TILLS_X/self-checkout x;
 *     per frame: tills.update(dt,{scanFx,openTills:hooks.openTills()});
 *     Delete the old TILLS.forEach box builder + self-checkout boxes.
 *     Handles keep legacy names scanner{ti}/lamp{ti}/bag{ti} so the old
 *     FX loop would still work during a staged migration.
 *  6. Quality: on the existing fps<14 drop, call shelf.setQuality('low')
 *     (depth copies -> 1, tags off; 'backdrop' hides 3D entirely and the
 *     painted planes carry the look = today's visuals, zero added cost).
 *
 * API SUMMARY
 *  createShelf3D(THREE, opts) -> { group, ready, setStock, setAllStock,
 *    setPromo, setQuality, update(dt,camera), metrics, dispose, fixtures }
 *  buildCheckout(THREE, opts) / buildSelfCheckout(THREE, opts)
 *    -> { group, parts, setOpen, setScreen, setBagFill, scanPulse,
 *         setHelp, update(dt,state), metrics, dispose, source }
 *  buildCheckoutAsync(THREE, {glbUrl, loader, ...}) -> same handle,
 *    procedural immediately, swaps to GLB if/when it loads and validates.
 *  buildCheckoutSet(THREE, opts) -> { group, tills[], selfs[], update }
 *  Pure/testable: inferShape(product), planStore(catalog, opts),
 *    DEFAULT_FIXTURES, SHAPES, CATEGORY_POOL_QUOTA.
 * ========================================================================== */

/* ---------------- pure helpers (no THREE, no DOM: Node-testable) -------- */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function mulberry(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(str) { // FNV-1a -> [0,1), stable across runs
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) / 4294967296;
}

/* Shape catalogue: real-world metres [w,h,d], max depth copies on a 0.42m
 * shelf, approx triangles/instance (for the budget), label style.
 * Unit geometry origin = bottom-centre, front faces +Z (see builders). */
export const SHAPES = {
  // depths are real pack depths, not cards: a 0.04-0.07m box reads as a
  // flat plane from any oblique orbit angle, which is what looked lame.
  box:    { size: [0.20, 0.27, 0.095], depth: 3, tris: 12,  label: 'front' },
  can:    { size: [0.082, 0.13, 0.082], depth: 3, tris: 40, label: 'wrap', capMetal: true },
  bottle: { size: [0.088, 0.30, 0.088], depth: 3, tris: 96, label: 'band' },
  jar:    { size: [0.084, 0.135, 0.084], depth: 3, tris: 80,  label: 'band', capMetal: true },
  bag:    { size: [0.22, 0.29, 0.11], depth: 3, tris: 24,  label: 'front' },
  carton: { size: [0.105, 0.235, 0.105], depth: 3, tris: 12,  label: 'front' },
  tub:    { size: [0.145, 0.11, 0.145], depth: 2, tris: 40,  label: 'wrap', capMetal: true },
  tray:   { size: [0.28, 0.06, 0.20], depth: 2, tris: 12,  label: 'top', stack: 2 },
  loaf:   { size: [0.29, 0.155, 0.155], depth: 2, tris: 80,  label: 'solid' },
  blob:   { size: [0.15, 0.13, 0.15], depth: 2, tris: 80,  label: 'solid' },
};
/* Per-category size overrides where the generic shape size reads wrong.
 * Bottles stay inside the hard caps below even before jitter: the tallest
 * real shelf bottle here is a 1.5L drinks bottle (~0.32m, 0.088m across);
 * detergent bottles are wide-but-flat, never 0.11m round. */
const SIZE_TWEAK = {
  'drinks:bottle': [0.088, 0.32, 0.088], 'drinks:can': [0.068, 0.155, 0.068],
  'dairy:bottle': [0.088, 0.255, 0.088],
  'household:bottle': [0.095, 0.28, 0.065], 'household:bag': [0.32, 0.28, 0.16],
  'parkside:box': [0.32, 0.28, 0.16], 'nonfood:box': [0.28, 0.22, 0.14],
  'frozen:box': [0.24, 0.24, 0.07], 'frozen:bag': [0.22, 0.28, 0.09],
  'sweets:box': [0.19, 0.10, 0.055], 'bakery:box': [0.24, 0.12, 0.20],
  'meat:tray': [0.30, 0.07, 0.22], 'fresh:tray': [0.26, 0.08, 0.19],
};
/* Hard realistic caps, applied AFTER per-SKU jitter so no hash roll can
 * produce a giant: bottle h<=0.34 w/d<=0.10, jar h<=0.17 w/d<=0.095. */
const SIZE_CAPS = { bottle: [0.10, 0.34, 0.10], jar: [0.095, 0.17, 0.095] };
export function shapeSize(product, shape) {
  const base = SIZE_TWEAK[product.category + ':' + shape] || SHAPES[shape].size;
  const j = 0.92 + hashStr(product.id + ':size') * 0.16; // per-SKU variation
  const size = [base[0] * j,
    base[1] * (0.94 + hashStr(product.id + ':h') * 0.12), base[2]];
  const cap = SIZE_CAPS[shape];
  if (cap) for (let i = 0; i < 3; i++) size[i] = Math.min(size[i], cap[i]);
  return size;
}

/* form -> shape. Precise forms map directly; the 246 generic-form SKUs
 * (form === category-ish: dairy/meat/frozen/processed/chilled) are resolved
 * by id keywords, then by category default. Order matters: first hit wins. */
const FORM_SHAPE = { box: 'box', can: 'can', bottle: 'bottle', jar: 'jar',
  bag: 'bag', carton: 'carton', tub: 'tub', tray: 'tray', loaf: 'loaf',
  produce: 'blob', clothing: 'bag', battery: 'box',
  'tool-drill': 'box', 'tool-small': 'box', 'tool-grinder': 'box',
  'tool-saw': 'box', 'tool-long': 'box', 'tool-machine': 'box', 'tool-case': 'box' };
const ID_RULES = [
  [/canned|can-|-can\b|tuna|sardine|mackerel|salmon-can|corned|spam|beans-can|peas-can|tomato-can|soup-can/, 'can'],
  [/jar|honey|jam|marmalade|pickl|gherkin|olive|spread|nutella|peanut|mustard|ketchup|mayo|sauce-jar|passata/, 'jar'],
  [/pizza|lasagne|lasagna|strudel|pie|wafer-box|cereal|cornflakes|muesli-box|fish-finger|nugget|burger-box/, 'box'],
  [/ice-?cream|sorbet|gelato|yogurt|skyr|pudding|tejfol|tejföl|sour-cream|cottage|turo|túró|ricotta|mascarpone|cream-cheese|dip|hummus|guacamole/, 'tub'],
  [/milk|kefir|drink|juice|cola|soda|lemonade|iced-tea|energy|beer|wine|tonic|szorp|szirup|water|oil|vinegar|detergent|shampoo|shower|soap-liquid|cleaner|softener|bleach/, 'bottle'],
  [/steak|chop|fillet|breast|thigh|drumstick|wing|minced|ground|whole-chicken|salmon|trout|shrimp|prawn|sausage-tray|meatball|schnitzel|goulash-meat/, 'tray'],
  [/fries|peas|mixed-veg|vegetable|berries|fruit-frozen|dumpling|gyoza|spring-roll|ravioli|tortellini|gnocchi|pasta|spaghetti|penne|rice|flour|sugar|oats|coffee-beans|nuts|peanut-bag|chips|popcorn|gummy|biscuit|cookie/, 'bag'],
  [/cheese|gouda|cheddar|mozzarella|feta|brie|trappista|emmental|parmesan|ham|salami|kolbasz|kolbász|bacon|prosciutto|virsli|sausage|cold-cut|slice/, 'bag'], // flat vacuum packs read as bags
  [/egg|eggs/, 'box'],
  [/butter|margarine/, 'box'],
  [/bread|baguette|roll|kifli|pretzel|brioche|croissant|donut|muffin|csiga|bun/, 'loaf'],
];
const CATEGORY_DEFAULT_SHAPE = { fresh: 'blob', bakery: 'loaf', dairy: 'tub',
  meat: 'tray', frozen: 'bag', processed: 'can', chilled: 'tray',
  drinks: 'bottle', dry: 'bag', sweets: 'bag', household: 'bottle',
  nonfood: 'box', parkside: 'box' };
export function inferShape(product) {
  if (FORM_SHAPE[product.form]) return FORM_SHAPE[product.form];
  const id = String(product.id || '').toLowerCase();
  for (const [re, shape] of ID_RULES) if (re.test(id)) return shape;
  return CATEGORY_DEFAULT_SHAPE[product.category] || 'box';
}

/* Distinct SKUs that get atlas cells + planogram slots. 501 SKUs do not all
 * need shelf presence; heroes + highest baseDemand per category do. Sum=356
 * -> 2 atlas pages of 256 cells (128px cells in 2048px). Raise quotas only
 * with a third page; every page costs one draw call per shape on it. */
export const CATEGORY_POOL_QUOTA = { fresh: 26, bakery: 20, dairy: 42,
  meat: 42, frozen: 42, processed: 34, chilled: 34, drinks: 20, dry: 24,
  sweets: 18, household: 20, nonfood: 19, parkside: 26 };
export function selectPool(catalog, quotas = CATEGORY_POOL_QUOTA) {
  const byCat = new Map();
  for (const p of catalog) {
    if (!byCat.has(p.category)) byCat.set(p.category, []);
    byCat.get(p.category).push(p);
  }
  const pool = new Map(); // category -> [product] best-first
  for (const [cat, list] of byCat) {
    const sorted = [...list].sort((a, b) =>
      (b.hero - a.hero) || (b.baseDemand - a.baseDemand));
    pool.set(cat, sorted.slice(0, quotas[cat] ?? 24));
  }
  return pool;
}

/* Fixture planogram. Local frame: u along length, facing = +Z local,
 * yaw rotates local->world (rotationY). origin = fixture centre on floor.
 * back = distance origin->backdrop plane along facing; depth = usable
 * shelf depth, so product fronts land at back+depth = old painted plane.
 * sections split the length between categories (frac of length).
 * dept = sim.stock key that depletes this fixture. */
const GONDOLA_X = [-12, -6, 0, 6];
function gondolaSide(gi, side, dept, cats) { // side +1 east face, -1 west
  return { id: `gondola${gi}${side > 0 ? 'E' : 'W'}`, kind: 'shelf', dept,
    origin: { x: GONDOLA_X[gi], z: -3 }, yaw: side * Math.PI / 2,
    length: 12.8, rows: 5, baseY: 0.16, rowH: 0.39, back: 0.74, depth: 0.42,
    sections: cats.map(c => ({ cats: [c], frac: 1 / cats.length })) };
}
function gondolaEnd(gi, end, dept, cats) { // end +1 south, -1 north
  return { id: `gondola${gi}${end > 0 ? 'S' : 'N'}`, kind: 'shelf', dept,
    origin: { x: GONDOLA_X[gi], z: -3 + end * 6.17 }, yaw: end > 0 ? 0 : Math.PI,
    length: 2.2, rows: 5, baseY: 0.16, rowH: 0.39, back: 0.02, depth: 0.40,
    sections: [{ cats, frac: 1 }] };
}
export const DEFAULT_FIXTURES = [
  // dept always names the category actually on the fixture (a processed
  // side depleting as 'dry' was a mixed assignment); createShelf3D aliases
  // processed->dry / chilled->dairy for sim.stock maps lacking those keys.
  gondolaSide(0, 1, 'dry', ['dry']), gondolaSide(0, -1, 'processed', ['processed']),
  gondolaSide(1, 1, 'sweets', ['sweets']), gondolaSide(1, -1, 'household', ['household']),
  gondolaSide(2, 1, 'household', ['household']), gondolaSide(2, -1, 'nonfood', ['nonfood']),
  gondolaSide(3, 1, 'drinks', ['drinks']), gondolaSide(3, -1, 'drinks', ['drinks']),
  ...GONDOLA_X.map((_, gi) => gondolaEnd(gi, 1, 'parkside', ['parkside'])),
  ...GONDOLA_X.map((_, gi) => gondolaEnd(gi, -1, 'bakery', ['bakery'])),
  { id: 'fridge-dairy', kind: 'shelf', dept: 'dairy',
    origin: { x: -14, z: -14.6 }, yaw: 0, length: 14.1, rows: 5,
    baseY: 0.19, rowH: 0.45, back: 0.45, depth: 0.37,
    sections: [{ cats: ['dairy'], frac: 0.66 },
               { cats: ['chilled'], frac: 0.34, dept: 'chilled' }] },
  { id: 'fridge-meat', kind: 'shelf', dept: 'meat',
    origin: { x: 2.5, z: -14.6 }, yaw: 0, length: 12.1, rows: 5,
    baseY: 0.19, rowH: 0.45, back: 0.45, depth: 0.37,
    sections: [{ cats: ['meat'], frac: 0.72 },
               { cats: ['chilled'], frac: 0.28, dept: 'chilled' }] },
  { id: 'bakery-wall', kind: 'shelf', dept: 'bakery',
    origin: { x: 16.5, z: -12.6 }, yaw: 0, length: 9.1, rows: 5,
    baseY: 0.20, rowH: 0.42, back: 0.50, depth: 0.37,
    sections: [{ cats: ['bakery'], frac: 1 }] },
  // cage was the one truly mixed fixture (parkside+nonfood shuffled in a
  // single picker); split into contiguous category sections like fridges.
  { id: 'nonfood-cage', kind: 'shelf', dept: 'parkside',
    origin: { x: 10.6, z: -1.5 }, yaw: Math.PI / 2, length: 7.6, rows: 3,
    baseY: 0.14, rowH: 0.42, back: 0.55, depth: 0.40,
    sections: [{ cats: ['parkside'], frac: 0.62 },
               { cats: ['nonfood'], frac: 0.38, dept: 'nonfood' }] },
  { id: 'nonfood-cage-w', kind: 'shelf', dept: 'parkside',
    origin: { x: 10.6, z: -1.5 }, yaw: -Math.PI / 2, length: 7.6, rows: 3,
    baseY: 0.14, rowH: 0.42, back: 0.55, depth: 0.40,
    sections: [{ cats: ['parkside'], frac: 0.62 },
               { cats: ['nonfood'], frac: 0.38, dept: 'nonfood' }] },
  { id: 'freezer-chest', kind: 'chest', dept: 'frozen',
    origin: { x: -19, z: 1 }, yaw: 0, length: 9.2, lanes: 3, width: 2.9,
    baseY: 0.72, cats: ['frozen'] },
  ...[-3.4, 0, 3.4].map((tz, i) => ({ id: 'produce-table' + i, kind: 'table',
    dept: 'produce', origin: { x: 17.5, z: tz }, yaw: 0,
    length: 4.4, width: 2.8, baseY: 1.02, cats: ['fresh'] })),
  { id: 'promo-pallet', kind: 'pallet', dept: 'promo',
    origin: { x: 11, z: 7.2 }, yaw: 0, length: 3.2, width: 2.0,
    baseY: 0.18, cats: ['sweets', 'drinks', 'dry'] },
];

/* ---------------- planogram planner (pure) -------------------------------
 * planStore(catalog, opts) -> { placements, tags, skus, stats }
 * placement: { sku, shape, dept, fixture, row, depthIdx, score,
 *              x,y,z, yaw, sx,sy,sz, shade }
 * tag:       { sku, dept, fixture, x,y,z, yaw, promo }
 * score in [0,1): depletion rank. Visible iff score < stockFrac(dept).
 *   score = 0.62*columnRank + 0.38*(depthIdx/depthCount)
 * Front copies (depthIdx 0) and unlucky columns empty first, so a shelf at
 * 50% looks patchy-real (some facings full, some gone, backs remaining),
 * not uniformly thinned. Tags never deplete: empty facing + price tag is
 * exactly what a stockout looks like in a real store.
 * Budget: opts.maxInstances (default 7000). If the plan exceeds it, the
 * facing gap grows first, then depth caps shrink — never silently over. */
export function planStore(catalog, opts = {}) {
  const fixtures = opts.fixtures || DEFAULT_FIXTURES;
  const pool = selectPool(catalog, opts.quotas);
  const seed = opts.seed ?? 20261220;
  let depthCap = opts.depthCap ?? 4;
  let gap = opts.gap ?? 0.014;
  const maxInstances = opts.maxInstances ?? 7000;
  let plan = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    plan = planOnce(fixtures, pool, { seed, depthCap, gap,
      promoDepts: opts.promoDepts || new Set() });
    if (plan.placements.length <= maxInstances) break;
    // widen spacing before sacrificing depth copies: single-depth shelves
    // are exactly the flat-card look, a slightly airier shelf is not
    if (attempt < 3) gap *= 1.28;
    else if (depthCap > 1) depthCap--; else gap *= 1.6;
  }
  plan.stats.depthCapUsed = depthCap;
  plan.stats.gapUsed = gap;
  return plan;
}

function planOnce(fixtures, pool, { seed, depthCap, gap, promoDepts }) {
  const placements = [], tags = [], skuSet = new Map();
  const rng = mulberry(seed);
  const byDept = {}, byShape = {};
  const add = (p) => { placements.push(p);
    byDept[p.dept] = (byDept[p.dept] || 0) + 1;
    byShape[p.shape] = (byShape[p.shape] || 0) + 1;
    if (!skuSet.has(p.sku.id)) skuSet.set(p.sku.id, p.sku); };
  // local (u along length, y up, out along facing) -> world
  const toWorld = (f, u, y, out) => {
    const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    return { x: f.origin.x + u * c + out * s, y,
             z: f.origin.z - u * s + out * c, yaw: f.yaw };
  };
  // weighted SKU picker per section: hero/baseDemand weight, no immediate
  // repeat, deterministic shuffle so rows/fixtures don't mirror each other
  function picker(cats, salt) {
    const items = [];
    for (const cat of cats) for (const p of pool.get(cat) || []) {
      const shape = inferShape(p);
      items.push({ p, shape, size: shapeSize(p, shape),
        w: (p.hero ? 3 : 1) * (0.4 + Math.min(2, p.baseDemand / 60)) });
    }
    const r = mulberry(seed ^ (hashStr(salt) * 1e9 | 0));
    let last = null;
    return (maxH) => { // returns product; shape/size cached on picker items
      let total = 0;
      for (const it of items) {
        it.ok = it.size[1] <= maxH && it.p !== last;
        if (it.ok) total += it.w;
      }
      if (!total) { // relax height (top row / tall bottles)
        for (const it of items) { it.ok = it.p !== last; if (it.ok) total += it.w; }
      }
      let t = r() * total;
      for (const it of items) if (it.ok && (t -= it.w) <= 0) { last = it.p; return it.p; }
      last = items[0]?.p; return last;
    };
  }

  for (const f of fixtures) {
    if (f.kind === 'shelf') {
      let uCursor = -f.length / 2;
      for (const sec of f.sections) {
        const secDept = sec.dept || f.dept; // section category depletes itself
        const secLen = f.length * sec.frac, secEnd = uCursor + secLen;
        for (let row = 0; row < f.rows; row++) {
          const baseY = f.baseY + row * f.rowH;
          const pick = picker(sec.cats, f.id + row + sec.cats.join());
          let u = uCursor + 0.05;
          while (u < secEnd - 0.08) {
            // uprights every 1.6m (matches addShelfGeometry): never cross
            const segEnd = Math.min(secEnd,
              (Math.floor((u + f.length / 2) / 1.6) + 1) * 1.6 - f.length / 2 - 0.04);
            const sku = pick(f.rowH - 0.03);
            if (!sku) break;
            const shape = inferShape(sku);
            const [w, h, d] = shapeSize(sku, shape);
            // small round items sit in shelf trays: min facing pitch stops
            // a drinks row becoming 130 individual bottle columns
            const pitch = Math.max(w, (shape === 'bottle' || shape === 'can' ||
              shape === 'jar') ? 0.125 : 0);
            // brand blocks ~0.72m wide (heroes ~0.9m) whatever the shape:
            // 2-facing blocks of every colour read as rainbow confetti,
            // wider same-SKU runs read as a planogram. Column count (and
            // instance budget) is unchanged — same pitch+gap fills length.
            const facings = clamp(Math.round(
              (sku.hero ? 0.90 : 0.72) / (pitch + gap)), 2, 6);
            const blockStart = u;
            const depthCount = clamp(Math.floor((f.depth - 0.015) / d),
              1, Math.min(SHAPES[shape].depth, depthCap));
            const stack = SHAPES[shape].stack
              ? clamp(Math.floor((f.rowH - 0.03) / h), 1, SHAPES[shape].stack) : 1;
            for (let fc = 0; fc < facings; fc++) {
              if (u + pitch > segEnd) { u = segEnd + 0.09; break; }
              const colRank = hashStr(`${f.id}|${row}|${u.toFixed(2)}|${sku.id}`);
              for (let di = 0; di < depthCount; di++)
                for (let st = 0; st < stack; st++) {
                  // front copy flush with old painted plane, copies go back
                  const out = f.back + f.depth - d / 2 - 0.008 - di * (d + 0.006);
                  const pos = toWorld(f, u + pitch / 2 + (rng() - 0.5) * 0.006,
                    baseY + st * (h + 0.004), out);
                  add({ sku, shape, dept: secDept, fixture: f.id, row,
                    depthIdx: di, score: 0.62 * colRank + 0.38 * (di / depthCount)
                      + st * 0.04,
                    ...pos, yaw: f.yaw + (rng() - 0.5) * 0.035,
                    sx: w, sy: h, sz: d, shade: [1, 0.84, 0.70, 0.58][di] ?? 0.55 });
                }
              u += pitch + gap;
            }
            // one price tag per SKU block (real planogram), on shelf edge
            if (u > blockStart) {
              const tp = toWorld(f, (blockStart + u - gap) / 2, baseY - 0.030,
                f.back + f.depth + 0.004);
              tags.push({ sku, dept: secDept, fixture: f.id, ...tp,
                promo: promoDepts.has(secDept) });
            }
          }
        }
        uCursor = secEnd;
      }
    } else if (f.kind === 'chest') {
      // freezer chest: upright packs in 3 lanes under the glass top.
      // Length runs along world Z (chest is 3.2 wide x 9.5 deep).
      const pick = picker(f.cats, f.id);
      for (let lane = 0; lane < f.lanes; lane++) {
        let v = -f.length / 2 + 0.1;
        while (v < f.length / 2 - 0.15) {
          const sku = pick(0.55), shape = inferShape(sku);
          const [w, h, d] = shapeSize(sku, shape);
          const colRank = hashStr(`${f.id}|${lane}|${v.toFixed(2)}`);
          const layers = 2;
          for (let ly = 0; ly < layers; ly++)
            add({ sku, shape, dept: f.dept, fixture: f.id, row: lane,
              depthIdx: ly, score: 0.62 * colRank + 0.38 * (ly / layers),
              x: f.origin.x + (lane - (f.lanes - 1) / 2) * (f.width / f.lanes),
              y: f.baseY + ly * (Math.min(h, 0.24) + 0.01),
              z: f.origin.z + v + w / 2,
              yaw: Math.PI / 2 + (rng() - 0.5) * 0.1,
              sx: w, sy: Math.min(h, 0.26), sz: d, shade: 1 - ly * 0.12 });
          v += w + gap * 1.6;
        }
      }
    } else if (f.kind === 'table') {
      // produce table: loose piles (blobs/bags/trays) in a jittered grid,
      // 2 layers; top layer depletes first (score by layer).
      const pick = picker(f.cats, f.id);
      const cols = Math.floor(f.length / 0.37), rowsN = Math.floor(f.width / 0.37);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rowsN; j++) {
        const sku = pick(0.4), shape = inferShape(sku);
        const [w, h, d] = shapeSize(sku, shape);
        const colRank = hashStr(`${f.id}|${i}|${j}`);
        for (let ly = 0; ly < 2; ly++) {
          if (ly === 0 && (i + j) % 2) continue; // sparse base layer
          add({ sku, shape, dept: f.dept, fixture: f.id, row: j,
            depthIdx: ly, score: 0.55 * colRank + 0.45 * (1 - ly) * 0.8,
            x: f.origin.x - f.length / 2 + 0.2 + i * 0.37 + (rng() - 0.5) * 0.05,
            y: f.baseY + ly * h * 0.72,
            z: f.origin.z - f.width / 2 + 0.2 + j * 0.37 + (rng() - 0.5) * 0.05,
            yaw: rng() * Math.PI * 2, sx: w * 1.25, sy: h, sz: d * 1.25,
            shade: ly ? 1 : 0.88 }); }
      }
    } else if (f.kind === 'pallet') {
      // promo pallet: stacked cases, top layer depletes first. Categories
      // get contiguous column zones and each column stacks ONE sku (real
      // pallet cases), not a per-cell rainbow shuffle.
      const nx = 5, nz = 3;
      const pickers = f.cats.map(c => picker([c], f.id + c));
      const colSku = [];
      for (let i = 0; i < nx; i++) { colSku.push([]);
        const pick = pickers[Math.min(f.cats.length - 1,
          Math.floor(i / nx * f.cats.length))];
        for (let j = 0; j < nz; j++) colSku[i].push(pick(0.6)); }
      for (let layer = 0; layer < 3; layer++)
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const sku = colSku[i][j];
          add({ sku, shape: 'box', dept: f.dept, fixture: f.id, row: layer,
            depthIdx: 2 - layer,
            score: 0.3 * hashStr(`${f.id}|${i}|${j}`) + 0.7 * (2 - layer) / 3,
            x: f.origin.x - f.length / 2 + 0.35 + i * (f.length - 0.6) / (nx - 1),
            y: f.baseY + layer * 0.46,
            z: f.origin.z - f.width / 2 + 0.35 + j * (f.width - 0.6) / (nz - 1),
            yaw: (rng() - 0.5) * 0.16, sx: 0.56, sy: 0.44, sz: 0.56,
            shade: 0.9 + layer * 0.05 });
        }
    }
  }
  const tris = placements.reduce((s, p) => s + SHAPES[p.shape].tris, 0);
  return { placements, tags, skus: [...skuSet.values()],
    stats: { instances: placements.length, tags: tags.length,
      skus: skuSet.size, tris, byDept, byShape } };
}

/* ---------------- packshot atlas -----------------------------------------
 * One 2048px canvas per page, 128px cells (16x16=256 SKUs/page), 5px gutter
 * with edge-bleed so mipmaps don't pull neighbouring labels in. Cell layout
 * (v measured from bottom, canvas y inverted when drawing):
 *   v 0.92..1.00  solid product-colour strip  -> box tops, bottle caps,
 *                                                jar lids sample here
 *   v 0.06..0.92  packshot (centre-cropped like packShelfTexture: 66%w x
 *                  84%h of the 320px square) over product-colour ground
 *   v 0.00..0.06  darkened colour strip      -> bases / shadow line
 * Fallback label (colour ground + white band + name) is drawn synchronously
 * so the shelf is never blank; the photo redraws its cell when it arrives
 * (same pattern as packShelfTexture). Images load lazily in registration
 * order; `ready` resolves when all settle (failures keep the fallback). */
const ATLAS = { size: 2048, cell: 128, gutter: 5 };
function shadeHex(hex, f) {
  const n = parseInt(String(hex || '#cccccc').replace('#', ''), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0,
        g = clamp(((n >> 8) & 255) * f, 0, 255) | 0,
        b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}
class PackshotAtlas {
  constructor(THREE, opts = {}) {
    this.THREE = THREE;
    this.size = opts.atlasSize || ATLAS.size;
    this.cell = opts.cell || ATLAS.cell;
    this.perRow = Math.floor(this.size / this.cell);
    this.pages = [];           // {canvas, ctx, tex, count}
    this.cells = new Map();    // skuId -> {page, uv:[u0,v0,u1,v1]}
    this.pending = [];
    this.assetVersion = opts.assetVersion ?? '?v=20261220r';
    this.basePath = opts.basePath ?? ''; // prepend if game not at page root
  }
  _page(i) {
    if (!this.pages[i]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = this.size;
      const tex = new this.THREE.CanvasTexture(canvas);
      tex.colorSpace = this.THREE.SRGBColorSpace;
      tex.anisotropy = 8; tex.generateMipmaps = true;
      tex.minFilter = this.THREE.LinearMipmapLinearFilter;
      this.pages[i] = { canvas, ctx: canvas.getContext('2d'), tex, count: 0 };
    }
    return this.pages[i];
  }
  /* Register a SKU, returns {page, uv}. Safe to call repeatedly. */
  register(product) {
    if (this.cells.has(product.id)) return this.cells.get(product.id);
    const perPage = this.perRow * this.perRow;
    const idx = this.cells.size;
    const page = this._page(Math.floor(idx / perPage));
    const slot = idx % perPage;
    const cx = (slot % this.perRow) * this.cell;
    const cy = Math.floor(slot / this.perRow) * this.cell;
    const g = ATLAS.gutter, c = this.cell;
    // uv rect of the inner (gutter-free) cell; v flipped for canvas space
    const uv = [(cx + g) / this.size, 1 - (cy + c - g) / this.size,
                (cx + c - g) / this.size, 1 - (cy + g) / this.size];
    const entry = { page: Math.floor(idx / perPage), uv, product };
    this.cells.set(product.id, entry);
    this._drawFallback(page.ctx, cx, cy, product);
    page.tex.needsUpdate = true;
    if (product.image && typeof Image !== 'undefined') {
      const src = this.basePath + product.image + this.assetVersion;
      this.pending.push(new Promise(res => {
        const im = new Image();
        im.onload = () => { this._drawPhoto(page.ctx, cx, cy, product, im);
          page.tex.needsUpdate = true; res(true); };
        im.onerror = () => res(false); // fallback label stays
        im.src = src;
      }));
    }
    return entry;
  }
  _cellGround(ctx, cx, cy, product) {
    const c = this.cell, col = product.color || '#d8d8d8';
    ctx.fillStyle = shadeHex(col, 1.0); ctx.fillRect(cx, cy, c, c); // bleed
    ctx.fillStyle = shadeHex(col, 0.55);
    ctx.fillRect(cx, cy + c * 0.94, c, c * 0.06);                    // base strip
    // top colour strip is drawn last (over photo) in both paths
  }
  _topStrip(ctx, cx, cy, product) {
    const c = this.cell;
    ctx.fillStyle = shadeHex(product.color || '#d8d8d8', 0.92);
    ctx.fillRect(cx, cy, c, c * 0.08);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(cx, cy + c * 0.08, c, 2);
  }
  _drawFallback(ctx, cx, cy, product) {
    const c = this.cell;
    this._cellGround(ctx, cx, cy, product);
    // translucent band over the colour ground: a pastel tint of the product
    // colour, not a white card (white labels are the lame look being fixed)
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.fillRect(cx + c * 0.10, cy + c * 0.30, c * 0.80, c * 0.42);
    ctx.fillStyle = '#14202e'; ctx.textAlign = 'center';
    ctx.font = `800 ${c * 0.13}px system-ui,sans-serif`;
    const words = String(product.name || product.id).split(' ');
    ctx.fillText(words.slice(0, 2).join(' '), cx + c / 2, cy + c * 0.50, c * 0.76);
    ctx.font = `700 ${c * 0.11}px system-ui,sans-serif`;
    ctx.fillStyle = '#b4232a';
    ctx.fillText(product.price ? product.price + ' Ft' : '', cx + c / 2, cy + c * 0.66);
    this._topStrip(ctx, cx, cy, product);
  }
  _drawPhoto(ctx, cx, cy, product, im) {
    const c = this.cell;
    this._cellGround(ctx, cx, cy, product);
    // Wide centre-crop into the v 0.06..0.92 band. The old 0.66w x 0.84h
    // crop stretched into a square cell fattened everything ~1.5x
    // horizontally (the giant bottles); 0.90w x 0.86h keeps distortion
    // ~1.1x and leaves coloured-label margin around the product.
    const sw = im.width * 0.90, sh = im.height * 0.86;
    const sx = (im.width - sw) / 2, sy = im.height * 0.07;
    ctx.save();
    try { ctx.filter = 'saturate(1.12) contrast(1.05)'; } catch (e) {}
    ctx.drawImage(im, sx, sy, sw, sh, cx, cy + c * 0.08, c, c * 0.86);
    try { ctx.filter = 'none'; } catch (e) {}
    // Colour the packshot's white studio background into a label: product
    // colour multiplied over the photo band at moderate alpha, then a
    // soft-light pass to deepen mids. White bg -> clear product colour,
    // the product itself (already coloured/dark) barely shifts. Calibrated
    // together with the per-instance tint in createShelf3D — combined,
    // white lands at a mid pastel of the colour, not white, not garish.
    const col = product.color || '#cfd8dc';
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = col;
    ctx.fillRect(cx, cy + c * 0.08, c, c * 0.86);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.22;
    ctx.fillRect(cx, cy + c * 0.08, c, c * 0.86);
    ctx.restore(); // resets composite op + alpha
    this._topStrip(ctx, cx, cy, product);
  }
  texture(page) { return this._page(page).tex; }
  get pageCount() { return this.pages.length; }
  ready() { return Promise.allSettled(this.pending); }
  dispose() { this.pages.forEach(p => p.tex.dispose()); }
}

/* Price-tag atlas: 128x64 cells in 2048x1024 (16x32=512 tags/page).
 * Yellow shelf-edge tag, red promo variant. Text is real: name, price Ft,
 * unit price line. Drawn once at build; setPromo redraws that dept's cells. */
class PriceTagAtlas {
  constructor(THREE) {
    this.THREE = THREE; this.pages = []; this.cells = new Map();
  }
  _page(i) {
    if (!this.pages[i]) {
      const canvas = document.createElement('canvas');
      canvas.width = 2048; canvas.height = 1024;
      const tex = new this.THREE.CanvasTexture(canvas);
      tex.colorSpace = this.THREE.SRGBColorSpace; tex.anisotropy = 8;
      this.pages[i] = { canvas, ctx: canvas.getContext('2d'), tex };
    }
    return this.pages[i];
  }
  register(product, promo) {
    const key = product.id + (promo ? ':promo' : '');
    if (this.cells.has(key)) return this.cells.get(key);
    const idx = this.cells.size, perPage = 16 * 32;
    const page = this._page(Math.floor(idx / perPage));
    const slot = idx % perPage;
    const cx = (slot % 16) * 128, cy = Math.floor(slot / 16) * 64;
    this._draw(page.ctx, cx, cy, product, promo);
    page.tex.needsUpdate = true;
    const entry = { page: Math.floor(idx / perPage), key, product, promo,
      cx, cy, uv: [(cx + 3) / 2048, 1 - (cy + 61) / 1024,
                   (cx + 125) / 2048, 1 - (cy + 3) / 1024] };
    this.cells.set(key, entry);
    return entry;
  }
  _draw(ctx, cx, cy, p, promo) {
    ctx.fillStyle = promo ? '#e30613' : '#ffd21a';
    ctx.fillRect(cx, cy, 128, 64);
    ctx.fillStyle = promo ? '#fff' : '#14202e';
    ctx.textAlign = 'left';
    ctx.font = '700 13px system-ui,sans-serif';
    ctx.fillText(String(p.name || p.id), cx + 6, cy + 17, 116);
    ctx.font = '900 26px system-ui,sans-serif';
    ctx.fillText(p.price + ' Ft', cx + 6, cy + 46);
    ctx.font = '600 11px system-ui,sans-serif';
    ctx.fillText((promo ? 'AKCIÓ · ' : '') + (p.unit || ''), cx + 6, cy + 60);
    if (promo) { ctx.font = '900 15px system-ui'; ctx.textAlign = 'right';
      ctx.fillText('-30%', cx + 122, cy + 17); }
  }
  redraw(entry, promo) {
    entry.promo = promo;
    const page = this._page(entry.page);
    this._draw(page.ctx, entry.cx, entry.cy, entry.product, promo);
    page.tex.needsUpdate = true;
  }
  texture(page) { return this._page(page).tex; }
  dispose() { this.pages.forEach(p => p.tex.dispose()); }
}

/* ---------------- unit geometries ----------------------------------------
 * All shapes: origin bottom-centre, front +Z, unit size 1x1x1, scaled per
 * instance. UVs are authored in "label space": (0,0)=label bottom-left,
 * (1,1)=label top-right, remapped into the atlas cell by the shader.
 * Side faces sample the label's edge columns (wrap illusion), tops sample
 * the colour strip, bases the dark strip — no face ever shows raw photo
 * background stretched across it. */
function remapBoxUVs(geo, mode) {
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  // BoxGeometry face order: +x,-x,+y,-y,+z,-z ; verts/face = count/6
  const per = uv.count / 6;
  for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) {
    const k = f * per + i; let u = uv.getX(k), v = uv.getY(k);
    if (mode === 'top-label') {          // tray: label on top face
      if (f === 2) { /* full label */ }
      else if (f === 3) { u = 0.5; v = 0.03; }
      else { v = 0.10 + v * 0.25; }      // sides: lower label band
    } else {                              // front-label (box/bag/carton)
      if (f === 4) { /* front: full label */ }
      else if (f === 5) { u = 1 - u; }    // back: mirrored label (fine)
      else if (f === 0) { u = 0.90 + u * 0.08; }
      else if (f === 1) { u = 0.02 + u * 0.08; }
      else if (f === 2) { v = 0.93 + v * 0.05; }
      else { u = 0.5; v = 0.03; }
    }
    uv.setXY(k, u, v);
  }
  return geo;
}
function latheUVs(geo, labelLo, labelHi) {
  // v by height: label band maps to v 0.08..0.90, cap/neck to colour strip
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const y = pos.getY(i);
    let v;
    if (y < labelLo) v = 0.03 + (y / labelLo) * 0.05;
    else if (y > labelHi) v = 0.95;
    else v = 0.08 + ((y - labelLo) / (labelHi - labelLo)) * 0.82;
    uv.setY(i, v);
  }
  return geo;
}
export function buildShapeGeometries(THREE) {
  const G = {};
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  G.box = remapBoxUVs(box, 'front');
  const tray = new THREE.BoxGeometry(1, 1, 1); tray.translate(0, 0.5, 0);
  G.tray = remapBoxUVs(tray, 'top-label');
  // bag: segmented box, top pinched to a crimped seal
  const bag = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1); bag.translate(0, 0.5, 0);
  { const p = bag.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i);
      if (y > 0.72) { const t = (y - 0.72) / 0.28;
        p.setZ(i, p.getZ(i) * (1 - t * 0.78));
        p.setX(i, p.getX(i) * (1 - t * 0.18)); }
      if (y > 0.4 && y <= 0.72) p.setZ(i, p.getZ(i) * 1.12); // belly
    }
    bag.computeVertexNormals(); }
  G.bag = remapBoxUVs(bag, 'front');
  // carton: gable top — all top verts converge to a ridge
  const carton = new THREE.BoxGeometry(1, 1, 1); carton.translate(0, 0.5, 0);
  { const p = carton.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.99) {
      p.setY(i, 1.0); p.setZ(i, p.getZ(i) * 0.08); }
    // shoulder slope: pull upper side verts in slightly via normal recompute
    carton.computeVertexNormals(); }
  G.carton = remapBoxUVs(carton, 'front');
  // can: 10-seg cylinder, label wraps, caps -> metal via shader (capMetal)
  const can = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, false);
  can.translate(0, 0.5, 0); G.can = latheUVs(can, 0.06, 0.94);
  // tub: tapered, wider at top, lid band at colour strip
  const tub = new THREE.CylinderGeometry(0.5, 0.40, 1, 10, 1, false);
  tub.translate(0, 0.5, 0); G.tub = latheUVs(tub, 0.05, 0.82);
  // bottle: lathe profile body->shoulder->neck->cap (unit height)
  const bottlePts = [[0.001, 0], [0.46, 0], [0.5, 0.03], [0.5, 0.62],
    [0.42, 0.76], [0.20, 0.86], [0.19, 0.93], [0.23, 0.94], [0.23, 1], [0.001, 1]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const bottle = new THREE.LatheGeometry(bottlePts, 9);
  G.bottle = latheUVs(bottle, 0.10, 0.62);
  // jar: squat lathe with lid step
  const jarPts = [[0.001, 0], [0.44, 0], [0.5, 0.05], [0.5, 0.74],
    [0.46, 0.80], [0.48, 0.83], [0.48, 1], [0.001, 1]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const jar = new THREE.LatheGeometry(jarPts, 9);
  G.jar = latheUVs(jar, 0.08, 0.74);
  // loaf: capsule lying along X, solid colour (top strip) + slight label band
  const loaf = new THREE.CapsuleGeometry(0.5, 0.55, 3, 8);
  loaf.rotateZ(Math.PI / 2); loaf.scale(1, 0.78, 0.9); loaf.translate(0, 0.39, 0);
  { const uv = loaf.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.96); }
  G.loaf = loaf;
  // blob: squashed sphere for produce, solid product colour
  const blob = new THREE.SphereGeometry(0.5, 8, 6);
  blob.scale(1, 0.88, 1); blob.translate(0, 0.44, 0);
  { const uv = blob.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.96); }
  G.blob = blob;
  return G;
}

/* Shared instanced-label material. One per (atlas page, capMetal variant).
 * Per-instance attributes: aUvRect vec4, aTint vec3, aShade float.
 * Patch points are stable in r160: #include <uv_vertex> (vertex) and
 * #include <map_fragment> / <emissivemap_fragment> (fragment). material.map
 * must be set so USE_MAP + vMapUv exist; we then override the sample. */
function labelMaterial(THREE, tex, { capMetal = false, emissive = 0.14,
                                     roughness = 0.72 } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness, metalness: 0.02 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uEmissive = { value: emissive };
    shader.uniforms.uCapMetal = { value: capMetal ? 1 : 0 };
    shader.vertexShader = `
      attribute vec4 aUvRect; attribute vec3 aTint; attribute float aShade;
      varying vec4 vUvRect; varying vec3 vTint; varying float vShade;
      varying vec2 vLabelUv; varying vec3 vLocalN;
    ` + shader.vertexShader.replace('#include <uv_vertex>',
      `#include <uv_vertex>
       vUvRect = aUvRect; vTint = aTint; vShade = aShade;
       vLabelUv = uv; vLocalN = normal;`);
    shader.fragmentShader = `
      uniform float uEmissive; uniform float uCapMetal;
      varying vec4 vUvRect; varying vec3 vTint; varying float vShade;
      varying vec2 vLabelUv; varying vec3 vLocalN;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 instTexel = texture2D(map,
          mix(vUvRect.xy, vUvRect.zw, vLabelUv));
        // Multiply-ish product-colour tint, weighted by whiteness: near-
        // white packshot background (already colour-washed in the atlas)
        // takes the full tint and becomes a coloured label, while the
        // saturated/dark product itself only takes 30% of it and stays
        // true. vTint is a lifted product colour (see createShelf3D), so
        // even black/teal products tint to a mid tone, never crush to mud.
        float lum = dot(instTexel.rgb, vec3(0.299, 0.587, 0.114));
        float sat = max(instTexel.r, max(instTexel.g, instTexel.b))
                  - min(instTexel.r, min(instTexel.g, instTexel.b));
        float whiteness = smoothstep(0.45, 0.90, lum)
                        * (1.0 - smoothstep(0.10, 0.38, sat));
        vec3 labelBase = instTexel.rgb
          * mix(vec3(1.0), vTint, mix(0.30, 1.0, whiteness));
        vec3 labelCol = labelBase * vShade;
        if (uCapMetal > 0.5 && vLocalN.y > 0.82)
          labelCol = mix(labelCol, vec3(0.72, 0.75, 0.78) * vShade, 0.9);
        diffuseColor.rgb *= labelCol;`)
      .replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         totalEmissiveRadiance += labelBase * uEmissive;`);
  };
  mat.customProgramCacheKey = () =>
    'shelfLabel' + (capMetal ? 'Cap' : '') + emissive;
  return mat;
}
function tagMaterial(THREE, tex) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = `
      attribute vec4 aUvRect; varying vec4 vUvRect; varying vec2 vLabelUv;
    ` + shader.vertexShader.replace('#include <uv_vertex>',
      `#include <uv_vertex> vUvRect = aUvRect; vLabelUv = uv;`);
    shader.fragmentShader = `
      varying vec4 vUvRect; varying vec2 vLabelUv;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
        diffuseColor *= texture2D(map,
          mix(vUvRect.xy, vUvRect.zw, vLabelUv));`);
  };
  mat.customProgramCacheKey = () => 'priceTag';
  return mat;
}

/* ---------------- createShelf3D ------------------------------------------
 * opts: { catalog (required, FF_CATALOG array), quality='high'|'medium'|
 *   'low'|'backdrop', fixtures, quotas, seed, assetVersion, basePath,
 *   deptAlias {fixtureDept: simStockKey}, promoDepts [dept], emissive }
 * Stock values: setStock(dept, v) accepts 0..1 or 0..100 (sim.stock).
 * Depletion is animated: frac eases toward target; restocked facings pop
 * in staggered, taken facings vanish instantly (a customer took them).
 * LOD: quality presets rebuild the plan (depth copies / gap / tags);
 * update() also drops depth copies + tags when the orbit camera is far
 * (>34m from store centre) where they are sub-pixel anyway, with hysteresis.
 * 'backdrop' = group hidden; painted packShelfTexture planes carry it. */
export const QUALITY_PRESETS = {
  high:     { depthCap: 2, gap: 0.04,  maxInstances: 7200, tags: true },
  medium:   { depthCap: 2, gap: 0.065, maxInstances: 6200, tags: true },
  low:      { depthCap: 1, gap: 0.09,  maxInstances: 3000, tags: false },
  backdrop: { depthCap: 1, gap: 0.09,  maxInstances: 3000, tags: false },
};
export function createShelf3D(THREE, opts = {}) {
  if (!opts.catalog?.length) throw new Error('createShelf3D: opts.catalog required');
  const group = new THREE.Group(); group.name = 'shelf3d';
  const atlas = new PackshotAtlas(THREE, opts);
  const tagAtlas = new PriceTagAtlas(THREE);
  const geometries = buildShapeGeometries(THREE);
  // fixture depts name their real category; alias the two sim.stock has no
  // key for yet so depletion behaviour is unchanged until sim grows them
  const deptAlias = { processed: 'dry', chilled: 'dairy',
    ...(opts.deptAlias || {}) };
  const stockKey = d => deptAlias[d] || d;
  let quality = opts.quality || 'high';
  let meshes = [], tagMeshes = [], records = [], tagRecords = [];
  let plan = null, farLOD = false, disposed = false;
  const stock = new Map();   // dept -> {frac, target}
  const popAnims = [];       // {rec, t, delay}
  const promoDepts = new Set(opts.promoDepts || []);
  const dummy = new THREE.Object3D();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

  function stockOf(dept) {
    if (!stock.has(dept)) stock.set(dept, { frac: 1, target: 1 });
    return stock.get(dept);
  }
  function writeMatrix(rec, scaleMul = 1) {
    if (scaleMul <= 0) { rec.mesh.setMatrixAt(rec.index, ZERO); return; }
    dummy.position.set(rec.p.x, rec.p.y, rec.p.z);
    dummy.rotation.set(0, rec.p.yaw, 0);
    dummy.scale.set(rec.p.sx * scaleMul, rec.p.sy * scaleMul, rec.p.sz * scaleMul);
    dummy.updateMatrix();
    rec.mesh.setMatrixAt(rec.index, dummy.matrix);
  }
  function applyVisibility(rec, animate) {
    const frac = stockOf(rec.p.dept).frac;
    const visible = rec.p.score < frac && !(farLOD && rec.p.depthIdx > 0);
    if (visible === rec.visible) return false;
    rec.visible = visible;
    if (visible && animate) {
      popAnims.push({ rec, t: 0, delay: hashStr(rec.p.fixture + rec.index) * 0.7 });
      writeMatrix(rec, 0.001);
    } else writeMatrix(rec, visible ? 1 : 0);
    rec.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }
  function refreshDept(dept, animate) {
    for (const rec of records) if (rec.p.dept === dept) applyVisibility(rec, animate);
  }

  function build() {
    for (const m of [...meshes, ...tagMeshes]) {
      group.remove(m); m.geometry.dispose?.(); m.material.dispose?.();
    }
    meshes = []; tagMeshes = []; records = []; tagRecords = []; popAnims.length = 0;
    const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    plan = planStore(opts.catalog, { fixtures: opts.fixtures,
      quotas: opts.quotas, seed: opts.seed, depthCap: preset.depthCap,
      gap: preset.gap, maxInstances: preset.maxInstances,
      promoDepts });
    group.visible = quality !== 'backdrop';
    if (!group.visible) { plan = null; return; }
    // register SKUs first so page assignment is stable, then bucket
    for (const sku of plan.skus) atlas.register(sku);
    const buckets = new Map(); // shape|page -> placements[]
    for (const p of plan.placements) {
      const page = atlas.register(p.sku).page;
      const key = p.shape + '|' + page;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(p);
    }
    for (const [key, list] of buckets) {
      const [shape, page] = key.split('|');
      const geo = geometries[shape].clone();
      const n = list.length;
      const uvRect = new Float32Array(n * 4), tint = new Float32Array(n * 3),
            shade = new Float32Array(n);
      const mat = labelMaterial(THREE, atlas.texture(+page), {
        capMetal: !!SHAPES[shape].capMetal, emissive: opts.emissive ?? 0.14,
        roughness: shape === 'bottle' || shape === 'jar' ? 0.35 : 0.72 });
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.name = 'shelf-' + key;
      mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.frustumCulled = false; // one store-wide mesh; culling saves nothing
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const col = new THREE.Color();
      list.forEach((p, i) => {
        const cell = atlas.register(p.sku);
        uvRect.set(cell.uv, i * 4);
        // Every shape tints with its product colour — labelled shapes too
        // (pure-white tint left packshot backgrounds giant and white).
        // Lifted per channel, 0.45 + 0.55*sqrt(linear): sqrt undoes the
        // sRGB->linear decode, the 0.45 floor keeps black/teal products
        // at a mid-tone label instead of multiplying the photo to mud,
        // and a saturated colour still tints clearly (red -> 1,.45,.45).
        // The shader applies it full-strength only to near-white texels.
        col.set(p.sku.color || '#cfd8dc');
        tint.set([0.45 + 0.55 * Math.sqrt(clamp(col.r, 0, 1)),
                  0.45 + 0.55 * Math.sqrt(clamp(col.g, 0, 1)),
                  0.45 + 0.55 * Math.sqrt(clamp(col.b, 0, 1))], i * 3);
        shade[i] = p.shade;
        const rec = { p, mesh, index: i, visible: null };
        records.push(rec);
        rec.visible = p.score < stockOf(p.dept).frac;
        writeMatrix(rec, rec.visible ? 1 : 0);
      });
      geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRect, 4));
      geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
      geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(shade, 1));
      mesh.instanceMatrix.needsUpdate = true;
      group.add(mesh); meshes.push(mesh);
    }
    if (preset.tags) {
      const byPage = new Map();
      for (const t of plan.tags) {
        const entry = tagAtlas.register(t.sku, t.promo);
        if (!byPage.has(entry.page)) byPage.set(entry.page, []);
        byPage.get(entry.page).push({ t, entry });
      }
      const tagGeoBase = new THREE.PlaneGeometry(0.115, 0.048);
      for (const [page, list] of byPage) {
        const geo = tagGeoBase.clone();
        const uvRect = new Float32Array(list.length * 4);
        const mesh = new THREE.InstancedMesh(geo,
          tagMaterial(THREE, tagAtlas.texture(page)), list.length);
        mesh.name = 'price-tags-' + page;
        mesh.frustumCulled = false;
        list.forEach(({ t, entry }, i) => {
          uvRect.set(entry.uv, i * 4);
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(-0.14, t.yaw, 0); // slight shelf-edge tilt
          dummy.scale.set(1, 1, 1); dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          tagRecords.push({ t, entry, mesh, index: i });
        });
        geo.setAttribute('aUvRect',
          new THREE.InstancedBufferAttribute(uvRect, 4));
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh); tagMeshes.push(mesh);
      }
    }
  }
  build();

  return {
    group,
    fixtures: opts.fixtures || DEFAULT_FIXTURES,
    ready: atlas.ready(), // packshots settled (fallback labels until then)
    setStock(dept, value) {
      const frac = clamp(value > 1.5 ? value / 100 : value, 0, 1);
      stockOf(dept).target = frac;
    },
    /* Feed sim.stock ({produce:87,...}) directly; fixture depts without a
     * sim key stay at their last value (full) unless deptAlias maps them. */
    setAllStock(simStock) {
      if (!simStock) return;
      const seen = new Set();
      for (const rec of records) {
        const key = stockKey(rec.p.dept);
        if (seen.has(rec.p.dept)) continue;
        seen.add(rec.p.dept);
        if (simStock[key] != null) this.setStock(rec.p.dept, simStock[key]);
      }
    },
    setPromo(dept, on) {
      if (on === promoDepts.has(dept)) return;
      on ? promoDepts.add(dept) : promoDepts.delete(dept);
      for (const tr of tagRecords)
        if (tr.t.dept === dept) tagAtlas.redraw(tr.entry, on);
    },
    setQuality(q) {
      if (q === quality || !QUALITY_PRESETS[q]) return;
      quality = q; build();
    },
    update(dt, camera) {
      if (disposed || !group.visible) return;
      // ease stock fractions toward targets; restock pops, depletion snaps
      for (const [dept, s] of stock) {
        if (Math.abs(s.frac - s.target) < 0.0005) continue;
        const rising = s.target > s.frac;
        s.frac += clamp(s.target - s.frac,
          -dt * 0.9, dt * (rising ? 0.35 : 0.9));
        refreshDept(dept, rising);
      }
      for (let i = popAnims.length - 1; i >= 0; i--) {
        const a = popAnims[i]; a.t += dt;
        if (a.t < a.delay) continue;
        const t = clamp((a.t - a.delay) / 0.32, 0, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        writeMatrix(a.rec, Math.max(0.001, ease));
        a.rec.mesh.instanceMatrix.needsUpdate = true;
        if (t >= 1) popAnims.splice(i, 1);
      }
      // distance LOD with hysteresis (orbit zoom-out)
      if (camera) {
        const d = Math.hypot(camera.position.x, camera.position.z);
        const far = farLOD ? d > 29 : d > 36;
        if (far !== farLOD) {
          farLOD = far;
          for (const rec of records) applyVisibility(rec, false);
          for (const m of tagMeshes) m.visible = !far;
        }
      }
    },
    metrics() {
      return { quality, instances: records.length,
        visible: records.filter(r => r.visible).length,
        tags: tagRecords.length, skus: plan?.stats.skus ?? 0,
        atlasPages: atlas.pageCount,
        drawCalls: meshes.length + tagMeshes.filter(m => m.visible).length,
        trisEst: plan?.stats.tris ?? 0,
        stock: Object.fromEntries([...stock].map(([k, v]) =>
          [k, Math.round(v.frac * 100)])) };
    },
    dispose() {
      disposed = true;
      for (const m of [...meshes, ...tagMeshes]) {
        m.geometry.dispose?.(); m.material.dispose?.();
      }
      Object.values(geometries).forEach(g => g.dispose());
      atlas.dispose(); tagAtlas.dispose();
      group.clear();
    },
  };
}

/* ---------------- checkout builder ---------------------------------------
 * Procedural, detailed, merged. Local frame = obstacle frame from brain.js:
 * origin floor centre, footprint 2.7 (x) x 3.4 (z), queue/belt entry north
 * (-z), bagging + exit south (+z), cashier east (+x, stands at +1.78).
 * Static geometry is merged per material bucket (no BufferGeometryUtils in
 * vendor/, so mergeParts below does position/normal/uv concatenation).
 * Animated parts stay separate: belt (scrolling texture), scanner glass +
 * beam, lamp, number sign, cashier screen, customer display, card terminal,
 * divider, bag + bag items, belt-item pool (fixed 8, zero allocation).
 * Legacy names scanner{index}/lamp{index}/bag{index} are preserved so the
 * current store3d.js FX loop keeps working during staged migration; note
 * bag geometry origin is at its base, so bag.scale.y grows upward. */
function mergeParts(THREE, parts) {
  let total = 0;
  const prepared = parts.map(p => {
    let geo = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0)),
      new THREE.Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1));
    geo.applyMatrix4(m);
    total += geo.attributes.position.count;
    return geo;
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3),
        uv = new Float32Array(total * 2);
  let o = 0;
  for (const geo of prepared) {
    pos.set(geo.attributes.position.array, o * 3);
    nor.set(geo.attributes.normal.array, o * 3);
    if (geo.attributes.uv) uv.set(geo.attributes.uv.array, o * 2);
    o += geo.attributes.position.count;
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
const B = (THREE, w, h, d, x, y, z, rx, ry, rz) =>
  ({ geo: new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz });
const CY = (THREE, rt, rb, h, seg, x, y, z, rx, ry, rz) =>
  ({ geo: new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, rx, ry, rz });
const SP = (THREE, r, x, y, z) =>
  ({ geo: new THREE.SphereGeometry(r, 12, 9), x, y, z });

function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const redraw = () => { draw(c.getContext('2d'), w, h); tex.needsUpdate = true; };
  redraw();
  return { tex, redraw, canvas: c };
}
const CHECKOUT_MATS = (THREE) => ({
  blue:  new THREE.MeshStandardMaterial({ color: 0x0b4ea2, roughness: 0.5 }),
  panel: new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.45 }),
  dark:  new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6 }),
  black: new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9c6d4, roughness: 0.28, metalness: 0.85 }),
  yellow:new THREE.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.7 }),
  grey:  new THREE.MeshStandardMaterial({ color: 0x5d6f87, roughness: 0.55 }),
});
function addBuckets(THREE, group, mats, buckets) {
  const meshes = [];
  for (const [name, parts] of Object.entries(buckets)) {
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(mergeParts(THREE, parts), mats[name]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = 'checkout-' + name;
    group.add(mesh); meshes.push(mesh);
  }
  return meshes;
}

export function buildCheckout(THREE, opts = {}) {
  const index = opts.index ?? 0;
  const group = new THREE.Group(); group.name = 'checkout' + index;
  const mats = CHECKOUT_MATS(THREE);
  const bk = { blue: [], panel: [], dark: [], black: [], steel: [],
               yellow: [], white: [], grey: [] };
  const P = (bucket, part) => bk[bucket].push(part);

  /* --- cabinets: belt lane (west), scanner block, bagging block (SE) --- */
  P('blue', B(THREE, 1.02, 0.84, 2.15, -0.55, 0.46, -0.55));   // belt cabinet
  P('blue', B(THREE, 1.02, 0.84, 0.64, -0.55, 0.46, 0.82));    // scanner cabinet
  P('blue', B(THREE, 1.30, 0.80, 1.28, 0.52, 0.44, 1.02));     // bagging cabinet
  P('dark', B(THREE, 0.94, 0.14, 2.05, -0.55, 0.07, -0.55));   // kick plinths
  P('dark', B(THREE, 1.22, 0.14, 1.20, 0.52, 0.07, 1.02));
  P('panel', B(THREE, 0.04, 0.62, 2.0, -1.08, 0.52, -0.55));   // west side panel
  P('yellow', B(THREE, 0.05, 0.10, 2.15, -0.02, 0.80, -0.55)); // trim strips
  P('yellow', B(THREE, 1.30, 0.10, 0.05, 0.52, 0.76, 1.68));
  P('yellow', B(THREE, 1.02, 0.10, 0.05, -0.55, 0.80, -1.64));
  // basket shelf under belt entry + bag dispenser slot on bagging front
  P('steel', B(THREE, 0.9, 0.04, 0.55, -0.55, 0.30, -1.35));
  P('dark', B(THREE, 0.62, 0.05, 0.03, 0.52, 0.66, 1.67));
  /* --- belt furniture --- */
  P('steel', B(THREE, 0.05, 0.10, 2.12, -1.04, 0.95, -0.55));  // side rails
  P('steel', B(THREE, 0.05, 0.10, 2.12, -0.06, 0.95, -0.55));
  P('steel', CY(THREE, 0.055, 0.055, 0.88, 12, -0.55, 0.90, -1.56, 0, 0, Math.PI / 2)); // end roller
  P('dark', B(THREE, 0.92, 0.16, 0.05, -0.55, 0.84, -1.63));   // entry flap housing
  /* --- bagging slide + lips + bag frame rods --- */
  P('steel', B(THREE, 1.22, 0.04, 1.18, 0.52, 0.87, 1.02, 0.05));
  P('steel', B(THREE, 1.22, 0.12, 0.04, 0.52, 0.93, 1.62));
  P('steel', B(THREE, 0.04, 0.12, 1.18, 1.14, 0.93, 1.02));
  for (const dx of [-0.30, 0.30]) {
    P('steel', CY(THREE, 0.016, 0.016, 0.52, 8, 0.55 + dx, 1.14, 0.82));
    P('steel', CY(THREE, 0.016, 0.016, 0.52, 8, 0.55 + dx, 1.14, 1.34));
  }
  P('steel', CY(THREE, 0.016, 0.016, 0.64, 8, 0.55, 1.40, 0.82, 0, 0, Math.PI / 2));
  P('steel', CY(THREE, 0.016, 0.016, 0.64, 8, 0.55, 1.40, 1.34, 0, 0, Math.PI / 2));
  /* --- cashier side: desk, keyboard, drawer, printer, stool --- */
  P('panel', B(THREE, 0.78, 0.05, 0.62, 0.72, 0.93, 0.28));    // cashier desk
  P('grey', B(THREE, 0.06, 0.90, 0.56, 0.38, 0.47, 0.28));
  P('black', B(THREE, 0.20, 0.045, 0.48, 0.78, 0.98, 0.28, 0, 0, -0.10)); // keyboard wedge
  P('dark', B(THREE, 0.04, 0.24, 0.64, 1.18, 0.62, 0.72));     // cash drawer front (east)
  P('steel', B(THREE, 0.03, 0.035, 0.34, 1.20, 0.66, 0.72));   // drawer handle
  P('black', B(THREE, 0.24, 0.17, 0.32, 0.16, 1.02, 0.40));    // receipt printer
  P('dark', CY(THREE, 0.19, 0.19, 0.07, 14, 1.05, 0.62, -0.35)); // stool seat
  P('steel', CY(THREE, 0.03, 0.03, 0.58, 8, 1.05, 0.30, -0.35));
  P('steel', CY(THREE, 0.24, 0.26, 0.04, 14, 1.05, 0.03, -0.35));
  /* --- screen arm (articulated, cashier-facing east) --- */
  P('dark', CY(THREE, 0.035, 0.045, 0.72, 10, 0.24, 1.24, 0.66));
  P('dark', SP(THREE, 0.055, 0.24, 1.60, 0.66));
  P('dark', CY(THREE, 0.028, 0.028, 0.42, 8, 0.42, 1.62, 0.69, 0, 0, Math.PI / 2 - 0.12));
  P('black', B(THREE, 0.05, 0.52, 0.68, 0.66, 1.64, 0.70));   // screen bezel
  P('black', B(THREE, 0.56, 0.56, 0.06, -1.14, 2.32, -1.52)); // number-sign box
  P('black', B(THREE, 0.17, 0.26, 0.04, -0.18, 1.38, 1.58, -0.42, Math.PI)); // card terminal body
  /* --- customer display + lamp/number pole (NW corner) --- */
  P('dark', CY(THREE, 0.035, 0.045, 2.55, 10, -1.14, 1.28, -1.52));
  P('black', B(THREE, 0.56, 0.34, 0.06, -1.14, 1.98, -1.52));  // customer display bezel
  /* --- card terminal stalk (south, customer side) --- */
  P('dark', CY(THREE, 0.025, 0.035, 0.42, 8, -0.18, 1.10, 1.52, 0.35));
  /* --- handheld scanner + holster east of flatbed --- */
  P('black', B(THREE, 0.09, 0.07, 0.20, 0.04, 1.06, 0.52, -0.5, 0.3));
  P('black', B(THREE, 0.05, 0.16, 0.06, 0.04, 0.96, 0.58, 0.4, 0.3));
  P('grey', B(THREE, 0.14, 0.20, 0.10, 0.04, 0.90, 0.62));
  const staticMeshes = addBuckets(THREE, group, mats, bk);
  // coiled handheld cable (helix tube, one draw call)
  { const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 10;
      pts.push(new THREE.Vector3(0.04 + Math.cos(a) * 0.035,
        0.94 - t * 0.42, 0.60 + Math.sin(a) * 0.035)); }
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.008, 5),
      mats.dark);
    cable.name = 'scanner-cable'; group.add(cable); staticMeshes.push(cable); }
  // receipt paper curl
  { const paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10, 1, true, 0, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9,
        side: THREE.DoubleSide }));
    paper.rotation.z = Math.PI / 2; paper.rotation.y = 0.4;
    paper.position.set(0.16, 1.14, 0.40); group.add(paper);
    staticMeshes.push(paper); }

  /* --- animated / textured parts --- */
  const beltTex = canvasTexture(THREE, 128, 256, (g, w, h) => {
    g.fillStyle = '#1d2126'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = '#2c333c'; g.fillRect(0, y, w, 5);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, y + 5, w, 2);
    }
    g.fillStyle = 'rgba(255,210,26,.5)'; g.fillRect(4, 0, 3, h); g.fillRect(w - 7, 0, 3, h);
  });
  beltTex.tex.wrapS = beltTex.tex.wrapT = THREE.RepeatWrapping;
  beltTex.tex.repeat.set(1, 3);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.035, 2.02),
    new THREE.MeshStandardMaterial({ map: beltTex.tex, roughness: 0.85 }));
  belt.position.set(-0.55, 0.905, -0.55); belt.receiveShadow = true;
  belt.name = 'belt'; group.add(belt);

  const scanTex = canvasTexture(THREE, 256, 160, (g, w, h) => {
    g.fillStyle = '#18060a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,34,51,.75)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 21) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = 'rgba(255,120,130,.9)';
    g.beginPath(); g.ellipse(w / 2, h / 2, 52, 30, 0, 0, 7); g.fill();
  });
  const scannerMat = new THREE.MeshStandardMaterial({ map: scanTex.tex,
    emissive: 0xff2233, emissiveMap: scanTex.tex, emissiveIntensity: 0.55,
    roughness: 0.15, metalness: 0.3 });
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.03, 0.54), scannerMat);
  scanner.position.set(-0.55, 0.915, 0.82); scanner.name = 'scanner' + index;
  group.add(scanner);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.012, 0.48),
    new THREE.MeshBasicMaterial({ color: 0xff3344, transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.set(-0.55, 0.95, 0.82); beam.renderOrder = 5; group.add(beam);

  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2eff7a,
    emissive: 0x2eff7a, emissiveIntensity: 1.6, roughness: 0.4 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), lampMat);
  lamp.position.set(-1.14, 2.72, -1.52); lamp.name = 'lamp' + index; group.add(lamp);
  const signTex = canvasTexture(THREE, 192, 192, (g, w, h) => {
    g.fillStyle = '#0b4ea2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a'; g.fillRect(0, h - 26, w, 26);
    g.fillStyle = '#fff'; g.font = '900 118px system-ui'; g.textAlign = 'center';
    g.fillText(String(index + 1), w / 2, 138);
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex.tex,
    emissive: 0xffffff, emissiveMap: signTex.tex, emissiveIntensity: 0.35,
    side: THREE.DoubleSide });
  const sign = new THREE.Group(); sign.position.set(-1.14, 2.32, -1.52);
  for (const sgn of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), signMat);
    face.position.z = sgn * 0.032; if (sgn < 0) face.rotation.y = Math.PI;
    sign.add(face);
  }
  group.add(sign);

  // cashier screen (dynamic canvas, redrawn only on content change)
  let screenState = { lines: [], total: 0, open: true, draining: false, locale: null };
  const panelText=(hu,en,de)=>screenState.locale==='de'?de:screenState.locale==='en'?en:hu;
  const panelMoney=n=>opts.money?opts.money(n):(Number(n).toLocaleString('hu-HU')+' Ft');
  const screenTex = canvasTexture(THREE, 512, 384, (g, w, h) => {
    g.fillStyle = '#0b2a52'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, 52);
    g.fillStyle = '#0b2a52'; g.font = '900 34px system-ui'; g.textAlign = 'left';
    g.fillText('LÉDA', 18, 38);
    g.textAlign = 'right'; g.font = '800 26px system-ui';
    g.fillText(screenState.draining?panelText('UTOLSÓ KOSÁR','LAST BASKET','LETZTER EINKAUF'):
      screenState.open?panelText((index+1)+'. kassza','Till '+(index+1),'Kasse '+(index+1)):panelText('ZÁRVA','CLOSED','GESCHLOSSEN'), w - 18, 37);
    g.fillStyle = '#fff'; g.font = '600 25px system-ui'; g.textAlign = 'left';
    screenState.lines.slice(-7).forEach((ln, i) => {
      g.fillText(ln.name, 18, 96 + i * 34, 330);
      g.textAlign = 'right'; g.fillText(panelMoney(ln.price), w - 18, 96 + i * 34);
      g.textAlign = 'left';
    });
    g.fillStyle = '#2eff7a'; g.font = '900 46px system-ui'; g.textAlign = 'right';
    g.fillText(panelMoney(screenState.total), w - 18, h - 24);
  });
  const screenGroup = new THREE.Group();
  screenGroup.position.set(0.66, 1.64, 0.70); screenGroup.rotation.y = Math.PI / 2;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.44),
    new THREE.MeshStandardMaterial({ map: screenTex.tex, emissive: 0xffffff,
      emissiveMap: screenTex.tex, emissiveIntensity: 0.8, roughness: 0.25 }));
  display.position.z = 0.028; screenGroup.add(display); group.add(screenGroup);

  const custTex = canvasTexture(THREE, 384, 192, (g, w, h) => {
    g.fillStyle = '#0b2a52'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a'; g.font = '800 30px system-ui'; g.textAlign = 'left';
    g.fillText(screenState.open ? panelText('Fizetendő','Amount due','Zu zahlen') : panelText('Kassza zárva','Till closed','Kasse geschlossen'), 16, 44);
    g.fillStyle = '#2eff7a'; g.font = '900 64px system-ui';
    g.fillText(panelMoney(screenState.total), 16, 128);
  });
  const custDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.28),
    new THREE.MeshStandardMaterial({ map: custTex.tex, emissive: 0xffffff,
      emissiveMap: custTex.tex, emissiveIntensity: 0.8 }));
  custDisplay.position.set(-1.14, 1.98, -1.555); custDisplay.rotation.y = Math.PI;
  group.add(custDisplay);

  const cardTex = canvasTexture(THREE, 128, 192, (g, w, h) => {
    g.fillStyle = '#14202e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#bfe6ff'; g.fillRect(12, 12, w - 24, 62);
    g.fillStyle = '#0b2a52'; g.font = '900 22px system-ui'; g.textAlign = 'center';
    g.fillText(panelMoney(screenState.total), w / 2, 52);
    g.strokeStyle = '#2eff7a'; g.lineWidth = 5;
    for (let r = 12; r <= 30; r += 9) {
      g.beginPath(); g.arc(w / 2 - 18, 118, r, -0.7, 0.7); g.stroke(); }
    g.fillStyle = '#39434f';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
      g.fillRect(18 + c * 34, 140 + r * 17, 26, 12);
  });
  const cardTerminal = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.24),
    new THREE.MeshStandardMaterial({ map: cardTex.tex, emissive: 0xffffff,
      emissiveMap: cardTex.tex, emissiveIntensity: 0.55 }));
  cardTerminal.position.set(-0.18, 1.39, 1.555);
  cardTerminal.rotation.set(-0.42, Math.PI, 0); group.add(cardTerminal);

  // divider bar (next-customer prism) riding the belt
  const dividerTex = canvasTexture(THREE, 512, 64, (g, w, h) => {
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b2a52'; g.font = '900 34px system-ui'; g.textAlign = 'center';
    g.fillText('KÖVETKEZŐ VÁSÁRLÓ', w / 2, 44);
  });
  const divider = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.80, 3),
    new THREE.MeshStandardMaterial({ map: dividerTex.tex, roughness: 0.6 }));
  divider.rotation.set(0, 0, Math.PI / 2); divider.rotateX(Math.PI);
  divider.position.set(-0.55, 0.975, -1.25); divider.castShadow = true;
  group.add(divider);

  // shopping bag (origin at base; scale.y = fill) + items poking out
  const bagTex = canvasTexture(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b4ea2'; g.beginPath(); g.arc(w / 2, 108, 62, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '900 44px system-ui'; g.textAlign = 'center';
    g.fillText('LÉDA', w / 2, 124);
    g.fillStyle = '#0b2a52'; g.font = '700 24px system-ui';
    g.fillText('Köszönjük!', w / 2, 212);
  });
  const bagGeo = new THREE.BoxGeometry(0.52, 0.56, 0.38, 1, 2, 1);
  bagGeo.translate(0, 0.28, 0);
  { const p = bagGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i);
      const t = y / 0.56;
      p.setX(i, p.getX(i) * (0.82 + t * 0.28));
      p.setZ(i, p.getZ(i) * (0.82 + t * 0.28)); }
    bagGeo.computeVertexNormals(); }
  const bag = new THREE.Mesh(bagGeo,
    new THREE.MeshStandardMaterial({ map: bagTex.tex, roughness: 0.85 }));
  bag.position.set(0.55, 0.90, 1.08); bag.scale.y = 0.25;
  bag.castShadow = true; bag.name = 'bag' + index; group.add(bag);
  const bagItemParts = [[0.44, 1.30, 1.02], [0.64, 1.34, 1.14],
    [0.55, 1.28, 1.20]].map(([x, y, z], i) =>
    B(THREE, 0.16, 0.24, 0.10, x, y, z, 0.2 * i, i * 0.7, 0.15));
  const bagItems = new THREE.Mesh(mergeParts(THREE, bagItemParts),
    new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.8 }));
  bagItems.visible = false; group.add(bagItems);

  // belt item pool: coloured packs with a white label stripe
  const itemTex = canvasTexture(THREE, 64, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(6, 10, w - 12, 22);
  });
  const itemCols = [0xe23b2e, 0x3b82c4, 0xf6d743, 0x2e9e4f, 0xf39c6b, 0x8e44ad];
  const beltItems = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.26, 0.09),
      new THREE.MeshStandardMaterial({ map: itemTex.tex,
        color: itemCols[i % itemCols.length], roughness: 0.8 }));
    m.castShadow = true; m.visible = false;
    m.userData = { phase: 'idle', t: 0, lane: (i % 3 - 1) * 0.22 };
    group.add(m); beltItems.push(m);
  }

  /* --- handle state + API --- */
  const state = { open: true, help: false, bagFill: 0, scanFlash: 0,
    beltRunning: false, spawnT: 0, time: 0, screenKey: '' };
  function refreshScreens() {
    const key = JSON.stringify(screenState);
    if (key === state.screenKey) return;
    state.screenKey = key;
    screenTex.redraw(); custTex.redraw(); cardTex.redraw();
  }
  const handle = {
    group, source: 'procedural',
    parts: { belt, scanner, beam, lamp, sign, screen: screenGroup,
      custDisplay, cardTerminal, divider, bag, bagItems, beltItems },
    setOpen(open, draining=false) {
      state.open = open; screenState.open = open; screenState.draining=draining;
      const light=draining?0xffb020:open?0x2eff7a:0xff4455;
      lampMat.color.set(light);lampMat.emissive.set(light);
      refreshScreens();
    },
    setHelp(on) { state.help = on; },
    setLocale(locale){screenState.locale=locale;refreshScreens();},
    setScreen(lines, totalFt) {
      screenState.lines = lines || [];
      screenState.total = opts.money?Number(totalFt||0):Math.round(totalFt||0);
      refreshScreens();
    },
    setBagFill(frac) {
      state.bagFill = clamp(frac, 0, 1);
      bag.scale.y = 0.25 + 0.75 * state.bagFill;
      bagItems.visible = state.bagFill > 0.55;
    },
    scanPulse() { state.scanFlash = 1; },
    setLiveService(head,fx) {
      const active=!!head, prior=state.serviceHead;
      if(prior!==head||!active){
        state.scanFlash=0;
        state.lastLiveFx=null;
      }
      state.serviceHead=head;
      if(fx&&active&&fx!==state.lastLiveFx)handle.scanPulse();
      state.lastLiveFx=active?fx:null;
      handle.setBagFill(active?(head.scanned||0)/Math.max(1,head.items):0);
      if(!active||!fx)handle.setScreen([],0);
      else {
        const name=panelText('Tétel','Item','Artikel')+' '+fx.scanned+'/'+fx.items;
        handle.setScreen([{name,price:fx.price}],fx.total);
      }
    },
    visualState(){return {active:!!state.serviceHead,total:screenState.total,
      bagFill:state.bagFill,beltItems:beltItems.filter(m=>m.visible).length,
      flash:state.scanFlash,draining:screenState.draining};},
    /* state: { running, dividerZ } — running drives belt + item flow;
     * onScan callback fires as each pooled item crosses the scanner. */
    update(dt, st = {}) {
      state.time += dt;
      state.beltRunning = !!st.running && state.open;
      if (state.beltRunning) beltTex.tex.offset.y -= dt * 0.55;
      state.scanFlash = Math.max(0, state.scanFlash - dt * 3.2);
      scannerMat.emissiveIntensity = 0.55 + state.scanFlash * 2.6;
      beam.material.opacity = state.scanFlash * 0.55;
      if (state.help) {
        const on = Math.sin(state.time * 7) > 0;
        lampMat.color.set(on ? 0xffb020 : 0x6b4a00);
        lampMat.emissive.set(on ? 0xffb020 : 0x6b4a00);
        lampMat.emissiveIntensity = on ? 2.2 : 0.4;
      } else lampMat.emissiveIntensity = 1.6;
      // divider drifts to the queue end when idle, rides belt when running
      const divTarget = st.dividerZ ?? (state.beltRunning ? -0.2 : -1.25);
      divider.position.z += clamp(divTarget - divider.position.z, -dt * 0.5, dt * 0.5);
      // belt items: spawn -> travel -> scan flash -> slide to bagging -> sink
      if(st.live){
        // Paint just the unscanned items; decoration never produces a second scan.
        const remaining=Math.max(0,(state.serviceHead?.items||0)-(state.serviceHead?.scanned||0));
        beltItems.forEach((m,i)=>{
          m.visible=i<Math.min(remaining,4);
          m.userData.phase='idle';m.userData.t=0;
          if(m.visible){
            m.position.set(-0.55+(i%2===0?-0.14:0.14),1.055,-0.10-i*0.39);
            m.rotation.y=(i%2===0?0.12:-0.08);
          }
        });
        return;
      }
      if (state.beltRunning) {
        state.spawnT -= dt;
        if (state.spawnT <= 0) {
          const free = beltItems.find(m => m.userData.phase === 'idle');
          if (free) { free.userData.phase = 'belt'; free.userData.t = 0;
            free.visible = true; }
          state.spawnT = 0.85;
        }
      }
      for (const m of beltItems) {
        const u = m.userData;
        if (u.phase === 'belt') {
          u.t += dt * (state.beltRunning ? 0.42 : 0.05);
          const z = -1.42 + u.t * 2.24;               // to scanner centre
          m.position.set(-0.55 + u.lane, 1.06, z);
          m.rotation.y = u.lane * 0.6;
          if (z >= 0.82) { u.phase = 'bagging'; u.t = 0;
            handle.scanPulse(); opts.onScan?.(index); }
        } else if (u.phase === 'bagging') {
          u.t += dt * 1.6;
          const t = clamp(u.t, 0, 1);
          m.position.set(-0.55 + u.lane + t * 1.05,
            1.06 + Math.sin(t * Math.PI) * 0.16 - t * 0.1, 0.82 + t * 0.28);
          if (t >= 1) { u.phase = 'idle'; m.visible = false; }
        }
      }
    },
    metrics() {
      let meshes = 0; group.traverse(o => { if (o.isMesh) meshes++; });
      return { meshes, source: handle.source };
    },
    dispose() {
      group.traverse(o => { if (o.isMesh) { o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material])
          .forEach(m => { m.map?.dispose(); m.emissiveMap?.dispose?.(); m.dispose(); }); } });
      group.clear();
    },
  };
  handle.setOpen(opts.open ?? true);
  return handle;
}

/* Self-checkout kiosk. Footprint 1.5 x 1.6 (brain.js obstacle), customer
 * faces it from the north (-z), bagging scale on the east side, basket
 * shelf west. Same handle API as buildCheckout (setOpen/setScreen/
 * setBagFill/scanPulse/setHelp/update) so update loops treat them alike. */
export function buildSelfCheckout(THREE, opts = {}) {
  const index = opts.index ?? 0;
  const group = new THREE.Group(); group.name = 'selfcheckout' + index;
  const mats = CHECKOUT_MATS(THREE);
  const bk = { blue: [], panel: [], dark: [], black: [], steel: [],
               yellow: [], white: [], grey: [] };
  const P = (b, p) => bk[b].push(p);
  P('grey', B(THREE, 0.82, 1.02, 0.72, -0.24, 0.53, 0.05));       // kiosk body
  P('blue', B(THREE, 0.86, 0.16, 0.76, -0.24, 1.10, 0.05));       // top cap
  P('dark', B(THREE, 0.74, 0.14, 0.64, -0.24, 0.07, 0.05));       // plinth
  P('yellow', B(THREE, 0.84, 0.07, 0.04, -0.24, 0.92, -0.33));    // trim
  P('steel', B(THREE, 0.78, 0.05, 0.92, 0.42, 0.86, 0.02));       // scale / bagging plate
  P('blue', B(THREE, 0.78, 0.80, 0.92, 0.42, 0.43, 0.02));        // bagging cabinet
  P('steel', B(THREE, 0.78, 0.10, 0.04, 0.42, 0.93, 0.48));       // plate lip
  for (const dx of [-0.26, 0.26]) {                                // bag frame
    P('steel', CY(THREE, 0.014, 0.014, 0.46, 8, 0.42 + dx, 1.10, -0.20));
    P('steel', CY(THREE, 0.014, 0.014, 0.46, 8, 0.42 + dx, 1.10, 0.26));
  }
  P('steel', CY(THREE, 0.014, 0.014, 0.56, 8, 0.42, 1.33, -0.20, 0, 0, Math.PI / 2));
  P('steel', CY(THREE, 0.014, 0.014, 0.56, 8, 0.42, 1.33, 0.26, 0, 0, Math.PI / 2));
  P('steel', B(THREE, 0.55, 0.04, 0.70, -0.62, 0.42, -0.05));     // basket shelf
  P('dark', B(THREE, 0.30, 0.04, 0.03, -0.24, 0.78, -0.32));      // cash slot
  P('black', B(THREE, 0.20, 0.05, 0.03, -0.24, 0.66, -0.32));     // receipt slot
  P('dark', CY(THREE, 0.03, 0.04, 0.85, 10, -0.58, 1.55, 0.34));  // light-tower pole
  const staticMeshes = addBuckets(THREE, group, mats, bk);

  let uiState = { lines: [], total: 0, open: true, help: false };
  const uiTex = canvasTexture(THREE, 512, 640, (g, w, h) => {
    g.fillStyle = '#0b2a52'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a'; g.fillRect(0, 0, w, 64);
    g.fillStyle = '#0b2a52'; g.font = '900 36px system-ui'; g.textAlign = 'left';
    g.fillText('Önkiszolgáló kassza', 20, 44);
    g.fillStyle = '#fff'; g.font = '600 28px system-ui';
    if (!uiState.open) g.fillText('Kassza zárva', 20, 130);
    else if (!uiState.lines.length) {
      g.fillText('Olvassa be a terméket', 20, 130);
      g.fillStyle = '#9fd4e8'; g.font = '500 24px system-ui';
      g.fillText('Tartsa a vonalkódot az olvasó elé', 20, 172);
    }
    uiState.lines.slice(-6).forEach((ln, i) => {
      g.fillStyle = '#fff'; g.font = '600 27px system-ui'; g.textAlign = 'left';
      g.fillText(ln.name, 20, 130 + i * 40, 330);
      g.textAlign = 'right'; g.fillText(ln.price + ' Ft', w - 20, 130 + i * 40);
    });
    g.fillStyle = '#2eff7a'; g.font = '900 52px system-ui'; g.textAlign = 'right';
    g.fillText(uiState.total.toLocaleString('hu-HU') + ' Ft', w - 20, h - 130);
    g.fillStyle = uiState.open ? '#0b7a55' : '#5d6f87';
    if (g.roundRect) { g.beginPath(); g.roundRect(20, h - 104, w - 40, 80, 14); g.fill(); }
    else g.fillRect(20, h - 104, w - 40, 80);
    g.fillStyle = '#fff'; g.font = '900 38px system-ui'; g.textAlign = 'center';
    g.fillText('FIZETÉS', w / 2, h - 52);
    if (uiState.help) { g.fillStyle = '#e30613'; g.fillRect(0, 64, w, 52);
      g.fillStyle = '#fff'; g.font = '900 32px system-ui';
      g.fillText('Segítség érkezik…', w / 2, 100); }
  });
  const screenGroup = new THREE.Group();
  screenGroup.position.set(-0.24, 1.52, -0.10); screenGroup.rotation.x = -0.32;
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.84, 0.05), mats.black);
  bezel.castShadow = true; screenGroup.add(bezel);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.76),
    new THREE.MeshStandardMaterial({ map: uiTex.tex, emissive: 0xffffff,
      emissiveMap: uiTex.tex, emissiveIntensity: 0.85, roughness: 0.25 }));
  display.position.z = -0.028; display.rotation.y = Math.PI;
  screenGroup.add(display); group.add(screenGroup);
  // scanner window on the sloped front + card reader + help button
  const scanTex = canvasTexture(THREE, 192, 128, (g, w, h) => {
    g.fillStyle = '#18060a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,34,51,.8)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 19) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const scannerMat = new THREE.MeshStandardMaterial({ map: scanTex.tex,
    emissive: 0xff2233, emissiveMap: scanTex.tex, emissiveIntensity: 0.6,
    roughness: 0.15 });
  const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.03), scannerMat);
  scanner.position.set(-0.24, 0.98, -0.34); scanner.rotation.x = 0.28;
  scanner.name = 'selfscanner' + index; group.add(scanner);
  const cardReader = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.05),
    mats.black);
  cardReader.position.set(0.24, 1.16, -0.30); cardReader.rotation.x = -0.3;
  group.add(cardReader);
  const helpBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14),
    new THREE.MeshStandardMaterial({ color: 0xe30613, emissive: 0xe30613,
      emissiveIntensity: 0.5 }));
  helpBtn.rotation.x = Math.PI / 2 - 0.3;
  helpBtn.position.set(-0.56, 1.02, -0.34); group.add(helpBtn);
  // light tower: red/amber/green stack, lit segment = state
  const towerMats = [0xff4455, 0xffb020, 0x2eff7a].map(c =>
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.15 }));
  towerMats.forEach((m, i) => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.11, 12), m);
    seg.position.set(-0.58, 2.03 + i * 0.115, 0.34); group.add(seg);
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.001, 4, 4), towerMats[2]);
  lamp.name = 'selflamp' + index; group.add(lamp); // API parity placeholder
  // bag on the scale
  const bagGeo = new THREE.BoxGeometry(0.46, 0.52, 0.34, 1, 2, 1);
  bagGeo.translate(0, 0.26, 0);
  const bag = new THREE.Mesh(bagGeo,
    new THREE.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.85 }));
  bag.position.set(0.42, 0.89, 0.03); bag.scale.y = 0.25; bag.castShadow = true;
  bag.name = 'selfbag' + index; group.add(bag);

  const state = { open: true, help: false, scanFlash: 0, time: 0, uiKey: '' };
  function refreshUI() {
    const key = JSON.stringify(uiState);
    if (key === state.uiKey) return;
    state.uiKey = key; uiTex.redraw();
  }
  const handle = {
    group, source: 'procedural',
    parts: { screen: screenGroup, scanner, cardReader, helpBtn, bag, lamp },
    setOpen(open) { state.open = open; uiState.open = open; refreshUI(); },
    setHelp(on) { state.help = on; uiState.help = on; refreshUI(); },
    setScreen(lines, totalFt) {
      uiState.lines = lines || []; uiState.total = Math.round(totalFt || 0);
      refreshUI();
    },
    setBagFill(frac) { bag.scale.y = 0.25 + 0.75 * clamp(frac, 0, 1); },
    scanPulse() { state.scanFlash = 1; },
    update(dt) {
      state.time += dt;
      state.scanFlash = Math.max(0, state.scanFlash - dt * 3.2);
      scannerMat.emissiveIntensity = 0.6 + state.scanFlash * 2.6;
      const lit = !state.open ? 0 : state.help
        ? (Math.sin(state.time * 7) > 0 ? 1 : -1) : 2;
      towerMats.forEach((m, i) => m.emissiveIntensity = i === lit ? 2.0 : 0.15);
    },
    metrics() { let n = 0; group.traverse(o => { if (o.isMesh) n++; });
      return { meshes: n, source: handle.source }; },
    dispose() {
      group.traverse(o => { if (o.isMesh) { o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material])
          .forEach(m => { m.map?.dispose(); m.dispose(); }); } });
      group.clear();
    },
  };
  handle.setOpen(opts.open ?? true);
  return handle;
}

/* GLB checkout with procedural fallback. GLTFLoader is NOT in vendor/, so
 * the loader is injected: buildCheckoutAsync(THREE, { glbUrl, loader, index,
 * timeoutMs }) where loader.load(url, onLoad, onProgress, onError) matches
 * THREE.GLTFLoader. Returns a working procedural handle IMMEDIATELY (the
 * store never waits on a download); if the GLB loads, validates and fits,
 * it swaps in-place and re-applies open/screen/bag state. Any failure —
 * no loader, 404, parse error, timeout, degenerate bounds — keeps the
 * procedural model. handle.ready resolves to 'glb' | 'procedural'.
 * GLB authoring contract: metres, origin floor-centre of the 2.7x3.4
 * footprint, queue side -z, cashier +x; named nodes (any depth) bind the
 * live parts: scanner, lamp, bag, belt, screen, divider. Unnamed models
 * still swap in as static geometry with state applied where possible. */
export function buildCheckoutAsync(THREE, opts = {}) {
  const handle = (opts.self ? buildSelfCheckout : buildCheckout)(THREE, opts);
  const footprint = opts.self ? [1.5, 1.6] : [2.7, 3.4];
  handle.ready = new Promise(resolve => {
    if (!opts.glbUrl || !opts.loader?.load) return resolve('procedural');
    let settled = false;
    const done = src => { if (!settled) { settled = true; resolve(src); } };
    const timer = setTimeout(() => done('procedural'), opts.timeoutMs ?? 5000);
    try {
      opts.loader.load(opts.glbUrl, gltf => {
        clearTimeout(timer);
        try {
          const model = gltf.scene || gltf.scenes?.[0];
          if (!model) return done('procedural');
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          if (!(size.x > 0.2 && size.z > 0.2 && size.y > 0.5)) return done('procedural');
          const s = Math.min(footprint[0] / size.x, footprint[1] / size.z);
          model.scale.setScalar(s);
          const c = box.getCenter(new THREE.Vector3());
          model.position.set(-c.x * s, -box.min.y * s, -c.z * s);
          const named = {};
          model.traverse(o => {
            if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
            const n = (o.name || '').toLowerCase();
            for (const k of ['scanner', 'lamp', 'bag', 'belt', 'screen', 'divider'])
              if (n.includes(k) && !named[k]) named[k] = o;
          });
          // swap: hide procedural children, keep group transform/position
          for (const child of [...handle.group.children]) child.visible = false;
          handle.group.add(model);
          handle.source = 'glb';
          handle.parts = { ...handle.parts, ...named, glb: model };
          done('glb');
        } catch (e) { done('procedural'); }
      }, undefined, () => { clearTimeout(timer); done('procedural'); });
    } catch (e) { clearTimeout(timer); done('procedural'); }
  });
  return handle;
}

/* Whole checkout row placed at brain.js coordinates, with an update()
 * adapter for store3d.js's existing per-frame data:
 *   tills.update(dt, { scanFx, openTills, screens }) where screens[ti] =
 *   { lines:[{name,price}], total } (optional; derived from scanFx if
 *   absent). Self-checkouts mirror the last till's activity unless
 *   selfState[i]={running,lines,total,help,open} is supplied. */
export function buildCheckoutSet(THREE, opts = {}) {
  const tillsX = opts.tillsX || [-15, -10, -5, 0];
  const selfX = opts.selfX || [6, 8.6, 11.2];
  const group = new THREE.Group(); group.name = 'checkouts';
  const tills = tillsX.map((x, i) => {
    const h = buildCheckoutAsync(THREE, { ...opts, index: i,
      glbUrl: opts.glbUrl, loader: opts.loader,
      onScan: opts.onScan });
    h.group.position.set(x, 0, opts.tillZ ?? 11);
    group.add(h.group); return h;
  });
  const selfs = selfX.map((x, i) => {
    const h = buildCheckoutAsync(THREE, { ...opts, index: i, self: true,
      glbUrl: opts.selfGlbUrl, loader: opts.loader });
    h.group.position.set(x, 0, opts.selfZ ?? 11.4);
    group.add(h.group); return h;
  });
  let lastScanAt = tillsX.map(() => 0);
  return {
    group, tills, selfs,
    update(dt, st = {}) {
      const openTills = st.openTills ?? tills.length;
      tills.forEach((h, ti) => {
        const fx = st.scanFx?.[ti];
        if(st.heads){
          const head=st.heads[ti];
          h.setLocale(st.locale);
          h.setOpen(ti<openTills||!!head,ti>=openTills&&!!head);
          h.setHelp(!!st.help?.[ti]);
          h.setLiveService(head,fx);
          h.update(dt,{live:true,running:head?.checkoutPhase==='scanning'});
          return;
        }
        h.setOpen(ti < openTills);
        h.setHelp(!!st.help?.[ti]);
        const running = !!fx && performance.now() - fx.at < 4000 && ti < openTills;
        if (fx && fx.at !== lastScanAt[ti]) {
          lastScanAt[ti] = fx.at; h.scanPulse();
          h.setBagFill(fx.scanned / Math.max(1, fx.items));
          const scr = st.screens?.[ti];
          if (scr) h.setScreen(scr.lines, scr.total);
          else h.setScreen([{ name: 'Tétel ' + fx.scanned + '/' + fx.items,
            price: Math.round(fx.price) }],
            Math.round(fx.price * fx.scanned));
        }
        if (!fx) h.setBagFill(0);
        h.update(dt, { running });
      });
      selfs.forEach((h, i) => {
        const ss = st.selfState?.[i];
        h.setOpen(ss?.open ?? true);
        h.setHelp(!!ss?.help);
        if (ss?.lines) h.setScreen(ss.lines, ss.total);
        if (ss?.bagFill != null) h.setBagFill(ss.bagFill);
        if (ss?.scannedAt && ss.scannedAt !== h._lastScan) {
          h._lastScan = ss.scannedAt; h.scanPulse();
        }
        h.update(dt);
      });
    },
    metrics() {
      return { tills: tills.map(h => h.metrics()),
        selfs: selfs.map(h => h.metrics()),
        meshes: [...tills, ...selfs]
          .reduce((s, h) => s + h.metrics().meshes, 0) };
    },
    dispose() { [...tills, ...selfs].forEach(h => h.dispose()); group.clear(); },
  };
}
