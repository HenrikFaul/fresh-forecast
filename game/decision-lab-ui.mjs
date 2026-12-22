import {storeLocation} from './store-locations.mjs';
import {POLICIES,locationComparison,shiftReceiptName,compare,receipt,basketProfile,verifyReceipt,MAX_RECEIPT_BYTES} from './decision-lab-engine.mjs?v=20261222-copy1';
import {LocalizedCase,tr,number,percent,money,escape} from './i18n-cases.mjs';
const seed=42;
const labels={
 'ff-07':['Közlekedési csomópont','Transport hub','Verkehrsknoten'],
 'ff-12':['Lakóövezet','Residential area','Wohngebiet'],
 'ff-25':['Korlátozott műszak','Limited staffing','Begrenzte Personalbesetzung'],
 'ff-26':['Tervezett szünet','Scheduled break','Geplante Pause'],
 'ff-19':['Hiányos készletadat','Incomplete stock data','Unvollständige Bestandsdaten']
};
const contexts={
 'ff-07':[['Fiktív átszállóhely, délutáni hullám','Fictional transport hub with an afternoon rush','Fiktiver Verkehrsknoten mit Nachmittagsandrang'],['Átszálló gyalogos forgalom','Foot traffic from transfers','Fußverkehr durch Umsteigende'],['Munka utáni bevásárlás','After-work shopping','Einkauf nach Feierabend']],
 'ff-12':[['Fiktív lakónegyed, elnyújtott terhelés','Fictional residential district with a longer peak','Fiktives Wohngebiet mit längerer Stoßzeit'],['Lakóövezeti környezet','Residential area','Wohngebiet'],['Egyenletesebb esti terhelés','Steadier evening traffic','Gleichmäßigerer Abendandrang']],
 'ff-25':[['Fiktív kisebb üzlet átirányítható kasszás nélkül','Fictional small store with no cashier to reassign','Fiktive Kleinfiliale ohne versetzbare Kassenkraft'],['Van árufeltöltő','A stocker is available','Eine Kraft für die Regalauffüllung ist verfügbar'],['Nincs átirányítható kasszás','No cashier can be reassigned','Keine Kassenkraft kann umgesetzt werden']],
 'ff-26':[['Fiktív üzlet tervezett munkaközi szünettel','Fictional store with a scheduled staff break','Fiktive Filiale mit geplanter Arbeitspause'],['Szünet: 16:20–16:30','Break: 16:20–16:30','Pause: 16:20–16:30']],
 'ff-19':[['Nem elég friss a készletadat','Stock data is not recent enough','Bestandsdaten sind nicht aktuell genug'],['Hiányzik a készletpillanatkép','Stock snapshot missing','Bestandsaufnahme fehlt']]
};
const choices={
 cashier:[['Plusz kassza','Extra checkout','Zusätzliche Kasse'],['16:00–16:30 között három kassza működik, a feltöltés ideje nem változik.','A third checkout opens from 16:00 to 16:30. Restocking stays on schedule.','Von 16:00 bis 16:30 öffnet eine dritte Kasse. Die Regalauffüllung bleibt unverändert.']],
 refill:[['Korábbi feltöltés','Earlier restocking','Frühere Regalauffüllung'],['Ugyanez az áru már 15:56-kor a polcra kerül, de nem nyílik plusz kassza.','The same stock reaches the shelves at 15:56. No extra checkout opens.','Die gleiche Ware kommt bereits um 15:56 Uhr ins Regal. Keine zusätzliche Kasse öffnet.']],
 balanced:[['Megosztott kapacitás','Split staffing','Personalzeit aufteilen'],['15 perc feltöltés, utána 16:03–16:18 között harmadik kassza.','15 minutes of restocking, then a third checkout from 16:03 to 16:18.','15 Minuten Regalauffüllung, danach von 16:03 bis 16:18 Uhr eine dritte Kasse.']]
};
const products={
 bread:['Kenyér','Bread','Brot'],tomato:['Paradicsom','Tomatoes','Tomaten'],pasta:['Tészta','Pasta','Nudeln'],sauce:['Paradicsomszósz','Tomato sauce','Tomatensoße'],milk:['Tej','Milk','Milch']
};
const storeOptions=()=>Object.entries(labels).map(([id,label])=>'<option value="'+id+'">'+escape(storeLocation(id)+' · '+tr(...label))+'</option>').join('');
const storeLabel=id=>storeLocation(id)+' · '+tr(...labels[id]);

