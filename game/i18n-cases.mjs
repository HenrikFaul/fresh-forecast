const regional = { hu: 'hu-HU', de: 'de-DE', en: 'en-GB' };
export const language = () => Object.hasOwn(regional, globalThis.FFL10n?.locale) ? globalThis.FFL10n.locale : 'hu';
export const tr = (hu, en, de) => ({hu,en,de})[language()];
const decimal = {};
export function number(n, fraction=1) {
 const locale = regional[language()], key = locale + ':' + fraction;
 return (decimal[key] ??= new Intl.NumberFormat(locale,{maximumFractionDigits:fraction})).format(n);
}
export const money = (n, fraction=1) => number(n, fraction) + tr(' Ft',' HUF',' HUF');
export const signed = n => (n>0?'+':'') + number(n);
export const percent = n => number(n) + tr('%','%',' %');
export const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

// Rebuild only the copy and DOM on locale change. Keep model state in the
// owning module and preserve focused control and open disclosures here.
export class LocalizedCase extends HTMLElement {
 connectedCallback() {
  this.setAttribute('data-ff-localized','');
  this.refresh ??= () => {
   const active = this.ownerDocument.activeElement;
   const controls = 'button, input, select, summary';
   const focus = [...this.querySelectorAll(controls)].indexOf(active);
   const expanded = [...this.querySelectorAll('details')].map(e=>e.open);
   this.paintCase();
   this.querySelectorAll('details').forEach((el,i)=>{ if(i<expanded.length)el.open=expanded[i]; });
   if(focus>=0)this.querySelectorAll(controls)[focus]?.focus({preventScroll:true});
  };
  this.ownerDocument.addEventListener('ff:locale', this.refresh);
  this.refresh();
 }
 disconnectedCallback(){this.ownerDocument.removeEventListener('ff:locale', this.refresh);}
}
