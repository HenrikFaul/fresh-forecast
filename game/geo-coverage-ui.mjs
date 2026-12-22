import {storeLocation} from './store-locations.mjs';
import {coverage} from './geo-coverage.mjs?v=20261222-plan6';
import {LocalizedCase,tr,number,escape as esc} from './i18n-cases.mjs';
const names=Object.fromEntries(['FF-07', 'FF-12', 'FF-19', 'FF-23'].map(id=>[id,storeLocation(id)]));
const labels={
 left:['Csak A','A only','Nur A'],right:['Csak B','B only','Nur B'],
 shared:['Mindkettő','Both','Beide'],neither:['Egyik sem','Neither','Keine'],
 unknown:['Hiányzó útadat','Route data missing','Fehlende Wegedaten'],
};
const tag={left:'A',right:'B',shared:'A+B',neither:'–',unknown:'?'};
const fill={left:'#b9d6f1',right:'#ffe2a1',shared:'#b5e3cd',neither:'#e8edf2',unknown:'#e6d8ed'};
const state={a:'FF-07',b:'FF-12',minutes:5,mode:'walk',closure:false};
const storeOptions=(key)=>Object.entries(names).map(([id,name])=>
 `<option value="${id}"${state[key]===id?' selected':''}${state[key==='a'?'b':'a']===id?' disabled':''}>${esc(name)}</option>`).join('');
const map=r=>`<svg width="100%" viewBox="0 0 510 183" aria-hidden="true" focusable="false" style="display:block;max-width:620px">
 ${r.rows.map(c=>`<g transform="translate(${c.x*102} ${c.y*61})"><rect x="2" y="2" width="98" height="57" rx="7" fill="${fill[c.group]}"></rect>
 <text x="12" y="21" font-family="system-ui" font-size="12" fill="#263949">${c.id}</text>
 <text x="51" y="45" text-anchor="middle" font-family="system-ui" font-weight="700" font-size="15" fill="#10233c">${tag[c.group]}${c.stores.includes(r.selection.a)?' ●A':c.stores.includes(r.selection.b)?' ●B':''}</text></g>`).join('')}
 </svg>`;
