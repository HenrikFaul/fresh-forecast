/*
 * Fresh Forecast — katalógus UI modul
 * =====================================================================
 * 501 termék böngészése: keresés, kategória szűrő, rendezés
 * (ár / név / készlet / napi kereslet), termékkártyák képpel, árral,
 * készlettel és forecast mini adattal, termékválasztás callbackkel.
 *
 * ÁRAK (elasticity.js / window.FF_PRICE — a Live Store-ral közös):
 *   - egységes árszint-csúszka (%): minden katalógusárat mozgat,
 *   - termékenkénti árszerkesztés minden kártyán (abszolút Ft; felülírja
 *     az árszintet az adott termékre, „egyedi ár” jelöléssel, visszaállítható),
 *   - kártyánként várható keresletváltozás a tudományos rugalmassági
 *     modellből (kategória- vs SKU-rugalmasság, referenciaár-aszimmetria,
 *     készletezés), forrásokkal a „Tudományos háttér” panelen.
 * Állapot localStorage-ban perzisztál (FF_PRICE), így a katalógusban
 * beállított árszint/árak a Live Store-ban is érvényesek.
 *
 * INTEGRÁCIÓ (app.js / index.html tulajdonosa végzi):
 *   <script src="catalog-data.js"></script>
 *   <script src="elasticity.js"></script>   <!-- FF_PRICE, catalog-ui ELŐTT -->
 *   <script src="catalog-ui.js"></script>
 *   <div id="catalog-root"></div>
 *   <script>
 *     window.FFCatalogUI.renderCatalog(document.getElementById('catalog-root'), {
 *       onSelect: function (product) { // id, baseDemand, elasticity,
 *         // shelfLifeDays, price (alapár), stock, hero, parkside;
 *         // tényleges ár: window.FF_PRICE.effectivePrice(product)
 *       }
 *     });
 *   </script>
 * Opciók: { catalog, categories, onSelect, lang: 'hu'|'en',
 *           initialCategory, pageSize (alap: 60), showPriceControls (alap: true) }
 * Visszatérés: { destroy(), setCategory(id), getState(), refreshPrices() }.
 */