const scenario={store:'ff-07',reference:'ff-12',policy:'cashier'};
const replayCopy={
 match:['Az újbóli futtatás eredménye egyezik a fájlban lévő eredménnyel.','The replay matches the result in the file.','Die Nachberechnung stimmt mit dem Ergebnis in der Datei überein.'],
 runHeld:['A korlátozás újrafuttatva is érvényes. Ehhez a tervhez nincs összehasonlítható eredmény.','The constraint still applies on replay. There is no comparable result for this plan.','Die Einschränkung gilt auch bei Wiederholung. Für diesen Plan gibt es kein vergleichbares Ergebnis.'],
 missingOrigin:['A fájlból hiányzik a változat vagy a bemenet. Tölts le új futási fájlt.','The file is missing its build or input information. Download a new run file.','In der Datei fehlen Versions- oder Eingabeangaben. Lade einen neuen Simulationslauf herunter.'],
 differentBuild:['A fájl nem ehhez a kiadáshoz vagy mintához tartozik.','This file is for a different build or fixture.','Diese Datei gehört zu einer anderen Version oder Stichprobe.'],
 invalidFile:['A fájl nem olvasható futási JSON-ként.','The file could not be read as run JSON.','Die Datei konnte nicht als Lauf-JSON gelesen werden.'],
 tooLarge:['A fájl meghaladja az 512 KiB-os korlátot.','The file exceeds the 512 KiB limit.','Die Datei überschreitet die Grenze von 512 KiB.'],
 invalidInput:['A bolt, a műszakterv vagy a szimulációs kezdőérték érvénytelen.','The store, shift plan or simulation seed is invalid.','Filiale, Schichtplan oder Zufallsstartwert sind ungültig.'],
 inputChanged:['A fájl bemenete nem egyezik a megadott mintával.','The inputs in the file do not match the specified fixture.','Die Eingaben in der Datei stimmen nicht mit der angegebenen Stichprobe überein.'],
 resultChanged:['A fájl mutatói, nyugtái vagy azonosítói eltérnek a friss számítástól.','The metrics, receipts or identifiers differ from the new calculation.','Kennzahlen, Kassenbons oder Kennungen weichen von der Neuberechnung ab.']
};
const build=()=>document.documentElement.dataset.ffBuild||null;
customElements.define('ff-shift-panel',class extends LocalizedCase {
  paintCase(){
    const node=this;
    const decision=node.getAttribute('view')==='decision';
    const common=`<label class="ff-shift-store">${tr("Üzlet","Sample store","Beispielfiliale")}<select data-shift="store">
      ${storeOptions()}
    </select></label>`;
    node.innerHTML=`<details class="card ff-shift" open><summary>${decision?tr('Péntek 16:00: kasszát nyissunk vagy töltsünk polcot?','Friday at 16:00: open a checkout or restock?','Freitag, 16 Uhr: Kasse öffnen oder Regale auffüllen?'):tr('Péntek 16:00: melyik üzlet forgalmasabb?','Friday at 16:00: which store gets busier?','Freitag, 16 Uhr: Welche Filiale hat mehr Andrang?')}</summary>
      <p class="ff-shift-source">${tr('15:15–17:15 közötti bolti próba. Valódi helyneveket használunk, a bolti adatok szimuláltak. A próba nem módosítja a háromnapos bemutató előrejelzését, rendelését vagy műszakját.','Simulated afternoon, 15:15–17:15. Real place names, fictional stores and data. This trial does not change your forecast, order or shift in the game.','Simulierter Nachmittag, 15:15–17:15 Uhr. Reale Ortsnamen, fiktive Filialen und Daten. Der Versuch ändert im Spiel weder Prognose noch Bestellung oder Schicht.')}</p>
      ${common}${decision?`
      <fieldset class="choices"><legend>${tr("Szabadon átcsoportosítható munkaidő: 30 perc","You can reassign up to 30 minutes of staff time","Bis zu 30 Minuten Personalzeit stehen zur Verfügung")}</legend>
        <label><input type="radio" name="ff-shift-policy" value="cashier"> ${tr(...choices.cashier[0])} <small>16:00–16:30</small></label>
        <label><input type="radio" name="ff-shift-policy" value="refill"> ${tr(...choices.refill[0])} <small>15:56</small></label>
        <label><input type="radio" name="ff-shift-policy" value="balanced"> ${tr(...choices.balanced[0])} <small>${tr("15 + 15 perc","15 + 15 min","15 + 15 Min.")}</small></label>
      </fieldset>
      <p data-shift="staff-context" class="ff-shift-source"></p>
      <p data-shift="decision-status" role="status"></p><div data-shift="metrics" class="metrics"></div>
      <p data-shift="scope" class="ff-shift-source"></p>
      <details data-shift="basket-insights" hidden><summary>${tr("Kosarak és műszak alakulása","Basket values and shift activity","Warenkorbwerte und Schichtverlauf")}</summary>
       <div data-shift="basket-summary" class="trace"></div><p data-shift="basket-pairs"></p>
       <p class="ff-shift-source">${tr("Ezek a termékek gyakran kerülnek egy kosárba; az okát ebből nem tudjuk meg.","Items purchased together; this does not prove that one purchase caused the other.","Gemeinsam gekaufte Artikel. Daraus lässt sich keine Ursache ableiten.")}</p><div data-shift="ops-slots" class="trace"></div></details>
      <details id="analysis-replay" ${new URLSearchParams(location.search).get('analysis')==='replay'?'open':''}><summary>${tr("Számítás és ellenőrzés","Calculation and evidence","Berechnung und Belege")}</summary><div data-shift="trace" class="trace"></div>
       <dl><dt>${tr("Soridő P90","Checkout wait · P90","Kassenwartezeit · P90")}</dt><dd>${tr("A fizető vásárlók nagyjából 90%-a eddig vagy ennél rövidebb ideig várt a kiszolgálás kezdetéig.","Around 90% of paying shoppers waited this long or less before checkout service began.","Rund 90 % der zahlenden Kunden warteten höchstens so lange, bis sie an der Kasse bedient wurden.")}</dd>
       <dt>${tr("Elérhetőség","Availability","Verfügbarkeit")}</dt><dd>${tr("Az igényelt termékmennyiségből ennyi volt azonnal elérhető. A helyettesítő terméket külön számoljuk.","Share of requested units found in stock immediately. Substitutes are counted separately.","Anteil der gewünschten Stücke, die sofort verfügbar waren. Ersatzartikel werden separat gezählt.")}</dd>
       <dt>${tr("Nettó hozzájárulás","Net contribution","Nettodeckungsbeitrag")}</dt><dd>${tr("A fizetett vásárlások bevételéből levonjuk az áru beszerzési költségét és a többletmunka költségét. Ez nem az áruház teljes nyeresége.","Sales on paid receipts less product and extra labour costs. This is not store profit.","Umsatz aus bezahlten Kassenbons abzüglich Wareneinsatz und zusätzlicher Personalkosten. Kein Filialgewinn.")}</dd></dl>
       <p data-shift="provenance" class="ff-shift-source"></p>
       <button class="btn btn-blue" type="button" data-shift="export">${tr("Futás letöltése · JSON","Download run · JSON","Simulationslauf herunterladen · JSON")}</button>
       <label class="ff-shift-store">${tr("Letöltött futás ellenőrzése","Check a downloaded run","Heruntergeladenen Lauf prüfen")}
         <input data-shift="replay-file" type="file" accept=".json,application/json" style="max-width:100%">
       </label>
       <p data-shift="replay-result" aria-live="polite"></p>
       <p class="ff-shift-source">${tr("Az ellenőrzéshez nem kell feltölteni a fájlt: minden számítás a böngésződben történik. Az egyezés a számítás megismételhetőségét jelzi, nem a fájl eredetét vagy egy valós áruház eredményét.","The file stays on this device. The browser reruns the trial locally. A match does not authenticate the file or validate results from a real store.","Die Datei bleibt auf diesem Gerät. Der Browser berechnet den Lauf lokal neu. Eine Übereinstimmung bestätigt weder die Herkunft der Datei noch Ergebnisse einer realen Filiale.")}</p></details>
      `:`
      <label class="ff-shift-store">${tr("Összehasonlított bolt","Comparison store","Vergleichsfiliale")}<select data-shift="reference">
        ${storeOptions()}
      </select></label>
      <p><b data-shift="catchment"></b> · <span data-shift="drivers"></span></p>
      <p data-shift="axis" class="ff-shift-source"></p>
      <div data-shift="chart" class="chart" aria-label="${tr("Negyedórás szintetikus látogatószám","Simulated visitor count per 15 minutes","Simulierte Besucherzahl je 15 Minuten")}"></div>
      <div data-shift="locations" class="trace"></div>
      <p class="ff-shift-source">${tr("Negyedórás P90, üzletenként 21 szimuláció alapján. Kék: kiválasztott üzlet; narancssárga: összehasonlított üzlet. A kártyák azt mutatják, mi történik egy plusz pénztár megnyitásakor az eredeti beosztáshoz képest. A helyszín csak a példa egyik feltétele, nem valós forgalmi mérés. A műszakterveket a Döntések oldalon próbálhatod ki.","P90 per 15 minutes, based on 21 simulated runs per store. Blue: sample store. Orange: comparison store. Each card compares the same extra-checkout plan with that store’s own baseline. Location is a scenario input, not a measured effect. Try other plans in Decisions.","P90 je 15 Minuten, berechnet aus 21 Simulationsläufen pro Filiale. Blau: Beispielfiliale. Orange: Vergleichsfiliale. Jede Karte vergleicht dieselbe Zusatzkasse mit der Grundbesetzung der jeweiligen Filiale. Der Standort ist eine Annahme der Simulation, kein gemessener Effekt. Weitere Schichtpläne findest du unter Entscheidungen.")}</p>
      `}</details>`;
    const $=(key)=>node.querySelector('[data-shift="'+key+'"]');

let current;
function el(tag,txt,cls){
  const n=document.createElement(tag); if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;
}
function fmt(v,unit){
  if(!Number.isFinite(v))return tr('Nincs becslés','No estimate','Keine Schätzung');
  if(unit==='ft')return money(v);
  if(unit==='%')return percent(v);
  return number(v)+({seconds:tr(' mp',' s',' Sek.'),points:tr(' százalékpont',' percentage points',' Prozentpunkte'),times:'×'})[unit];
}
function delta(v,unit){return Number.isFinite(v)?(v>0?'+':'')+fmt(v,unit):tr('Nem összevethető','Not comparable','Nicht vergleichbar');}
function graph(store){
  const pair=locationComparison(store,scenario.reference,seed);
  $('axis').textContent=tr('Közös skála: 0–','Shared scale: 0–','Gemeinsame Skala: 0–')+number(pair.scale)+tr(' látogató / 15 perc',' visitors per 15 min',' Besucher je 15 Min.');
  $('chart').replaceChildren();$('locations').replaceChildren();
  $('chart').dataset.scale=String(pair.scale);
  pair.a.forecast.forEach(({time,p90},index)=>{
    const other=pair.b.forecast[index].p90;
    const col=el('div',undefined,'slot');
    col.setAttribute('role','img');
    col.setAttribute('aria-label',time+' · '+storeLabel(pair.a.id)+': P90 '+p90+' · '+storeLabel(pair.b.id)+': P90 '+other);
    const track=el('span',undefined,'slot-track ff-location-track');
    track.setAttribute('aria-hidden','true');
    for(const [amount,css] of [[p90,'focus'],[other,'reference']]){
      const bar=el('span',undefined,'bar '+css);
      bar.style.setProperty('--height',amount/pair.scale*100+'%'); track.append(bar);
    }
    col.append(el('span',p90+' / '+other,'slot-value'),track,el('span',time,'slot-time'));
    $('chart').append(col);
  });
  for(const entry of pair.a.id===pair.b.id?[pair.a]:[pair.a,pair.b]){
    const summary=el('div'); const test=entry.cashier;
    const peak=entry.forecast.reduce((a,b)=>a.p90>=b.p90?a:b);
    summary.append(el('strong',storeLabel(entry.id)),el('span',tr('Csúcs: ','Peak: ','Spitze: ')+peak.time+' · P90 '+number(peak.p90)+tr(' látogató',' visitors',' Besucher')));
    if(test.status==='READY'){
      summary.append(el('span',tr('Kasszasor P90: ','Checkout wait P90: ','Kassenwartezeit P90: ')+fmt(test.baseline.metrics.waitSeconds,'seconds')+' → '+fmt(test.alternative.metrics.waitSeconds,'seconds')),
       el('span',tr('Plusz kassza: ','Extra checkout: ','Zusätzliche Kasse: ')+money(test.alternative.metrics.staffingCost)+' · '+tr('hozzájárulás: ','contribution: ','Deckungsbeitrag: ')+delta(test.difference.contribution,'ft')));
    }else{
      summary.append(el('span',entry.dataReady?tr('Nincs ajánlás: nincs átirányítható kasszás.','No recommendation: no cashier is available to reassign.','Keine Empfehlung: Es steht keine versetzbare Kassenkraft zur Verfügung.'):tr('Nincs ajánlás: hiányos a készletadat, a látogatószám csak példa.','No recommendation: stock data is incomplete; visitor counts are illustrative.','Keine Empfehlung: Bestandsdaten sind unvollständig; die Besucherzahlen sind Beispielwerte.')));
    }
    $('locations').append(summary);
  }
}
function card(key,a,b,d){
  const settings={
    waitSeconds:[tr('Kasszánál várakozás · P90','Checkout wait · P90','Kassenwartezeit · P90'),'seconds',1,-1],
    availability:[tr('A kért áru elérhetősége','Requested items in stock','Verfügbarkeit gewünschter Artikel'),'%',100,1],
    contribution:[tr('Nettó hozzájárulás','Net contribution','Nettodeckungsbeitrag'),'ft',1,1]
  };
  const [name,unit,scale,direction]=settings[key];
  const oldVal=a[key]===null?null:a[key]*scale, newVal=b[key]===null?null:b[key]*scale;
  const diff=d[key]===null?null:d[key]*scale, mood=diff===null||diff===0?'flat': diff*direction>0?'good':'bad';
  const n=el('article',undefined,'metric');
  n.append(el('h3',name),el('strong',fmt(newVal,unit)),el('div',tr('Alap: ','Baseline: ','Basis: ')+fmt(oldVal,unit),'base'),el('p',delta(diff,key==='availability'?'points':unit)+tr(' az alaphoz képest',' vs baseline',' gegenüber der Basis'),'delta '+mood));
  return n;
}
function showBaskets(result) {
  const b=basketProfile(result.ledger), chart=$('basket-summary'), slots=$('ops-slots');
  chart.replaceChildren();slots.replaceChildren();
  for(const [label,value] of [[tr('Kosárérték · P10','Basket value · P10','Warenkorbwert · P10'),b.p10],[tr('Kosárérték · medián','Basket value · median','Warenkorbwert · Median'),b.p50],[tr('Kosárérték · P90','Basket value · P90','Warenkorbwert · P90'),b.p90]]){
    const d=el('div');d.append(el('strong',label),el('span',fmt(value,'ft')));chart.append(d);
  }
  const pair=b.links[0], sku=(id)=>products[id]?tr(...products[id]):id;
  $('basket-pairs').textContent=pair?
    tr('Leggyakrabban együtt vásárolt termékek: ','Top displayed pair: ','Häufigstes angezeigtes Paar: ')+sku(pair.left)+' + '+sku(pair.right)+' · '+number(pair.joint)+' / '+number(b.n)+tr(' fizetett kosár · lift ',' paid baskets · lift ',' bezahlte Warenkörbe · Lift ')+fmt(pair.lift,'times')+'.':
    tr('A termékpárokhoz legalább 30 fizetett kosár és 10 közös előfordulás kell.','Product pairs require at least 30 paid baskets and 10 joint purchases.','Artikelpaare benötigen mindestens 30 bezahlte Warenkörbe und 10 gemeinsame Käufe.');
  for(const row of result.reviewed){
    const d=el('div'); d.append(el('strong',row.time),el('small',number(row.availableTills)+tr(' kassza',' open checkouts',' offene Kassen')),el('small',number(row.queueLength)+tr(' várakozó',' waiting shoppers',' Wartende')));slots.append(d);
  }
}
function render(){
  const store=scenario.store,policy=scenario.policy,p=POLICIES[policy], copy=choices[policy];
  if(!decision){
    $('catchment').textContent=tr(...contexts[store][0]);$('drivers').textContent=contexts[store].slice(1).map(a=>tr(...a)).join(' · ');graph(store);return;
  }
  current=compare(store,seed,policy);
  const proof=receipt(current,build());
  $('provenance').textContent=tr('Futás: ','Run: ','Lauf: ')+proof.comparisonId+
    ' · '+tr('Kiadás: ','Build: ','Version: ')+(proof.build||'—');
  $('export').disabled=!proof.build;
  $('staff-context').textContent=store==='ff-26'?tr('A szimulált munkatárs szünete 16:20–16:30. A szünetre nem tervezhető feladat.','The simulated worker takes a break from 16:20 to 16:30. No task can be scheduled during the break.','Die simulierte Kraft hat von 16:20 bis 16:30 Uhr Pause. In dieser Zeit kann ihr keine Aufgabe zugeteilt werden.'):
    store==='ff-19'?tr('Nem áll rendelkezésre elegendő adat arról, mennyi munkaidő osztható át.','This example does not verify how much staff time can be reassigned.','In diesem Beispiel ist die verfügbare Personalzeit nicht bestätigt.'):
    store==='ff-25'?tr('Az átcsoportosítható munkatárs csak árufeltöltést végezhet.','A worker can be reassigned to restocking only.','Eine Kraft kann nur zum Auffüllen der Regale eingesetzt werden.'):
    tr('Egy munkatárs idejét oszthatod el a pénztár és a polcfeltöltés között.','You are scheduling one simulated worker who can operate a checkout and restock shelves.','Du planst den Einsatz einer simulierten Kraft, die kassieren und Regale auffüllen kann.');
  $('metrics').replaceChildren();$('trace').replaceChildren();$('scope').textContent='';
  const status=$('decision-status');
  const held=current.status!=='READY';
  status.classList.toggle('hold',held);
  $('basket-insights').hidden=held;
  if(held){
    const reason=current.alternative.reason||current.baseline.reason;
    const reasons={
      HOLD_STALE_STOCK:[tr('készletadat','stock data','Bestandsdaten'),tr('A készletadat nem elég friss. Az érkezési grafikon csak szimulált példa.','Stock data is not recent enough. The arrivals chart only shows simulated example values.','Die Bestandsdaten sind nicht aktuell genug. Das Diagramm zeigt nur simulierte Ankünfte.')],
      HOLD_NO_CASHIER_CERTIFICATION:[tr('műszakkorlát','staffing constraint','Personalengpass'),tr('Nem áll rendelkezésre plusz pénztáros. Próbáld ki inkább a korábbi árufeltöltést.','No cashier can be reassigned. You can still try earlier restocking.','Keine Kassenkraft kann umgesetzt werden. Du kannst aber die frühere Regalauffüllung ausprobieren.')],
      HOLD_STAFF_BREAK:[tr('munkaközi szünet','staff break','Arbeitspause'),tr('A plusz kassza nyitása átfed a 16:20–16:30 közötti szünettel. A megosztott terv kasszája 16:18-kor zár.','The extra checkout overlaps the 16:20–16:30 break. The split plan closes its extra checkout at 16:18.','Die zusätzliche Kasse überschneidet sich mit der Pause von 16:20 bis 16:30 Uhr. Beim geteilten Personaleinsatz schließt sie um 16:18 Uhr.')],
      HOLD_STAFF_CAPACITY:[tr('munkaidőkorlát','staff-time limit','Personaleinsatzgrenze'),tr('A terv több munkaidőt igényel, mint amennyi rendelkezésre áll.','The plan needs more staff time than is available.','Der Plan erfordert mehr Personalzeit als verfügbar ist.')]
    };
    const [stage,explanation]=reasons[reason]||[tr('nem végrehajtható terv','infeasible plan','Nicht umsetzbarer Plan'),tr('A változat nem futtatható.','This option cannot run.','Diese Variante kann nicht simuliert werden.')];
    status.textContent=tr('Nincs ajánlás: ','No recommendation: ','Keine Empfehlung: ')+explanation;
    const n=el('div');n.append(el('strong',tr('Felfüggesztve','On hold','Zurückgestellt')+' · '+stage),el('span',tr('Ez a beosztás nem értékelhető, így nincs összehasonlítható eredménye.','No comparable metrics for this option.','Für diese Variante gibt es keine vergleichbaren Kennzahlen.')));
    $('trace').append(n);return;
  }
  const a=current.baseline.metrics,b=current.alternative.metrics,d=current.difference;
  showBaskets(current.alternative);
  status.textContent=tr(...copy[1])+tr(' Többletköltség: ',' Additional cost: ',' Zusatzkosten: ')+money(b.staffingCost)+'.'+
    (d.waitSeconds<0&&d.contribution<0?tr(' Rövidebb a várakozás, de alacsonyabb a hozzájárulás.',' Waits are shorter, but contribution is lower.',' Die Wartezeit sinkt, aber auch der Deckungsbeitrag.'):
     d.waitSeconds>0&&d.availability>0?tr(' Javul az elérhetőség, de nő a várakozás.',' Availability improves, but waits are longer.',' Die Verfügbarkeit steigt, aber die Wartezeit verlängert sich.'):tr(' Az eredmény erre a szimulált esetre vonatkozik.',' This result applies to this simulated case.',' Das Ergebnis gilt für diesen simulierten Fall.'));
  for(const key of ['waitSeconds','availability','contribution']) $('metrics').append(card(key,a,b,d));
  $('scope').textContent=[[tr('Fizetett nyugta','Paid receipts','Bezahlte Kassenbons'),'paid'],
    [tr('Sorból távozott','Left the queue','Warteschlange verlassen'),'abandoned'],
    [tr('A szimuláció végén még nem fizetett','Unpaid at end of run','Am Simulationsende noch unbezahlt'),'censored'],
    [tr('Helyettesített egység','Substituted units','Ersetzte Stücke'),'substitutes']].map(([label,key])=>label+': '+number(a[key])+' → '+number(b[key])).join(' · ');
  for(const [title,description] of [
    [tr('01 · Bemenet','01 · Inputs','01 · Eingaben'),tr('Fiktív bolttípus, negyedórás érkezések, öt modellezett termék. Rögzített véletlenmag: ','Fictional store type, arrivals in 15-minute slots, five modelled products. Fixed random seed: ','Fiktiver Filialtyp, Ankünfte je 15 Minuten, fünf modellierte Produkte. Fester Zufallsstartwert: ')+seed+'.'],
    [tr('02 · Műszakterv','02 · Shift plan','02 · Schichtplan'),tr(...copy[0])+' · '+p.flexibleMinutes+tr(' / 30 perc. Mindkét beosztást azonos látogatószámmal és vásárlási igényekkel számoltuk ki.',' / 30 min. Traffic and basket inputs are identical.',' / 30 Min. Besucherandrang und Warenkörbe sind als Eingaben identisch.')],
    [tr('03 · Számítás','03 · Calculation','03 · Berechnung'),current.alternative.runId+' · '+tr('Minden nyugtát egyszer számolunk el, tételenkénti bevétellel és beszerzési költséggel.','Each receipt counted once, with line-level revenue and product cost.','Jeder Kassenbon zählt einmal, mit Umsatz und Wareneinsatz je Position.')]
  ]){
    const n=el('div');n.append(el('strong',title),el('span',description));$('trace').append(n);
  }
}
$('store').value=scenario.store;
if(!decision){$('reference').value=scenario.reference;$('reference').addEventListener('change',()=>{scenario.reference=$('reference').value;render();});}
$('store').addEventListener('change',()=>{scenario.store=$('store').value;render();});
node.querySelectorAll('input[name=ff-shift-policy]').forEach(x=>{
 x.checked=x.value===scenario.policy;
 x.addEventListener('change',()=>{if(x.checked){scenario.policy=x.value;render();}});
});
$('export')?.addEventListener('click',()=>{
  const data=JSON.stringify(receipt(current,build()),null,2);
  const link=el('a'); const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  link.href=url;link.download=shiftReceiptName(current);link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
function paintReplay(){
 const target=$('replay-result'), state=node.replayResult;
 if(!target||!state)return;
 target.dataset.status=state.status;
 target.textContent=state.status+' · '+tr(...replayCopy[state.reason])+
   (state.comparisonId?' '+state.comparisonId+'.':'');
}
$('replay-file')?.addEventListener('change',async event=>{
 const input=event.currentTarget,file=input.files?.[0];
 if(!file)return;
 const generation=(node.replayGeneration||0)+1;
 node.replayGeneration=generation;
 let outcome;
 try{
   outcome=file.size>MAX_RECEIPT_BYTES?{status:'FAIL',reason:'tooLarge'}:verifyReceipt(await file.text(),build());
 }catch{outcome={status:'FAIL',reason:'invalidFile'};}
 if(node.replayGeneration!==generation)return;
 node.replayResult=outcome;
 input.value='';
 paintReplay();
});
render();
paintReplay();
  }
});
