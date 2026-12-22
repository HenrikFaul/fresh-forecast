import {storeLocation} from './store-locations.mjs';
import {sampleBundle} from './recipe-bundle.mjs?v=20261222-plan5';
import {LocalizedCase,tr,number,escape as esc} from './i18n-cases.mjs';
const storeNames=Object.fromEntries(['FF-07', 'FF-12'].map(id=>[id,storeLocation(id)]));
const ingredients={
 lentils:['Lencse','Lentils','Linsen'],
 side:['Köret: rizs','Side: rice','Beilage: Reis'],
 tomato:['Paradicsom','Tomatoes','Tomaten'],
};
const products={
 'lentils-250':['Lencse, kis csomag','Lentils, small pack','Linsen, kleine Packung'],
 'lentils-450':['Lencse, nagy csomag','Lentils, large pack','Linsen, große Packung'],
 'rice-300':['Rizs','Rice','Reis'],
 'tomato-400':['Darabolt paradicsom','Chopped tomatoes','Gehackte Tomaten'],
 'tomato-alt-400':['Darabolt paradicsom, másik kiszerelés','Chopped tomatoes, alternative pack','Gehackte Tomaten, alternative Packung'],
 'sauce-400':['Paradicsomszósz','Tomato sauce','Tomatensoße'],
 'tomato-unknown':['Paradicsom, hiányos címkeadat','Tomatoes, incomplete label data','Tomaten, unvollständige Etikettendaten'],
 'tomato-unapproved':['Paradicsom, nem jóváhagyott jelölt','Tomatoes, unapproved candidate','Tomaten, nicht freigegebene Alternative'],
};
const reasons={
 ELIGIBLE:['Felhasználható','Eligible','Verwendbar'],
 NO_USABLE_STOCK:['Nincs felhasználható készlet','No usable stock','Kein verwendbarer Bestand'],
 INSUFFICIENT_PACKS:['Nem elég egy csomaghoz','Not enough for one bundle','Reicht nicht für ein Paket'],
 NOT_APPROVED:['Nem jóváhagyott helyettesítő','Substitution not approved','Ersatzartikel nicht freigegeben'],
 UNIT_MISMATCH:['Térfogatból nem számolható tömeg','Volume cannot be converted to mass','Volumen kann nicht in Masse umgerechnet werden'],
 LABEL_UNKNOWN:['Hiányzó címkeadat; nem ajánlható','Label data missing; not eligible','Etikettendaten fehlen; nicht verwendbar'],
 STOCK_UNKNOWN:['A készletadat ismeretlen','Stock data unknown','Bestandsdaten unbekannt'],
 STOCK_INVALID:['Érvénytelen készletadat','Invalid stock data','Ungültige Bestandsdaten'],
 SOURCE_MISSING:['Hiányzik az adatforrás','Source missing','Datenquelle fehlt'],
 SCENARIO_EXCLUDED:['A próba szerint elfogyott','Out of stock in this scenario','In diesem Szenario ausverkauft'],
};
const states={
 READY:['Összeállítható','Can be assembled','Zusammenstellbar'],
 LOWER_BOUND:['Legalább ennyi igazolható','Confirmed minimum','Bestätigte Mindestmenge'],
 HOLD:['Nincs elég adat a döntéshez','Not enough data to decide','Keine ausreichenden Daten für eine Entscheidung'],
 BLOCKED:['Nem állítható össze teljes csomag','No complete bundle available','Kein vollständiges Paket verfügbar'],
};
const selected={id:'FF-07',stockout:false};
const packCount=n=>number(n,0)+tr(' db',' packs',' Stk.');
const txt=(dict,k)=>tr(...dict[k]);
customElements.define('ff-recipe-bundle',class extends LocalizedCase{
 paintCase(){
  const r=sampleBundle(selected.id,selected.stockout);
  this.innerHTML=`<article class="card ff-shift">
   <h4>${tr('Négyadagos vacsoracsomag','Four-serving dinner bundle','Abendessenpaket für vier Portionen')}</h4>
   <p>${tr('Nézd meg, hány teljes receptcsomag állítható össze a meglévő készletből, és melyik összetevőből fogy el először az áru.','Check how many complete bundles the shelf can supply and which ingredient runs out first.','Prüfen Sie, wie viele vollständige Pakete aus dem Regalbestand möglich sind und welche Zutat zuerst ausgeht.')}</p>
   <p class="ff-shift-source">${tr('A helynevek valódiak, az üzletek és a készletek szimuláltak. A számítás nem rendel árut, és nem igazol allergénmentességet.','Real place names, fictional stores and stock. This check neither places orders nor verifies that products are allergen-free.','Reale Ortsnamen, fiktive Filialen und Bestände. Die Prüfung löst keine Bestellung aus und bestätigt keine Allergenfreiheit.')}</p>
   <label class="ff-shift-store">${tr('Üzlet','Sample store','Beispielfiliale')}<select data-recipe-store>${Object.keys(storeNames).map(id=>`<option value="${id}"${selected.id===id?' selected':''}>${esc(storeNames[id])}</option>`).join('')}</select></label>
   <label><input type="checkbox" data-recipe-stockout ${selected.stockout?'checked':''}> ${tr('A felhasználható paradicsom elfogyott','Simulate running out of the eligible tomatoes','Ausverkauf der verwendbaren Tomaten simulieren')}</label>
   <p data-recipe-summary role="status"><strong>${txt(states,r.status)}</strong> · <span data-recipe-total>${number(r.complete,0)}</span> ${tr('teljes csomag','complete bundles','vollständige Pakete')} · ${number(r.servings,0)} ${tr('adag','servings','Portionen')}</p>
   <p>${tr('Ebből az összetevőből fogy el először a készlet','Limiting ingredients','Begrenzende Zutaten')}: <strong>${r.bottlenecks.map(id=>txt(ingredients,id)).join(', ')}</strong></p>
   <ul data-recipe-lines>${r.lines.map(l=>`<li><strong>${txt(ingredients,l.id)}</strong>: ${number(l.need.value,0)} ${l.need.unit} / ${tr('csomag','bundle','Paket')} · ${l.uncertain?tr('legalább ','at least ','mindestens '):''}${number(l.capacity,0)} ${tr('csomagra elegendő','bundles supported','Pakete möglich')}</li>`).join('')}</ul>
   <details><summary>${tr('Készlettételek és kizárások','Stock lots and exclusions','Chargen und Ausschlüsse')}</summary>
    <p>${tr('Egy összetevőhöz csak azonos termék bontatlan csomagjait vesszük figyelembe. A felesleg nem kerülhet át másik receptcsomagba. A használható áruk közül a leghamarabb lejárókat választjuk először.','Each ingredient in a bundle uses unopened packs of one product; leftovers cannot count towards another bundle. Usable lots with the earliest expiry are allocated first.','Je Zutat zählen ungeöffnete Packungen desselben Artikels; Restmengen zählen nicht für ein weiteres Paket. Zuerst werden verwendbare Chargen mit dem frühesten Ablaufdatum eingeplant.')}</p>
    ${r.lines.map(l=>`<h5>${txt(ingredients,l.id)}</h5><ul>${l.candidates.map(c=>`<li data-recipe-candidate="${c.sku}">${txt(products,c.sku)}${c.pack?' · '+number(c.pack.value,0)+' '+c.pack.unit:''} · <strong>${txt(reasons,c.reason)}</strong>${c.usable===null?'':' · '+packCount(c.usable)+' '+tr('felhasználható','usable','verwendbar')}${c.excludedPacks?' · '+packCount(c.excludedPacks)+' '+tr('lejárt vagy foglalt','expired or reserved','abgelaufen oder reserviert'):''}</li>`).join('')}</ul>`).join('')}
    <h5>${tr('Teljes csomagokhoz kiválasztott tételek','Lots selected for complete bundles','Ausgewählte Chargen für vollständige Pakete')}</h5>
    <ul data-recipe-picks>${r.lines.flatMap(l=>l.picks.map(p=>`<li>${number(p.bundle,0)} · ${txt(products,p.sku)} · ${esc(p.lot)} · ${packCount(p.count)}${p.mapping==='approved'?' · '+tr('jóváhagyott helyettesítő','approved substitute','freigegebener Ersatzartikel'):''}</li>`)).join('')||'<li>'+tr('Nem állítható össze teljes receptcsomag. A számítás nem rendel készletet a csomaghoz.','No complete bundle; no lots are allocated.','Kein vollständiges Paket; es wurde keine Charge zugeteilt.')+'</li>'}</ul>
    <p class="muted">${tr('Mintakészlet','Sample snapshot','Beispielbestand')}: <time datetime="${r.asOf}">${new Intl.DateTimeFormat(tr('hu-HU','en-GB','de-DE'),{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Budapest'}).format(new Date(r.asOf))}</time> · ${esc(r.version)}</p>
    <button class="btn btn-ghost" type="button" data-recipe-export>${tr('Számítás letöltése (JSON)','Download calculation (JSON)','Berechnung herunterladen (JSON)')}</button>
   </details>
  </article>`;
  this.querySelector('[data-recipe-store]').addEventListener('change',e=>{selected.id=e.target.value;this.refresh();});
  this.querySelector('[data-recipe-stockout]').addEventListener('change',e=>{selected.stockout=e.target.checked;this.refresh();});
  this.querySelector('[data-recipe-export]').addEventListener('click',()=>{
   const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download=r.version+'-'+r.storeId+'.json';this.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
 }
});