(function (global) {
  'use strict';

  /* Fallback only if elasticity.js was not loaded: prices still render
   * and editing works in-memory, but nothing persists or links to the
   * Live Store. Integrator: load elasticity.js before this file. */
  if (!global.FF_PRICE) {
    var fb = { levelPct: 0, overrides: {}, __fallback: true, SOURCES: [],
      effectivePrice: function (p) {
        return fb.overrides[p.id] != null ? fb.overrides[p.id]
          : Math.max(1, Math.round(p.price * (1 + fb.levelPct / 100)));
      },
      priceChangePct: function (p) { return (fb.effectivePrice(p) / p.price - 1) * 100; },
      demandChangePct: function () { return 0; },
      productElasticity: function (p) { return p.elasticity || -0.6; },
      categoryElasticity: function () { return -0.6; },
      setLevelPct: function (v) { fb.levelPct = v; },
      setOverride: function (id, v) {
        if (v == null) delete fb.overrides[id]; else fb.overrides[id] = Math.round(v);
      },
      clearOverrides: function () { fb.overrides = {}; },
      reset: function () { fb.levelPct = 0; fb.overrides = {}; },
      onChange: function () { return function () {}; } };
    global.FF_PRICE = fb;
    if (typeof console !== 'undefined')
      console.warn('[FFCatalogUI] elasticity.js not loaded — FF_PRICE fallback (no persistence / Live Store link)');
  }
  function priceApi() { return global.FF_PRICE; }

  var CSS = [
    '.ffc{font-family:inherit;color:var(--ink,#0a1f44)}',
    '.ffc-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 14px}',
    '.ffc-search{flex:1 1 220px;padding:12px 16px;border:1.5px solid #c4d9f2;border-radius:999px;font-size:15px;background:#fff;color:var(--ink,#0a1f44)}',
    '.ffc-sort{padding:12px 14px;border:1.5px solid #c4d9f2;border-radius:999px;font-weight:700;background:#fff;color:var(--navy,#003b7a)}',
    '.ffc-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}',
    '.ffc-chip{border:1.5px solid #c9dcf3;background:#fff;color:var(--navy,#003b7a);font-weight:750;padding:8px 14px;border-radius:999px;cursor:pointer;font-size:14px}',
    '.ffc-chip.active{background:var(--navy,#003b7a);color:#fff;border-color:var(--navy,#003b7a)}',
    '.ffc-chip .n{opacity:.65;font-weight:600;margin-left:5px}',
    '.ffc-count{color:var(--muted,#5b6b82);font-weight:650;font-size:14px;margin:0 0 12px}',
    '.ffc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}',
    '@media(max-width:560px){.ffc-grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}}',
    '.ffc-card{background:var(--card,#fff);border:1px solid var(--line,#dbe6f3);border-radius:var(--radius,20px);box-shadow:var(--shadow-sm,0 6px 20px rgba(0,59,122,.10));overflow:hidden;cursor:pointer;text-align:left;padding:0;font:inherit;color:inherit;width:100%}',
    '.ffc-card:hover{border-color:#9ec2ea}',
    '.ffc-card.selected{outline:3px solid var(--yellow,#fce300);outline-offset:-3px}',
    '.ffc-card img{display:block;width:100%;aspect-ratio:1;object-fit:cover;background:#eef4fb}',
    '.ffc-body{padding:12px 14px 14px}',
    '.ffc-name{font-weight:800;line-height:1.25;min-height:2.5em}',
    '.ffc-cat{color:var(--muted,#5b6b82);font-size:12.5px;font-weight:700;margin-top:2px}',
    '.ffc-price{font-weight:950;font-size:19px;color:var(--navy,#003b7a);margin-top:8px}',
    '.ffc-price small{font-size:12.5px;color:var(--muted,#5b6b82);font-weight:700}',
    '.ffc-price .ffc-base{font-size:12.5px;color:var(--muted,#5b6b82);font-weight:700;text-decoration:line-through;margin-left:6px}',
    '.ffc-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}',
    '.ffc-tag{font-size:11.5px;font-weight:750;background:#eef4fb;color:var(--navy,#003b7a);border-radius:999px;padding:4px 9px}',
    '.ffc-tag.hero{background:var(--yellow,#fce300);color:var(--ink,#0a1f44)}',
    '.ffc-tag.parkside{background:#00594f;color:#fff}',
    '.ffc-tag.low{background:#fde8e9;color:#b00020}',
    '.ffc-tag.custom{background:#fff3cd;color:#7a5b00}',
    '.ffc-tag.demand-up{background:#e2f4e5;color:#146c2e}',
    '.ffc-tag.demand-down{background:#fde8e9;color:#b00020}',
    '.ffc-edit{display:flex;gap:6px;align-items:center;margin-top:10px}',
    '.ffc-edit label{font-size:11.5px;font-weight:750;color:var(--muted,#5b6b82)}',
    '.ffc-edit input{width:92px;padding:7px 9px;border:1.5px solid #c4d9f2;border-radius:10px;font:inherit;font-weight:800;font-size:14px;color:var(--navy,#003b7a)}',
    '.ffc-edit button{border:1.5px solid #c9dcf3;background:#fff;border-radius:999px;padding:6px 10px;font-weight:800;cursor:pointer;color:var(--navy,#003b7a);font-size:12px}',
    '.ffc-level{display:flex;flex-wrap:wrap;gap:12px;align-items:center;background:#eef4fb;border:1px solid var(--line,#dbe6f3);border-radius:16px;padding:12px 16px;margin:0 0 14px}',
    '.ffc-level label{font-weight:850;color:var(--navy,#003b7a);font-size:14px}',
    '.ffc-level input[type=range]{flex:1 1 180px;accent-color:var(--navy,#003b7a)}',
    '.ffc-level .ffc-level-val{font-weight:950;font-size:18px;color:var(--navy,#003b7a);min-width:64px;text-align:right}',
    '.ffc-level .ffc-level-note{flex:1 1 100%;font-size:12.5px;color:var(--muted,#5b6b82);font-weight:650}',
    '.ffc-level button{border:1.5px solid #c9dcf3;background:#fff;border-radius:999px;padding:7px 13px;font-weight:800;cursor:pointer;color:var(--navy,#003b7a)}',
    '.ffc-science{margin:0 0 14px;border:1px solid var(--line,#dbe6f3);border-radius:16px;padding:10px 16px;background:var(--card,#fff)}',
    '.ffc-science summary{font-weight:850;color:var(--navy,#003b7a);cursor:pointer}',
    '.ffc-science p,.ffc-science li{font-size:13px;line-height:1.55;color:var(--ink,#0a1f44)}',
    '.ffc-science table{border-collapse:collapse;font-size:12.5px;margin:8px 0}',
    '.ffc-science th,.ffc-science td{border:1px solid var(--line,#dbe6f3);padding:4px 9px;text-align:left}',
    '.ffc-more{display:block;margin:18px auto 4px;padding:12px 26px;border-radius:999px;border:1.5px solid #c4d9f2;background:#fff;font-weight:800;color:var(--navy,#003b7a);cursor:pointer}',
    '.ffc-empty{color:var(--muted,#5b6b82);font-weight:650;padding:28px 0;text-align:center}'
  ].join('\n');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtHUF(n) { return global.FFL10n ? global.FFL10n.currency(Number(n), 'HUF') : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Ft'; }
  function fmtPct(v, digits) {
    var d = digits == null ? 1 : digits;
    var localized = global.FFL10n ? global.FFL10n.number(v, {minimumFractionDigits:d, maximumFractionDigits:d}) : v.toFixed(d);
    return (v > 0 ? '+' : '') + localized + '%';
  }
  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function displayName(p, locale) {
    if (locale === 'de' && global.FF_PRODUCT_DE && global.FF_PRODUCT_DE[p.id]) return global.FF_PRODUCT_DE[p.id];
    return (locale === 'hu' ? p.name : p.nameEn) || p.name || p.id;
  }
  var unitNames = {
    doboz:['box','Packung'], db:['pc','Stück'], csomag:['pack','Packung'],
    zsák:['bag','Sack'], üveg:['bottle','Flasche'], tekercs:['roll','Rolle'],
    pár:['pair','Paar'], készlet:['set','Set'], garnitúra:['set','Garnitur'],
    palack:['bottle','Flasche']
  };
  function displayUnit(unit, locale) {
    var match = /^(\d+ )?(.*)$/.exec(unit || '');
    if (locale === 'hu' || !match || !unitNames[match[2]]) return unit;
    return (match[1] || '') + unitNames[match[2]][locale === 'de' ? 1 : 0];
  }

  var SORTS = {
    'name-asc': function (a, b) { return a.name.localeCompare(b.name, 'hu'); },
    'price-asc': function (a, b) { return priceApi().effectivePrice(a) - priceApi().effectivePrice(b); },
    'price-desc': function (a, b) { return priceApi().effectivePrice(b) - priceApi().effectivePrice(a); },
    'stock-desc': function (a, b) { return b.stock - a.stock; },
    'stock-asc': function (a, b) { return a.stock - b.stock; },
    'demand-desc': function (a, b) { return b.baseDemand - a.baseDemand; }
  };

  function filterCatalog(catalog, state) {
    var q = norm(state.query);
    var out = catalog.filter(function (p) {
      if (state.category && !['all','hero','parkside'].includes(state.category) && p.category !== state.category) return false;
      if (state.category === 'hero' && !p.hero) return false;
      if (state.category === 'parkside' && !p.parkside) return false;
      if (!q) return true;
      return norm(p.name).indexOf(q) >= 0 || norm(p.nameEn).indexOf(q) >= 0 ||
             norm(p.id).indexOf(q) >= 0 || norm(displayName(p,'de')).indexOf(q) >= 0;
    });
    var locale = state.locale || 'hu';
    var collator = new Intl.Collator(locale, {numeric:true, sensitivity:'base'});
    out.sort(state.sort === 'name-asc' || !SORTS[state.sort]
      ? function(a,b) { return collator.compare(displayName(a,locale),displayName(b,locale)); }
      : SORTS[state.sort]);
    return out;
  }

  function renderCatalog(container, opts) {
    opts = opts || {};
    var catalog = opts.catalog || global.FF_CATALOG || [];
    var categories = opts.categories || global.FF_CATEGORIES || [];
    var lang = global.FFL10n || opts.lang === 'en' ? 'en' : 'hu';
    function locale() { return global.FFL10n ? global.FFL10n.locale : lang; }
    var pageSize = opts.pageSize || 60;
    var showPriceControls = opts.showPriceControls !== false;
    var state = { query: '', category: opts.initialCategory || 'all',
                  sort: 'name-asc', shown: pageSize, selectedId: opts.selectedId || null };
    var catName = {};
    categories.forEach(function (c) { catName[c.id] = lang === 'en' ? c.nameEn : c.name; });
    var counts = { all: catalog.length, hero: 0 };
    catalog.forEach(function (p) {
      counts[p.category] = (counts[p.category] || 0) + 1;
      if (p.hero) counts.hero++;
    });
    var byId = {};
    catalog.forEach(function (p) { byId[p.id] = p; });

    if (typeof document !== 'undefined' && !document.getElementById('ffc-style')) {
      var st = document.createElement('style');
      st.id = 'ffc-style'; st.textContent = CSS;
      document.head.appendChild(st);
    }

    var L = lang === 'en'
      ? { search: 'Search 501 products…', all: 'All', hero: 'Hero SKUs',
          results: 'products', more: 'Show more', empty: 'No matching product.',
          stock: 'stock', perDay: '/day', shelf: 'shelf', days: 'd',
          level: 'Store price level (all catalogue prices)',
          levelNote: 'Applies to every catalogue price below and to the Live Store. Per-product prices edited on a card override the level for that product.',
          resetPrices: 'Reset prices', custom: 'custom price', editPrice: 'Price Ft',
          resetOne: 'Reset', demand: 'expected demand',
          science: 'Price elasticity — scientific background & sources',
          sorts: [['name-asc','Name A–Z'],['price-asc','Price ↑'],['price-desc','Price ↓'],
                  ['stock-desc','Stock ↓'],['stock-asc','Stock ↑'],['demand-desc','Demand ↓']] }
      : { search: 'Keresés 501 termék között…', all: 'Mind', hero: 'Hős SKU-k',
          results: 'termék', more: 'Továbbiak mutatása', empty: 'Nincs találat.',
          stock: 'készlet', perDay: '/nap', shelf: 'eltartható', days: 'nap',
          level: 'Bolti árszint (minden katalógusárra)',
          levelNote: 'Minden alábbi katalógusárra és a Live Store-ra is érvényes. A kártyán szerkesztett termékár az adott termékre felülírja az árszintet.',
          resetPrices: 'Árak visszaállítása', custom: 'egyedi ár', editPrice: 'Ár Ft',
          resetOne: 'Vissza', demand: 'várható kereslet',
          science: 'Árrugalmasság — tudományos háttér és források',
          sorts: [['name-asc','Név A–Z'],['price-asc','Ár ↑'],['price-desc','Ár ↓'],
                  ['stock-desc','Készlet ↓'],['stock-asc','Készlet ↑'],['demand-desc','Kereslet ↓']] };

    function chip(id, label) {
      return '<button type="button" class="ffc-chip' + (state.category === id ? ' active' : '') +
        '" data-cat="' + esc(id) + '" aria-pressed="' + String(state.category === id) + '">' + esc(label) +
        '<span class="n">' + (counts[id] || 0) + '</span></button>';
    }
    /* Demand badge: uniform level -> category scope (whole store moves);
     * custom per-product price -> product scope (switching included). */
    function demandBadge(p) {
      var api = priceApi();
      var pct = api.priceChangePct(p);
      if (Math.abs(pct) < 0.05) return '';
      var custom = api.overrides[p.id] != null;
      var d = api.demandChangePct(p, pct, { scope: custom ? 'product' : 'store' });
      var cls = d >= 0 ? 'demand-up' : 'demand-down';
      return '<span class="ffc-tag ' + cls + '" data-demand-for="' + esc(p.id) + '">' +
        L.demand + ' ' + fmtPct(d) + '</span>';
    }
    function priceHtml(p) {
      var api = priceApi();
      var eff = api.effectivePrice(p);
      var changed = Math.abs(eff - p.price) >= 1;
      return fmtHUF(eff) + ' <small translate="no">/ ' + esc(displayUnit(p.unit,locale())) + '</small>' +
        (changed ? '<span class="ffc-base">' + fmtHUF(p.price) + '</span>' : '');
    }
    function card(p) {
      var api = priceApi();
      var low = p.stock < p.baseDemand * 2;
      var custom = api.overrides[p.id] != null;
      var name = esc(displayName(p,locale()));
      return '<div class="ffc-card' + (state.selectedId === p.id ? ' selected' : '') +
        '" data-id="' + esc(p.id) + '" role="button" tabindex="0" aria-label="' + name + '">' +
        '<img loading="lazy" decoding="async" src="' + esc(p.image) + '?v=20261220k" alt="' + name + '">' +
        '<span class="ffc-body" style="display:block">' +
        '<span class="ffc-name" style="display:block" translate="no">' + name + '</span>' +
        '<span class="ffc-cat" style="display:block">' + esc(catName[p.category] || p.category) + '</span>' +
        '<span class="ffc-price" style="display:block" data-price-for="' + esc(p.id) + '">' +
          priceHtml(p) + '</span>' +
        '<span class="ffc-meta" style="display:flex" data-meta-for="' + esc(p.id) + '">' +
          (p.hero ? '<span class="ffc-tag hero">HERO</span>' : '') +
          (p.parkside ? '<span class="ffc-tag parkside">PARKSIDE</span>' : '') +
          (custom ? '<span class="ffc-tag custom">' + L.custom + '</span>' : '') +
          '<span class="ffc-tag' + (low ? ' low' : '') + '">' + L.stock + ': ' + p.stock + '</span>' +
          '<span class="ffc-tag">≈' + Math.round(p.baseDemand) + L.perDay + '</span>' +
          '<span class="ffc-tag" title="SKU elasticity (switching incl.) / category elasticity">ε ' +
            api.productElasticity(p).toFixed(2) + ' / ' +
            api.categoryElasticity(p.category).toFixed(2) + '</span>' +
          '<span class="ffc-tag">' + L.shelf + ': ' + p.shelfLifeDays + ' ' + L.days + '</span>' +
          demandBadge(p) +
        '</span>' +
        (showPriceControls
          ? '<span class="ffc-edit" style="display:flex">' +
            '<label for="ffc-price-' + esc(p.id) + '">' + L.editPrice + '</label>' +
            '<input id="ffc-price-' + esc(p.id) + '" type="number" min="1" step="1" ' +
              'data-edit-for="' + esc(p.id) + '" value="' + api.effectivePrice(p) + '" ' +
              'aria-label="' + name + ' ' + L.editPrice + '">' +
            (custom
              ? '<button type="button" data-reset-for="' + esc(p.id) + '">' + L.resetOne + '</button>'
              : '') +
            '</span>'
          : '') +
        '</span></div>';
    }
    function levelSummary() {
      var api = priceApi();
      var lvl = api.levelPct;
      if (!lvl && !Object.keys(api.overrides).length) return '';
      /* demand-weighted expected change across the whole catalogue */
      var wSum = 0, dSum = 0;
      catalog.forEach(function (p) {
        var pct = api.priceChangePct(p);
        var scope = api.overrides[p.id] != null ? 'product' : 'store';
        dSum += p.baseDemand * api.demandChangePct(p, pct, { scope: scope });
        wSum += p.baseDemand;
      });
      var foot = typeof api.footfallChangePct === 'function'
        ? api.footfallChangePct(lvl, false) : 0;
      return (lang === 'en'
        ? 'Expected catalogue demand ' + fmtPct(wSum ? dSum / wSum : 0) +
          ' · footfall ' + fmtPct(foot) + ' at this price level.'
        : 'Várható katalóguskereslet ' + fmtPct(wSum ? dSum / wSum : 0) +
          ' · vásárlószám (footfall) ' + fmtPct(foot) + ' ezen az árszinten.');
    }
    function scienceHtml() {
      var api = priceApi();
      if (!api.SOURCES || !api.SOURCES.length) return '';
      var rows = categories.map(function (c) {
        var e = api.categoryElasticity(c.id);
        var d10 = typeof api.categoryDemandChangePct === 'function'
          ? api.categoryDemandChangePct(c.id, 10) : 0;
        return '<tr><td>' + esc(lang === 'en' ? c.nameEn : c.name) + '</td><td>ε ' +
          e.toFixed(2) + '</td><td>' + fmtPct(d10) + '</td></tr>';
      }).join('');
      var intro = lang === 'en'
        ? '<p>Category demand for food is inelastic (|ε|&lt;1): staples barely move, ' +
          'discretionary lines (drinks, frozen, non-food, Parkside DIY) move most. ' +
          'A single product priced against unchanged substitutes is far more elastic ' +
          '(brand switching, SKU ε on each card). Price rises hurt more than equal ' +
          'cuts help (reference-price loss aversion, moderated ×1.25/×0.85); cuts on ' +
          'storable lines partly stockpile future purchases, so promo lift is ' +
          'followed by a dip and the long-run effect is ≈0.</p>'
        : '<p>Az élelmiszer-kategóriák kereslete rugalmatlan (|ε|&lt;1): az alapélelmiszerek ' +
          'alig mozdulnak, a diszkrecionális sorok (ital, fagyasztott, non-food, Parkside) ' +
          'mozdulnak legjobban. Egyetlen termék ára a változatlan helyettesítőkkel szemben ' +
          'jóval rugalmasabb (márkaváltás — SKU ε minden kártyán). Az áremelés jobban fáj, ' +
          'mint amennyit az ugyanakkora árcsökkentés segít (referenciaár-veszteségkerülés, ' +
          'mérsékelve ×1,25/×0,85); a tárolható termékek akciója részben készletezés, ezért ' +
          'az akciós ugrást visszaesés követi, hosszú távú hatás ≈0.</p>';
      return '<details class="ffc-science"><summary>' + esc(L.science) + '</summary>' +
        intro +
        '<table><thead><tr><th>' + (lang === 'en' ? 'Category' : 'Kategória') +
        '</th><th>ε</th><th>' + (lang === 'en' ? 'Demand at +10% price' : 'Kereslet +10% árnál') +
        '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<ul>' + api.SOURCES.map(function (s) {
          return '<li>' + esc(s.cite) + ' — <a href="' + esc(s.url) +
            '" target="_blank" rel="noopener">' + esc(s.url) + '</a></li>';
        }).join('') + '</ul></details>';
    }
    function products() {
      return filterCatalog(catalog, Object.assign({}, state, {locale:locale()}));
    }
    function resultsHtml(list) {
      var shown = list.slice(0, state.shown);
      return '<p class="ffc-count">' + list.length + ' ' + L.results + '</p>' +
        (list.length
          ? '<div class="ffc-grid">' + shown.map(card).join('') + '</div>'
          : '<p class="ffc-empty">' + esc(L.empty) + '</p>') +
        (list.length > state.shown
          ? '<button type="button" class="ffc-more">' + esc(L.more) +
            ' (' + (list.length - state.shown) + ')</button>' : '');
    }
    function focusKey(el) {
      if (!el || !container.contains || !container.contains(el)) return null;
      if (el.id) return {attr:'id',value:el.id};
      for (var attr of ['data-id','data-cat','data-reset-for','data-edit-for','data-reset-prices']) {
        if (el.hasAttribute(attr)) return {attr:attr,value:el.getAttribute(attr)};
      }
      for (var cl of ['ffc-search','ffc-sort','ffc-more']) if (el.classList.contains(cl)) return {cls:cl};
      return el.matches('.ffc-science summary') ? {selector:'.ffc-science summary'} : null;
    }
    function restoreFocus(key) {
      if (!key) return;
      var el = key.attr
        ? Array.from(container.querySelectorAll('[' + key.attr + ']')).find(function (node) {
          return node.getAttribute(key.attr) === key.value;
        })
        : container.querySelector(key.cls ? '.' + key.cls : key.selector);
      if (el) el.focus({preventScroll:true});
    }
    function draw() {
      var api = priceApi(), science = container.querySelector('.ffc-science[open]');
      var rangeBounds = api.PARAMS || {levelMinPct:-50,levelMaxPct:50};
      var focus = focusKey(typeof document !== 'undefined' ? document.activeElement : null);
      container.innerHTML =
        '<div class="ffc">' +
        (showPriceControls
          ? '<div class="ffc-level">' +
            '<label for="ffc-level-range">' + esc(L.level) + '</label>' +
            '<input id="ffc-level-range" type="range" min="' + rangeBounds.levelMinPct + '" max="' + rangeBounds.levelMaxPct + '" step="0.1" value="' +
              api.levelPct + '" aria-label="' + esc(L.level) + '">' +
            '<span class="ffc-level-val" data-level-val>' + fmtPct(api.levelPct, Number.isInteger(api.levelPct) ? 0 : 1) + '</span>' +
            '<button type="button" data-reset-prices>' + esc(L.resetPrices) + '</button>' +
            '<span class="ffc-level-note">' + esc(L.levelNote) +
              ' <b data-level-summary>' + esc(levelSummary()) + '</b></span>' +
            '</div>' + scienceHtml()
          : '') +
        '<div class="ffc-toolbar">' +
          '<input class="ffc-search" type="search" placeholder="' + esc(L.search) +
            '" value="' + esc(state.query) + '" aria-label="' + esc(L.search) + '">' +
          '<select class="ffc-sort" aria-label="sort">' +
            L.sorts.map(function (s) {
              return '<option value="' + s[0] + '"' + (state.sort === s[0] ? ' selected' : '') +
                '>' + esc(s[1]) + '</option>';
            }).join('') + '</select></div>' +
        '<div class="ffc-chips">' + chip('all', L.all) + chip('hero', L.hero) +
          categories.map(function (c) { return chip(c.id, lang === 'en' ? c.nameEn : c.name); }).join('') +
        '</div>' +
        '<div class="ffc-results">' + resultsHtml(products()) + '</div></div>';
      if (science && container.querySelector('.ffc-science')) container.querySelector('.ffc-science').open = true;
      bind();
      bindResults();
      restoreFocus(focus);
    }
    function drawResults(keepFocus) {
      var result = container.querySelector('.ffc-results');
      if (!result) return draw();
      var key = keepFocus && focusKey(document.activeElement);
      result.innerHTML = resultsHtml(products());
      bindResults();
      restoreFocus(key);
    }
    var orderQueued = false, rangeBusy = false;
    function sortPriceChanges() {
      if (orderQueued || rangeBusy || !/^price-/.test(state.sort) || typeof global.requestAnimationFrame !== 'function') return;
      orderQueued = true;
      global.requestAnimationFrame(function () {
        orderQueued = false;
        if (!container.isConnected || rangeBusy || !/^price-/.test(state.sort)) return;
        var actual = Array.from(container.querySelectorAll('.ffc-card')).map(function (node) {
          return node.getAttribute('data-id');
        });
        var desired = products().slice(0,state.shown).map(function (p) {return p.id;});
        if (actual.some(function (id,i) {return id !== desired[i];}) || actual.length !== desired.length) drawResults(true);
      });
    }
    function bindResults() {
      container.querySelectorAll('.ffc-card img').forEach(function (img) {
        img.addEventListener('error', function () {
          if (img.dataset.retried) return; img.dataset.retried = '1';
          img.src = img.src.split('?')[0] + '?retry=' + Date.now();
        });
      });
      container.querySelectorAll('.ffc-card').forEach(function (el) {
        el.addEventListener('click', function (e) {
          if (e.target.closest('.ffc-edit')) return; /* editing ≠ selecting */
          selectCard(el);
        });
        el.addEventListener('keydown', function (e) {
          if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.ffc-edit')) {
            e.preventDefault(); selectCard(el);
          }
        });
      });
      var more = container.querySelector('.ffc-more');
      if (more) more.addEventListener('click', function () {
        var before = state.shown;
        state.shown += pageSize; drawResults(false);
        var next = container.querySelectorAll('.ffc-card')[before];
        if (next) next.focus({preventScroll:true});
      });
    }
    /* Update visible prices/badges in place (slider drag must not lose
     * focus or scroll position to a full redraw). */
    function refreshPrices() {
      var api = priceApi();
      var val = container.querySelector('[data-level-val]');
      if (val) val.textContent = fmtPct(api.levelPct, Number.isInteger(api.levelPct) ? 0 : 1);
      var range = container.querySelector('#ffc-level-range');
      if (range && Number(range.value) !== api.levelPct) range.value = api.levelPct;
      var summary = container.querySelector('[data-level-summary]');
      if (summary) summary.textContent = levelSummary();
      container.querySelectorAll('[data-price-for]').forEach(function (el) {
        var p = byId[el.getAttribute('data-price-for')];
        if (p) el.innerHTML = priceHtml(p);
      });
      container.querySelectorAll('[data-edit-for]').forEach(function (input) {
        var p = byId[input.getAttribute('data-edit-for')];
        if (p && document.activeElement !== input)
          input.value = api.effectivePrice(p);
        if (!p) return;
        var btn = input.nextElementSibling, custom = api.overrides[p.id] != null;
        if (custom && !btn) {
          input.insertAdjacentHTML('afterend','<button type="button" data-reset-for="' + esc(p.id) + '">' + esc(L.resetOne) + '</button>');
        } else if (!custom && btn) btn.remove();
      });
      container.querySelectorAll('[data-meta-for]').forEach(function (meta) {
        var p = byId[meta.getAttribute('data-meta-for')];
        if (!p) return;
        var custom = meta.querySelector('.ffc-tag.custom');
        if (api.overrides[p.id] != null && !custom) {
          meta.insertAdjacentHTML('afterbegin','<span class="ffc-tag custom">' + esc(L.custom) + '</span>');
        } else if (api.overrides[p.id] == null && custom) custom.remove();
        var old = meta.querySelector('[data-demand-for]');
        if (old) old.remove();
        var badge = demandBadge(p);
        if (badge) meta.insertAdjacentHTML('beforeend', badge);
      });
    }
    function selectCard(el) {
      var id = el.getAttribute('data-id');
      state.selectedId = id;
      container.querySelectorAll('.ffc-card').forEach(function (c) {
        c.classList.toggle('selected', c.getAttribute('data-id') === id);
      });
      var p = byId[id];
      if (p && typeof opts.onSelect === 'function') opts.onSelect(p);
    }
    function bind() {
      var search = container.querySelector('.ffc-search');
      var updateSearch = function () {
        if (state.query === search.value) return;
        state.query = search.value; state.shown = pageSize; drawResults(false);
      };
      search.addEventListener('input', function (e) { if (!e.isComposing) updateSearch(); });
      search.addEventListener('compositionend', updateSearch);
      container.querySelector('.ffc-sort').addEventListener('change', function (e) {
        state.sort = e.target.value; state.shown = pageSize; drawResults(false);
      });
      container.querySelectorAll('.ffc-chip').forEach(function (el) {
        el.addEventListener('click', function () {
          setCategory(el.getAttribute('data-cat'));
        });
      });
      var range = container.querySelector('#ffc-level-range');
      if (range) {
        range.addEventListener('input', function () {
          rangeBusy = true;
          priceApi().setLevelPct(Number(range.value));
          if (priceApi().__fallback) refreshPrices();
        });
        var settleRange = function () { rangeBusy = false; sortPriceChanges(); };
        range.addEventListener('change', settleRange);
        range.addEventListener('blur', settleRange);
        range.addEventListener('pointercancel', settleRange);
      }
      var resetBtn = container.querySelector('[data-reset-prices]');
      if (resetBtn) resetBtn.addEventListener('click', function () {
        priceApi().reset();
        if (priceApi().__fallback) { refreshPrices(); sortPriceChanges(); }
      });
      // Delegate result editors, so replacing just the results keeps search,
      // sort and focus stable and never installs a competing handler.
      if (container.addEventListener && !priceControlsBound) {
        priceControlsBound = true;
        container.addEventListener('change', handlePriceChange);
        container.addEventListener('click', handlePriceReset);
      }
    }
    var priceControlsBound = false;
    function handlePriceChange(event) {
      var input = event.target;
      if (!input.matches('[data-edit-for]')) return;
      var id = input.getAttribute('data-edit-for'), p = byId[id], v = Number(input.value);
      if (!p) return;
      var api = priceApi();
      if (!Number.isFinite(v) || v <= 0) { input.value = api.effectivePrice(p); return; }
      var levelPrice = Math.max(1, Math.round(p.price * (1 + api.levelPct / 100)));
      api.setOverride(id, Math.round(v) === levelPrice ? null : v);
      input.value = api.effectivePrice(p);
      if (api.__fallback) { refreshPrices(); sortPriceChanges(); }
    }
    function handlePriceReset(event) {
      var btn=event.target.closest('[data-reset-for]');
      if (!btn || !container.contains(btn)) return;
      var input=btn.previousElementSibling;
      if (input) input.focus({preventScroll:true});
      var api=priceApi(), id=btn.getAttribute('data-reset-for');
      api.setOverride(id,null);
      if (input && byId[id]) input.value=api.effectivePrice(byId[id]);
      if (api.__fallback) { refreshPrices(); sortPriceChanges(); }
    }
    function setCategory(id) {
      state.category=id; state.shown=pageSize;
      container.querySelectorAll('.ffc-chip').forEach(function (el) {
        var active=el.getAttribute('data-cat')===id;
        el.classList.toggle('active',active);
        el.setAttribute('aria-pressed',String(active));
      });
      drawResults(false);
    }
    draw();
    /* External price changes (Live Store slider, another catalogue
     * instance) update visible prices without a full redraw. */
    var unsubscribe = priceApi().onChange(function (snap) {
      if (container.isConnected && snap) { refreshPrices(); sortPriceChanges(); }
    });
    function localeChanged() {
      if (!container.isConnected) { unsubscribe(); document.removeEventListener('ff:locale',localeChanged); return; }
      draw();
    }
    if (global.FFL10n && typeof document !== 'undefined' && document.addEventListener) document.addEventListener('ff:locale',localeChanged);
    return {
      destroy: function () {
        unsubscribe();
        if (priceControlsBound) {
          container.removeEventListener('change', handlePriceChange);
          container.removeEventListener('click', handlePriceReset);
        }
        if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('ff:locale',localeChanged);
        container.innerHTML = '';
      },
      setCategory: setCategory,
      getState: function () { return Object.assign({}, state); },
      refreshPrices: refreshPrices
    };
  }

  var api = { renderCatalog: renderCatalog, filterCatalog: filterCatalog, fmtHUF: fmtHUF,
    displayName: displayName, displayUnit: displayUnit };
  global.FFCatalogUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
