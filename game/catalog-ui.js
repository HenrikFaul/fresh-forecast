/*
 * Fresh Forecast — katalógus UI modul (D sáv, önálló, integráció később)
 * =====================================================================
 * 200+ termék böngészése: keresés, kategória szűrő, rendezés
 * (ár / név / készlet / napi kereslet), termékkártyák képpel, árral,
 * készlettel és forecast mini adattal, termékválasztás callbackkel.
 *
 * INTEGRÁCIÓ (app.js / index.html tulajdonosa végzi, ez a modul nem
 * módosítja azokat):
 *   <script src="catalog-data.js"></script>
 *   <script src="catalog-ui.js"></script>
 *   <div id="catalog-root"></div>
 *   <script>
 *     window.FFCatalogUI.renderCatalog(document.getElementById('catalog-root'), {
 *       onSelect: function (product) { // elemzés: id, baseDemand,
 *         // elasticity, shelfLifeDays, price, stock, hero, parkside
 *       }
 *     });
 *   </script>
 * Opciók: { catalog, categories, onSelect, lang: 'hu'|'en',
 *           initialCategory, pageSize (alap: 60, "Továbbiak" gombbal bővül) }
 * A modul saját, .ffc- prefixű CSS-t injektál, a meglévő design tokenekre
 * épít (--blue, --navy, --yellow, --ink, --muted, --line, --radius,
 * --shadow-sm), fallback értékekkel, így önállóan is működik.
 * Visszatérés: { destroy(), setCategory(id), getState() }.
 */
