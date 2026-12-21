/* Fresh Forecast presentation locale. Keep model inputs, IDs and exports stable. */
(function () {
  'use strict';
  const locales = Object.freeze({en:'en-GB',hu:'hu-HU',de:'de-DE'});
  const storageKey = 'ff-presentation-language';
  const valid = value => Object.prototype.hasOwnProperty.call(locales,value);
  function initial() {
    const url = new URL(location.href).searchParams.get('lang');
    if (valid(url)) return url;
    try { const saved = localStorage.getItem(storageKey); if (valid(saved)) return saved; } catch (_) {}
    const preferred = (navigator.languages || [navigator.language]).map(s=>String(s).toLowerCase().split('-')[0]).find(valid);
    return preferred || 'en';
  }
  let locale = initial();
  document.documentElement.lang = locale;
  const entries = new Map(), patterns = [], formatters = new Map();
  const nodes = new WeakMap(), attributes = new WeakMap();
  const skip = 'script,style,pre,code,kbd,samp,noscript,[translate="no"],[data-ff-localized],[contenteditable="true"]';
  const attrs = ['title','aria-label','alt','placeholder','content'];
  const normalize = s => String(s).replace(/\s+/gu,' ').trim();
  function add(data) {
    for (const [source, translations] of Object.entries(data)) entries.set(normalize(source),translations);
  }
  function pattern(data) { for(const [rx,hu,de,en] of data) patterns.push([new RegExp(rx,'u'),{hu,de,en}]); }
  function t(value, language = locale) {
    const s = String(value ?? ''), key = normalize(s);
    if (!key || !valid(language)) return s;
    let translated = entries.get(key)?.[language];
    if (translated == null && (language !== 'en' || /[áéíóöőúüű]/iu.test(key)) && /\p{L}/u.test(key)) {
      for (const [rx, versions] of patterns) {
        if (versions[language] != null && rx.test(key)) {
          translated = key.replace(rx, versions[language]); break;
        }
      }
    }
    if (translated == null) {
      // Only whole numeric labels are handled here. Technical values,
      // IDs, signed JSX-free attributes, model payloads and references are not rewritten.
      const currencyMatch = /^(Ft |€|HUF )([−-]?\d+(?:[ ,]\d{3})*(?:\.\d+)?)(\/min)?$/u.exec(key);
      const numberMatch = /^([+−-]?(?:\d{1,3}(?: \d{3})+|\d+)(?:\.\d+)?)([%×])?$/u.exec(key);
      if (currencyMatch) {
        const digits = currencyMatch[2];
        translated = formatNumber(language, Number(digits.replace(/[ ,]/gu,'').replace('−','-')),{
          style:'currency',currency:currencyMatch[1]==='€'?'EUR':'HUF',
          minimumFractionDigits:(digits.split('.')[1]||'').length,
          maximumFractionDigits:(digits.split('.')[1]||'').length
        }) +
        (currencyMatch[3]?({hu:'/perc',de:'/Min.',en:'/min'})[language]:'');
      } else if (numberMatch && (numberMatch[2] || numberMatch[1].includes(' ') || numberMatch[1].includes('.'))) {
        const digits = numberMatch[1], sign=/^[+−-]/u.exec(digits)?.[0] || '';
        const decimals=(digits.split('.')[1]||'').length;
        translated=sign+formatNumber(language,Number(digits.replace(/^[+−-]/u,'').replace(/ /gu,'')),{minimumFractionDigits:decimals,maximumFractionDigits:decimals})+
          (numberMatch[2]==='%'&&language==='de'?'\u00a0%':numberMatch[2]||'');
      }
    }
    return translated == null ? s : s.match(/^\s*/u)[0]+translated+s.match(/\s*$/u)[0];
  }
  function formatNumber(language, value, options) {
    const id = language+JSON.stringify(options);
    if (!formatters.has(id)) formatters.set(id,new Intl.NumberFormat(locales[language],options));
    return formatters.get(id).format(value);
  }
  function number(value, options = {}) { return formatNumber(locale,value,options); }
  function currency(value, code, decimals = 0) {
    return number(value,{style:'currency',currency:code,minimumFractionDigits:decimals,maximumFractionDigits:decimals});
  }
  function processText(node) {
    const parent = node.parentElement;
    if (!parent || parent.tagName==='TEXTAREA' || parent.closest(skip)) return;
    const value = node.data, prev = nodes.get(node);
    const raw = prev && value === prev.paint ? prev.raw : value;
    if (!raw.trim()) return;
    const paint = t(raw);
    if (raw !== paint || prev) nodes.set(node,{raw,paint});
    if (value !== paint) node.data = paint;
  }
  function processAttrs(el, only) {
    if (el.closest(skip)) return;
    let states = attributes.get(el);
    for (const attr of only ? [only] : attrs) {
      if (attr === 'content' && !el.matches('meta[name=description],meta[property="og:title"],meta[property="og:description"]')) continue;
      const value = el.getAttribute(attr); if (!value) continue;
      const prev = states?.[attr], raw = prev && value === prev.paint ? prev.raw : value;
      const paint = t(raw);
      if (raw !== paint || prev) { if (!states) attributes.set(el,states={}); states[attr]={raw,paint}; }
      if (paint !== value) el.setAttribute(attr,paint);
    }
  }
  function apply(root = document.documentElement) {
    if (root.nodeType === 3) { processText(root); return; }
    if (root.nodeType !== 1 || root.closest(skip)) return;
    const walk = document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(node){
        if (node.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
        return node.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    let node = root;
    do {
      if (node.nodeType === 3) processText(node);
      else if (attrs.some(attr => node.hasAttribute(attr))) processAttrs(node);
    } while ((node=walk.nextNode()));
  }
  let observer;
  function observe() {
    observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  }
  function set(value) {
    if (!valid(value)) return;
    locale=value; document.documentElement.lang=value;
    try { localStorage.setItem(storageKey,value); } catch (_) {}
    const url=new URL(location.href);
    url.searchParams.set('lang',value);
    history.replaceState(history.state,'',url);
    syncSelect();
    apply();
    document.dispatchEvent(new CustomEvent('ff:locale',{detail:{locale:value}}));
  }
  function syncSelect() { const el=document.getElementById('ff-language'); if (el) el.value=locale; }
  window.FFL10n=Object.freeze({add,pattern,t,apply,set,number,currency,has:(s,lang=locale)=>t(s,lang)!==s,get locale(){return locale;},get intlLocale(){return locales[locale];}});
  document.addEventListener('DOMContentLoaded',()=>{
    syncSelect();
    document.getElementById('ff-language')?.addEventListener('change',e=>set(e.target.value));
    apply();
    observer = new MutationObserver(records=>{
      observer.disconnect();
      try {
        for (const record of records) {
          if (record.type==='attributes') processAttrs(record.target,record.attributeName);
          else if (record.type==='characterData') processText(record.target);
          else for(const node of record.addedNodes) if (node.isConnected) apply(node);
        }
      } finally { observe(); }
    });
    observe();
  },{once:true});
}());
