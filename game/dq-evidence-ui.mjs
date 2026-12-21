import {CUTS,makeFixture,reconcile} from './dq-evidence.mjs';
import {escape as esc,tr,language} from './i18n-cases.mjs';
const snapshots=Object.fromEntries(Object.entries(CUTS).map(([k,c])=>[k,reconcile(makeFixture(),c)]));
const stateName={
 SILVER:()=>tr('Elfogadott','Accepted','Übernommen'),REPLAY:()=>tr('Azonos ismétlés','Identical replay','Identische Wiederholung'),
 QUARANTINE:()=>tr('Karantén','Quarantine','Quarantäne'),DEFERRED:()=>tr('Későbbi beérkezés','Later arrival','Späterer Eingang'),
};
const reason={
 ACCEPTED:()=>tr('Érvényes sor','Valid row','Gültige Zeile'),BACKFILLED:()=>tr('Utólag beérkezett','Backfilled','Nachträglich eingegangen'),
 PAYLOAD_CONFLICT:()=>tr('Azonos esemény, eltérő tartalom','Same event, different content','Dasselbe Ereignis, anderer Inhalt'),
 IDENTICAL_REPLAY:()=>tr('Azonos esemény és tartalom','Same event and content','Identisches Ereignis und Inhalt'),
 INVALID_KEY:()=>tr('Hibás vagy hiányzó kulcs','Invalid or missing key','Fehlender oder ungültiger Schlüssel'),
 INVALID_VALUE:()=>tr('Hibás ár vagy mennyiség','Invalid price or quantity','Ungültiger Preis oder Menge'),
 INVALID_TIMESTAMP:()=>tr('Hibás időbélyeg','Invalid timestamp','Ungültiger Zeitstempel'),
 AFTER_CUTOFF:()=>tr('A zárás után érkezett','Received after cut-off','Nach dem Stichtag eingegangen'),
};
const tag=(texts)=>esc(tr(...texts));
const escMoney=n=>esc(new Intl.NumberFormat(language(),{style:'currency',currency:'HUF',maximumFractionDigits:0}).format(n));
const style=`
 :host{display:block;color:#102b51;min-width:0}section{border:1px solid #c9daef;border-radius:16px;background:#fff;padding:clamp(14px,2.4vw,25px);margin:0 0 16px}
 h3,h4{margin:.25rem 0 .45rem}p{line-height:1.55}.badge{display:inline-block;border-radius:999px;background:#fff1ac;padding:4px 10px;font-size:.78rem;font-weight:800}
 .hint{color:#405573}.toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:15px 0}.toolbar label{display:grid;gap:4px;font-weight:700}
 select,button{padding:9px 12px;border:1px solid #aebfda;border-radius:9px;background:#fff;color:#103769;font:inherit;min-height:44px;cursor:pointer}
 button{background:#154f91;color:#fff;font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,125px),1fr));gap:7px}
 .grid>div{border:1px solid #e0eaf7;background:#f3f8ff;border-radius:10px;padding:8px}.grid small{display:block;min-height:2em}
 .grid strong{font-size:1.32rem;font-variant-numeric:tabular-nums}.table{overflow:auto;max-width:100%;margin-top:8px}
 table{width:100%;border-collapse:collapse;font-size:.87rem}th,td{text-align:start;padding:7px;border-bottom:1px solid #e5edf8}th{background:#eef5ff}
 td:first-child{white-space:nowrap}summary{cursor:pointer;font-weight:750;padding:9px 0}
`;
class DqEvidence extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});this.mode='initial';this.detailsOpen=false;this.onLocale=()=>this.draw();}
 connectedCallback(){this.setAttribute('data-ff-localized','');document.addEventListener('ff:locale',this.onLocale);this.draw();}
 disconnectedCallback(){document.removeEventListener('ff:locale',this.onLocale);}
 draw(){
  const data=snapshots[this.mode], retained=this.shadowRoot.activeElement?.id;
  const h=(hu,en,de)=>tag([hu,en,de]);
  this.shadowRoot.innerHTML=`<style>${style}</style><section aria-labelledby="name">
    <span class="badge">${h('BÖNGÉSZŐBEN FUT · SZINTETIKUS MINTA','RUNS IN BROWSER · SYNTHETIC SAMPLE','LÄUFT IM BROWSER · SYNTHETISCHE STICHPROBE')}</span>
    <h3 id="name">${h('Bronze → Silver: a nyugtasorok ellenőrzése','Bronze → Silver: receipt line quality','Bronze → Silver: Qualität der Bonpositionen')}</h3>
    <p>${h('Rögzített minta a sorok egyeztetéséhez. Az azonos újraküldés nem növeli a bevételt; tartalmi ütközésnél az adott esemény összes beérkezett példánya karanténba kerül.','Reconcile a fixed sample. Identical retries never increase revenue; conflicting payloads quarantine every arrived copy of that event.','Abgleich einer festen Stichprobe. Identische Wiederholungen erhöhen den Umsatz nicht; bei Konflikten werden alle eingegangenen Kopien des Ereignisses isoliert.')}</p>
    <div class="toolbar"><label>${h('Adatzárás (UTC)','Data cut-off (UTC)','Datenstichtag (UTC)')}
      <select id="dq-cutoff"><option value="initial" ${this.mode==='initial'?'selected':''}>${h('Eredeti','Original','Ursprünglich')} · 18:00</option>
      <option value="backfill" ${this.mode==='backfill'?'selected':''}>${h('Újrafuttatás','Re-run','Neuberechnung')} · 21:00</option></select></label>
      <button id="dq-export" type="button">${h('Futási bizonyíték (JSON)','Export evidence (JSON)','Nachweis exportieren (JSON)')}</button>
    </div>
    <div class="grid" role="status">${[['Bronze',data.bronzeRows],...Object.entries(data.counts).map(([k,v])=>[stateName[k](),v]),
     [tr('Elfogadott sorok bevétele','Accepted line revenue','Umsatz übernommener Positionen'),escMoney(data.revenueHuf)]]
     .map(([k,v])=>`<div><small>${esc(k)}</small><strong>${v}</strong></div>`).join('')}</div>
    <p class="hint"><code>${esc(data.fixtureId)}</code> · ${esc(data.cutoff)} · Bronze = ${Object.values(data.counts).join(' + ')} = ${data.bronzeRows}.<br>
      ${h('Az újrafuttatás külön pillanatkép. A két későn érkező sor nem nullás eladás az eredeti nézetben. Ez nem külső betöltés vagy mért SLA.',
      'A re-run is a separate snapshot. The two late rows are not zero sales in the first view. This is not an external ingestion or a measured SLA.',
      'Die Neuberechnung ist eine eigene Momentaufnahme. Die zwei verspäteten Zeilen sind im ursprünglichen Stand keine Nullumsätze. Kein externer Import und kein gemessenes SLA.')}</p>
    <details ${this.detailsOpen?'open':''}><summary>${h('Soronkénti egyeztetés és okok','Row reconciliation and reasons','Abgleich und Gründe je Zeile')}</summary>
      <div class="table" tabindex="0" role="region" aria-label="${h('Soronkénti egyeztetés','Row reconciliation','Zeilenabgleich')}"><table><thead><tr>
      ${[['Sor','Row','Zeile'],['Esemény','Event','Ereignis'],['Eredmény','Outcome','Ergebnis'],['Ok','Reason','Grund'],['Elfogadott összeg','Accepted amount','Übernommener Betrag']].map(x=>'<th scope="col">'+tag(x)+'</th>').join('')}
      </tr></thead><tbody>${data.audit.map(r=>`<tr><th scope="row">${esc(r.rowId)}</th><td>${esc(r.eventId??'—')}</td><td>${esc(stateName[r.outcome]())}</td>
       <td>${esc(reason[r.reason]())}</td><td>${r.outcome==='SILVER'?escMoney(r.revenueHuf):'—'}</td></tr>`).join('')}</tbody></table></div>
    </details></section>`;
  this.shadowRoot.querySelector('select').addEventListener('change',e=>{this.mode=e.currentTarget.value;this.draw();});
  const details=this.shadowRoot.querySelector('details');
  details.addEventListener('toggle',()=>{if(details.isConnected)this.detailsOpen=details.open;});
  this.shadowRoot.getElementById('dq-export').addEventListener('click',()=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download='fresh-forecast-dq-'+this.mode+'.json';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
  if(retained)this.shadowRoot.getElementById(retained)?.focus({preventScroll:true});
 }
}
customElements.define('ff-dq-evidence',DqEvidence);