(function (global) {
  'use strict';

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
    '.ffc-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}',
    '.ffc-tag{font-size:11.5px;font-weight:750;background:#eef4fb;color:var(--navy,#003b7a);border-radius:999px;padding:4px 9px}',
    '.ffc-tag.hero{background:var(--yellow,#fce300);color:var(--ink,#0a1f44)}',
    '.ffc-tag.parkside{background:#00594f;color:#fff}',
    '.ffc-tag.low{background:#fde8e9;color:#b00020}',
    '.ffc-more{display:block;margin:18px auto 4px;padding:12px 26px;border-radius:999px;border:1.5px solid #c4d9f2;background:#fff;font-weight:800;color:var(--navy,#003b7a);cursor:pointer}',
    '.ffc-empty{color:var(--muted,#5b6b82);font-weight:650;padding:28px 0;text-align:center}'
  ].join('\n');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtHUF(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' Ft'; }
  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  var SORTS = {
    'name-asc': function (a, b) { return a.name.localeCompare(b.name, 'hu'); },
    'price-asc': function (a, b) { return a.price - b.price; },
    'price-desc': function (a, b) { return b.price - a.price; },
    'stock-desc': function (a, b) { return b.stock - a.stock; },
    'stock-asc': function (a, b) { return a.stock - b.stock; },
    'demand-desc': function (a, b) { return b.baseDemand - a.baseDemand; }
  };

  function filterCatalog(catalog, state) {
    var q = norm(state.query);
    var out = catalog.filter(function (p) {
      if (state.category && state.category !== 'all' && p.category !== state.category) return false;
      if (state.category === 'hero' && !p.hero) return false;
      if (state.category === 'parkside' && !p.parkside) return false;
      if (!q) return true;
      return norm(p.name).indexOf(q) >= 0 || norm(p.nameEn).indexOf(q) >= 0 ||
             norm(p.id).indexOf(q) >= 0;
    });
    out.sort(SORTS[state.sort] || SORTS['name-asc']);
    return out;
  }

  function renderCatalog(container, opts) {
    opts = opts || {};
    var catalog = opts.catalog || global.FF_CATALOG || [];
    var categories = opts.categories || global.FF_CATEGORIES || [];
    var lang = opts.lang === 'en' ? 'en' : 'hu';
    var pageSize = opts.pageSize || 60;
    var state = { query: '', category: opts.initialCategory || 'all',
                  sort: 'name-asc', shown: pageSize, selectedId: null };
    var catName = {};
    categories.forEach(function (c) { catName[c.id] = lang === 'en' ? c.nameEn : c.name; });
    var counts = { all: catalog.length, hero: 0 };
    catalog.forEach(function (p) {
      counts[p.category] = (counts[p.category] || 0) + 1;
      if (p.hero) counts.hero++;
    });

    if (typeof document !== 'undefined' && !document.getElementById('ffc-style')) {
      var st = document.createElement('style');
      st.id = 'ffc-style'; st.textContent = CSS;
      document.head.appendChild(st);
    }

    var L = lang === 'en'
      ? { search: 'Search 200+ products…', all: 'All', hero: 'Hero SKUs',
          results: 'products', more: 'Show more', empty: 'No matching product.',
          stock: 'stock', perDay: '/day', shelf: 'shelf', days: 'd',
          sorts: [['name-asc','Name A–Z'],['price-asc','Price ↑'],['price-desc','Price ↓'],
                  ['stock-desc','Stock ↓'],['stock-asc','Stock ↑'],['demand-desc','Demand ↓']] }
      : { search: 'Keresés 200+ termék között…', all: 'Mind', hero: 'Hős SKU-k',
          results: 'termék', more: 'Továbbiak mutatása', empty: 'Nincs találat.',
          stock: 'készlet', perDay: '/nap', shelf: 'eltartható', days: 'nap',
          sorts: [['name-asc','Név A–Z'],['price-asc','Ár ↑'],['price-desc','Ár ↓'],
                  ['stock-desc','Készlet ↓'],['stock-asc','Készlet ↑'],['demand-desc','Kereslet ↓']] };

    function chip(id, label) {
      return '<button type="button" class="ffc-chip' + (state.category === id ? ' active' : '') +
        '" data-cat="' + esc(id) + '">' + esc(label) +
        '<span class="n">' + (counts[id] || 0) + '</span></button>';
    }
    function card(p) {
      var low = p.stock < p.baseDemand * 2;
      return '<button type="button" class="ffc-card' + (state.selectedId === p.id ? ' selected' : '') +
        '" data-id="' + esc(p.id) + '" aria-label="' + esc(p.name) + '">' +
        '<img loading="lazy" decoding="async" src="' + esc(p.image) + '?v=20261220e" alt="' + esc(p.name) + '">' +
        '<span class="ffc-body" style="display:block">' +
        '<span class="ffc-name" style="display:block">' + esc(lang === 'en' ? p.nameEn : p.name) + '</span>' +
        '<span class="ffc-cat" style="display:block">' + esc(catName[p.category] || p.category) + '</span>' +
        '<span class="ffc-price" style="display:block">' + fmtHUF(p.price) +
          ' <small>/ ' + esc(p.unit) + '</small></span>' +
        '<span class="ffc-meta" style="display:flex">' +
          (p.hero ? '<span class="ffc-tag hero">HERO</span>' : '') +
          (p.parkside ? '<span class="ffc-tag parkside">PARKSIDE</span>' : '') +
          '<span class="ffc-tag' + (low ? ' low' : '') + '">' + L.stock + ': ' + p.stock + '</span>' +
          '<span class="ffc-tag">≈' + Math.round(p.baseDemand) + L.perDay + '</span>' +
          '<span class="ffc-tag">ε ' + p.elasticity + '</span>' +
          '<span class="ffc-tag">' + L.shelf + ': ' + p.shelfLifeDays + ' ' + L.days + '</span>' +
        '</span></span></button>';
    }
    function draw() {
      var list = filterCatalog(catalog, state);
      var shown = list.slice(0, state.shown);
      container.innerHTML =
        '<div class="ffc">' +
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
        '<p class="ffc-count">' + list.length + ' ' + L.results + '</p>' +
        (list.length
          ? '<div class="ffc-grid">' + shown.map(card).join('') + '</div>'
          : '<p class="ffc-empty">' + esc(L.empty) + '</p>') +
        (list.length > state.shown
          ? '<button type="button" class="ffc-more">' + esc(L.more) +
            ' (' + (list.length - state.shown) + ')</button>' : '') +
        '</div>';
      container.querySelectorAll('.ffc-card img').forEach(function (img) {
        img.addEventListener('error', function () {
          if (img.dataset.retried) return; img.dataset.retried = '1';
          img.src = img.src.split('?')[0] + '?retry=' + Date.now();
        });
      });
      bind();
    }
    function bind() {
      var search = container.querySelector('.ffc-search');
      search.addEventListener('input', function () {
        state.query = search.value; state.shown = pageSize;
        var pos = search.selectionStart; draw();
        var s2 = container.querySelector('.ffc-search');
        s2.focus(); try { s2.setSelectionRange(pos, pos); } catch (e) {}
      });
      container.querySelector('.ffc-sort').addEventListener('change', function (e) {
        state.sort = e.target.value; state.shown = pageSize; draw();
      });
      container.querySelectorAll('.ffc-chip').forEach(function (el) {
        el.addEventListener('click', function () {
          state.category = el.getAttribute('data-cat'); state.shown = pageSize; draw();
        });
      });
      container.querySelectorAll('.ffc-card').forEach(function (el) {
        el.addEventListener('click', function () {
          var id = el.getAttribute('data-id');
          state.selectedId = id;
          container.querySelectorAll('.ffc-card').forEach(function (c) {
            c.classList.toggle('selected', c.getAttribute('data-id') === id);
          });
          var p = catalog.filter(function (x) { return x.id === id; })[0];
          if (p && typeof opts.onSelect === 'function') opts.onSelect(p);
        });
      });
      var more = container.querySelector('.ffc-more');
      if (more) more.addEventListener('click', function () { state.shown += pageSize; draw(); });
    }
    draw();
    return {
      destroy: function () { container.innerHTML = ''; },
      setCategory: function (id) { state.category = id; state.shown = pageSize; draw(); },
      getState: function () { return Object.assign({}, state); }
    };
  }

  var api = { renderCatalog: renderCatalog, filterCatalog: filterCatalog, fmtHUF: fmtHUF };
  global.FFCatalogUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