function cell(result,mode){
 if(result.state==='unknown')return tr(...labels.unknown);
 if(result.state==='unreachable')return tr('Nincs útvonal','No route','Kein Weg');
 const value=number(result.value,1)+(mode==='direct'?' m':tr(' perc',' min',' Min.'));
 return result.state==='within'?value:value+' · '+tr('kívül','outside','außerhalb');
}
customElements.define('ff-geo-coverage',class extends LocalizedCase{
 paintCase(){
  const r=coverage(state),mode=state.mode;
  this.innerHTML=`<article class="card ff-shift">
   <h4>${tr('Hol fedik egymást a vonzáskörzetek?','Where do store catchments overlap?','Wo überschneiden sich die Einzugsgebiete?')}</h4>
   <p>${tr('Hasonlítsd össze két üzlet feltételezett vonzáskörzetét. Ha átfedésben vannak, egy akció akár a másik üzlet forgalmára is hathat. Ennek bizonyításához tényleges forgalmi adat kell.','Compare two sample stores. Shared areas flag where a trial might spill over to the other store; any actual effect needs separate measurement.','Vergleichen Sie zwei Beispielfilialen. In gemeinsamen Gebieten könnte ein Test auch die andere Filiale beeinflussen. Die tatsächliche Wirkung muss gesondert gemessen werden.')}</p>
   <p class="ff-shift-source">${tr('A helynevek valódiak, de a térkép és az üzletek pozíciói szemléltető jellegűek. A 200 méteres rács nem valódi utcahálózat.','Real place names; fictional 200-metre grid and stores. The diagram does not show actual geographic positions.','Reale Ortsnamen, fiktives 200-Meter-Raster und fiktive Filialen. Die Grafik zeigt keine tatsächlichen geografischen Positionen.')}</p>
   <div class="ff-seg-controls">
    <label class="ff-shift-store">A<select data-geo="a" aria-label="${tr('A üzlet','Store A','Filiale A')}">${storeOptions('a')}</select></label>
    <label class="ff-shift-store">B<select data-geo="b" aria-label="${tr('B üzlet','Store B','Filiale B')}">${storeOptions('b')}</select></label>
    <label class="ff-shift-store">${tr('Módszer','Method','Methode')}<select data-geo="mode"><option value="walk"${mode==='walk'?' selected':''}>${tr('Gyaloglás az úthálózaton','Walking network','Fußwegenetz')}</option><option value="direct"${mode==='direct'?' selected':''}>${tr('Légvonalas kör','Straight-line circle','Luftlinienkreis')}</option></select></label>
    <label class="ff-shift-store">${tr('Időkeret','Time budget','Zeitbudget')}<select data-geo="minutes">${[5,8,12].map(m=>`<option value="${m}"${state.minutes===m?' selected':''}>${m}${tr(' perc',' min',' Min.')}</option>`).join('')}</select></label>
   </div>
   <label><input type="checkbox" data-geo="closure"${mode==='direct'?' disabled':''}${r.selection.closure?' checked':''}> ${tr('Egy gyalogos átjáró lezárása','Close one pedestrian link','Eine Fußwegverbindung sperren')}</label>
   <p>${mode==='direct'?tr(`Légvonalban ${r.selection.radiusMetres} m, 80 m/perc feltételezéssel. A kör nem útvonal.`,`${r.selection.radiusMetres} m straight-line radius at an assumed 80 m/min. The circle does not represent a route.`,`${r.selection.radiusMetres} m Luftlinienradius bei angenommenen 80 m/Min. Der Kreis bildet keinen Weg ab.`):
    tr('A gyalogos elérési időt a szemléltető hálózaton minden cella közepéig számoljuk. A hiányzó útvonaladat nem azt jelenti, hogy az adott hely elérhetetlen.','Times follow the fictional walking network to cell centres. Missing route data does not mean zero minutes or no route.','Die Gehzeiten bis zur Zellmitte beruhen auf einem fiktiven Wegenetz. Fehlende Wegedaten stehen weder für null Minuten noch für einen fehlenden Weg.')}</p>
   <p data-geo-summary role="status"><strong data-geo-shared>${r.counts.shared}</strong> ${tr('közös cella','shared cells','gemeinsame Zellen')} · <strong data-geo-unique>${r.uniqueCovered}</strong> ${tr('egyedi elért cella','unique cells reached','erreichte Zellen ohne Doppelzählung')} · ${r.known}/${r.total} ${tr('értékelhető','assessable','bewertbar')}</p>
   ${map(r)}
   <p>${Object.keys(labels).map(k=>esc(tag[k]+' '+tr(...labels[k])+': '+r.counts[k])).join(' · ')}</p>
   <details><summary>${tr('Területi részletek és számítási adatok','Cells and calculation evidence','Zellen und Berechnungsnachweis')}</summary>
    <ul data-geo-list style="padding-inline-start:1.4em">${r.rows.map(c=>`<li data-cell="${c.id}"><strong>${c.id}</strong> · ${tr(...labels[c.group])} · A: ${cell(c.results[0],mode)} · B: ${cell(c.results[1],mode)}</li>`).join('')}</ul>
    <p>${tr('Az átfedő területeket az összesítésben csak egyszer számoljuk. A cellák nem háztartásokat vagy vásárlókat jelentenek, és nem valós vonzáskörzeti határok.','A shared cell counts once. A cell is not a household, shopper or receipt. The diagram shows cells, not exact boundaries.','Eine gemeinsame Zelle zählt nur einmal. Zellen stehen nicht für Haushalte, Kundschaft oder Kassenbons. Die Grafik zeigt Rasterzellen, keine exakten Gebietsgrenzen.')}</p>
    <button class="btn btn-ghost" type="button" data-geo-export>${tr('Számítás letöltése (JSON)','Download calculation (JSON)','Berechnung herunterladen (JSON)')}</button>
   </details>
  </article>`;
  this.querySelectorAll('[data-geo]').forEach(control=>control.addEventListener('change',()=>{
   const key=control.dataset.geo;
   state[key]=key==='closure'?control.checked:key==='minutes'?Number(control.value):control.value;
   if(key==='mode'&&state.mode==='direct')state.closure=false;
   this.refresh();
  }));
  this.querySelector('[data-geo-export]').onclick=()=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download=r.source.id+'.json';
   this.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  };
 }
});
