import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {monthEndOffset, promotionComparison} from '../month-end.mjs';
const src = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');

function load(url, preferred, saved) {
 const context = createContext({
  location:{href:url},URL,navigator:{languages:preferred},
  localStorage:{getItem:k=>k==='ff-presentation-language'?saved:null},
  document:{documentElement:{},addEventListener(){}}
 });
 context.window=context;
 for (const p of ['i18n.js','i18n-journey.js','i18n-specialist.js','i18n-reference.js','i18n-core.js','product-names-de.js','catalog-data.js']) {
  runInContext(src(p),context,{filename:p});
 }
 return context;
}

test('document language follows explicit URL, saved choice, then supported browser language',()=>{
 const url='https://fresh-forecast.example/?screen=decision&day=2';
 assert.equal(load(url+'&lang=de',['hu-HU'],'en').document.documentElement.lang,'de');
 assert.equal(load(url+'&lang=es',['hu-HU'],'en').document.documentElement.lang,'en');
 assert.equal(load(url,['fr-FR','hu-HU']).document.documentElement.lang,'hu');
 assert.equal(load(url,['fr-FR']).document.documentElement.lang,'en');
});

test('common workflow, raw source locks, numerical units and locale formatting',()=>{
 const c=load('https://fresh-forecast.example/?lang=de',['en-GB']);
 const l=c.FFL10n;
 assert.equal(l.t('  Keep the store moving '),'  Den Filialbetrieb im Blick ');
 assert.equal(l.t('Store simulator','hu'),'Bolti szimuláció');
 assert.equal(l.t('Store simulator','en'),'Store simulator');
 assert.equal(l.t('SQL'), 'SQL');
 assert.equal(l.t('ABC-2026-001'), 'ABC-2026-001');
 assert.equal(l.t('12.3%'), '12,3\u00a0%');
 assert.match(l.t('Ft 1 200','hu'),/^1\s?200\sFt$/);
 assert.match(l.t('€42/min'),/^42\s€\/Min\.$/);
 assert.equal(l.t('Fresh Forecast — executive summary, Day 2 (Budapest pilot store)'),
   'Fresh Forecast – Managementbericht, Tag 2 (Budapester Pilotfiliale)');
});

test('German product names cover all 501 IDs and preserve capacities and model codes',()=>{
 const c=load('https://fresh-forecast.example/',['en-GB']);
 const catalogue=Array.from(c.FF_CATALOG), de=c.FF_PRODUCT_DE;
 assert.equal(catalogue.length,501);
 assert.equal(Object.keys(de).length,501);
 const nums=s=>Array.from(s.matchAll(/\d+(?:[.,]\d+)?/gu),m=>m[0].replace(',','.'));
 for (const p of catalogue) {
  assert.ok(de[p.id]?.trim(),p.id);
  assert.deepEqual(nums(de[p.id]),nums(p.nameEn),p.id);
 }
});

test('business day and simulation units do not depend on presentation locale',()=>{
 const instant=Date.parse('2026-12-31T23:15:00Z');
 for(const code of ['hu','de','en']){
  const l=load('https://fresh-forecast.example/?lang='+code,['en-GB']).FFL10n;
  assert.equal(monthEndOffset(instant),30,'Business time is Jan 1 in Budapest');
  assert.match(l.currency(7.10,'EUR',2),/€|EUR/);
  assert.match(l.currency(-4100,'HUF'),/HUF|Ft/);
  const hold=promotionComparison('missing');
  assert.equal(hold.diagnostic.timezone,'Europe/Budapest');
  assert.equal(hold.reason,'HOLD_RECEIPT_COVERAGE');
  assert.equal(hold.result,null);
  assert.equal(promotionComparison('signal').result.netDeltaFt,-4100);
 }
});
