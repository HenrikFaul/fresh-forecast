import {makeRetailData,STORES,AGE_GROUPS} from './retail-sample.mjs';
import {MAX_PROMOTION_UPLIFT,SEGMENTS,productMix,assortmentRanking,monthEndSignal,promotionScenario} from './retail-segments.mjs';
import {LocalizedCase,tr,number,money,percent,escape} from './i18n-cases.mjs';

const state={mixStore:'all',mixAge:'each',store:null,age:'all',tag:'premium',discount:10,uplift:3,setup:2000};
let snapshot, cache;
const dataset=()=>snapshot??=makeRetailData();
function dataViews(){
 if(cache)return cache;
 const {transactions,stores,ageGroups}=dataset(), ids=stores.map(s=>s.id);
 cache={mix:productMix(transactions,ids,['all',...ageGroups]),rank:assortmentRanking(transactions,ids),month:new Map()};
 return cache;
}
function monthFor(store,age){
 const key=store+'|'+age, {month}=dataViews();
 if(!month.has(key))month.set(key,monthEndSignal(dataset().transactions,store,age));
 return month.get(key);
}
const p=n=>percent(n*100), dash='—', amount=n=>n===null?dash:money(n,0);
const ratio=n=>n===null?dash:p(n);
const deltaFt=n=>n===null?dash:(n>0?'+':'')+amount(n);
const between=(range,format)=>range?range.map(format).join(' … '):dash;
const titles={
 mix:()=>tr('Mit visznek haza az egyes környékeken?','What goes into baskets in each area?','Was landet wo im Warenkorb?'),
 assortment:()=>tr('Melyik boltban érdemes kipróbálni egy új prémiumterméket?','Which store should trial a new premium item?','Welche Filiale eignet sich für einen Premiumartikeltest?'),
 month:()=>tr('Hol kisebb a kosárérték hó végén?','Where are baskets worth less at month-end?','Wo ist der Warenkorbwert am Monatsende niedriger?'),
 promotion:()=>tr('Mekkora többletkereslet fedezné a hó végi akciót?','How much extra demand would cover a month-end promotion?','Wie viel zusätzliche Nachfrage deckt eine Monatsendaktion?')
};
const loc={
 transit:()=>tr('Közlekedési csomópont','Transit hub','Verkehrsknotenpunkt'),
 residential:()=>tr('Lakóövezet','Residential area','Wohngebiet'),
 office:()=>tr('Irodai környék','Office district','Büroviertel'),
 suburban:()=>tr('Külső városrész','Suburban district','Stadtrand')
};
const segment={
 bio:()=>tr('Bio','Organic','Bio'),
 freeFrom:()=>tr('Mentes','Free-from','Frei von'),
 premium:()=>tr('Prémium','Premium','Premium')
};
const allAges=()=>tr('Minden korcsoport','All age groups','Alle Altersgruppen');
const allStores=()=>tr('Minden mintabolt','All example stores','Alle Beispielfilialen');
const storeName=id=>{
 const record=STORES.find(s=>s.id===id);
 return record?id+' · '+record.name+' · '+(loc[record.location]?.()??record.location):id===state.store?id:allStores();
};
const ageName=age=>age==='all'?allAges():age;
const labels={
 store:()=>tr('Mintabolt','Example store','Beispielfiliale'),
 age:()=>tr('Korcsoport','Age group','Altersgruppe'),
 baskets:()=>tr('Kosarak','Baskets','Warenkörbe'),
 days:()=>tr('Mintanapok','Sample days','Stichprobentage'),
 low:()=>tr('Kevés az adat','Insufficient data','Zu wenige Daten'),
 interval:()=>tr('Közelítő 95%-os tartomány','Approximate 95% interval','Näherungsweises 95-%-Intervall')
};
function status(key){
 return {
  insufficient:labels.low(),
  lower:tr('Alacsonyabb','Lower','Niedriger'),
  higher:tr('Magasabb','Higher','Höher'),
  inconclusive:tr('Nem egyértelmű','Inconclusive','Nicht eindeutig')
 }[key];
}
const options=(items,selected,format)=>items.map(item=>'<option value="'+escape(item)+'"'+(item===selected?' selected':'')+'>'+escape(format(item))+'</option>').join('');
const select=(key,label,items,format)=>'<label class="ff-shift-store">'+escape(label)+'<select data-seg-key="'+key+'">'+options(items,state[key],format)+'</select></label>';
const num=(key,label,min,max)=>'<label class="ff-shift-store">'+escape(label)+'<input data-seg-key="'+key+'" type="number" step="1" min="'+min+'" max="'+max+'" value="'+state[key]+'" required></label>';
const row=(label,value)=>'<div><strong>'+escape(label)+'</strong><span>'+escape(value)+'</span></div>';
const table=(caption,headers,rows)=>'<div class="ff-seg-scroll" role="region" tabindex="0" aria-label="'+escape(caption)+'"><table class="ff-seg-table"><caption>'+escape(caption)+'</caption><thead><tr>'+headers.map(s=>'<th scope="col">'+escape(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const th=s=>'<th scope="row">'+escape(s)+'</th>';
const td=s=>'<td>'+escape(s)+'</td>';
function bar(stat){
 if(!stat.n)return td(labels.low());
 return '<td><div class="ff-seg-bar" style="--ff-seg-width:'+Math.round(stat.value*1000)/10+'%"><i aria-hidden="true"></i><strong>'+escape(ratio(stat.value))+'</strong></div><small>'+escape(number(stat.count,0)+' / '+number(stat.n,0))+'</small><small>'+escape(stat.interval?between(stat.interval,p):labels.low())+'</small></td>';
}
function mixBody(){
 const source=dataViews().mix.filter(r=>(state.mixStore==='all'||r.store===state.mixStore)&&
  (state.mixAge==='each'?r.age!=='all':state.mixAge===r.age));
 return '<p>'+escape(tr('A sávok azoknak a kosaraknak az arányát mutatják, amelyekben legalább egy ilyen termék van. A termékek külön csoportba tartoznak; egy kosár több csoportra is számíthat. A tartományok bolti napok szerint számolnak a napi ingadozással.','Bars show the share of baskets containing at least one tagged item. Product groups are exclusive; a basket may count in several groups. Intervals account for day-level clustering.','Die Balken zeigen den Anteil der Warenkörbe mit mindestens einem entsprechend gekennzeichneten Artikel. Artikelgruppen sind getrennt; ein Warenkorb kann in mehreren Gruppen zählen. Die Intervalle berücksichtigen Schwankungen auf Ebene der Verkaufstage.'))+'</p>'+
 table(tr('Kosárarány üzletenként és korcsoportonként','Basket share by store and age group','Warenkorbanteil nach Filiale und Altersgruppe'),[labels.store(),labels.age(),labels.baskets(),labels.days(),...SEGMENTS.map(id=>segment[id]())],
   source.map(r=>'<tr>'+th(storeName(r.store))+td(ageName(r.age))+td(number(r.baskets,0))+td(number(r.days,0))+SEGMENTS.map(id=>bar(r.segments[id])).join('')+'</tr>'))+
 '<p class="ff-seg-note">'+escape(tr('Ebben a mintában üzlettípusonként egy bolt szerepel. A helyszín hatása nem különíthető el a kínálattól, az áraktól, a forgalomtól vagy az akcióktól. A korcsoportok fiktívek, nem egyéni profilok. A tartományhoz legalább 24 nyugta és 6 boltnap kell.','The data has one store per location type. Location effects cannot be separated from assortment, prices, traffic or promotions. Age groups are fictional, not individual profiles. Intervals require at least 24 receipts and six store days.','Je Standorttyp gibt es eine Filiale. Standortwirkungen lassen sich nicht vom Sortiment, von Preisen, Frequenz oder Aktionen trennen. Die Altersgruppen sind fiktiv und keine persönlichen Profile. Intervalle erfordern mindestens 24 Bons und sechs Verkaufstage.'))+'</p>';
}
function assortmentBody(){
 const rank=dataViews().rank, candidate=rank.find(r=>r.adequate);
 const control=rank.find(r=>r.adequate&&r.store!==candidate?.store)?.store;
 const candidateText=candidate?storeName(candidate.store):labels.low();
 return '<div class="ff-seg-cards"><div><small>'+escape(tr('Első tesztjelölt','First trial candidate','Erster Testkandidat'))+'</small><strong>'+escape(candidateText)+'</strong></div><div><small>'+escape(tr('Összevethető kiindulópont keresése','Find a comparable baseline','Vergleichbare Ausgangslage suchen'))+'</small><strong>'+escape(control?storeName(control):dash)+'</strong></div></div>'+
 table(tr('Prémiumot tartalmazó nyugták alapján rangsorolva','Screening ranked by receipts containing premium items','Vorauswahl nach Kassenbons mit Premiumartikeln'),
  [labels.store(),tr('Prémiumos nyugták és arány','Premium receipts and share','Premiumbons und Anteil'),labels.days(),
   tr('Átlag prémiumtermékkel','Average with premium items','Durchschnitt mit Premiumartikeln'),
   tr('Átlag prémiumtermék nélkül','Average without premium items','Durchschnitt ohne Premiumartikel'),
   tr('Mintafeltétel','Sample check','Stichprobenprüfung')],
  rank.map(r=>'<tr>'+th(storeName(r.store))+bar({...r.share,count:r.premium})+td(number(r.share.days,0))+td(amount(r.basketValue))+td(amount(r.otherBasketValue))+td(r.adequate?tr('Elég a rangsorhoz','Enough for screening','Ausreichend für die Vorauswahl'):labels.low())+'</tr>'))+
 '<p>'+escape(tr('A sorrend a prémiumarány közelítő tartományának alsó szélét követi. A rangsorhoz boltonként legalább 80 kosár, 10 boltnap és 12 prémiumos kosár kell. A nagyobb kosárérték nem jelent nagyobb nyitottságot az új termékre: a kiinduló készlet, a forgalom és az ár eltérhet.','Rank uses the lower end of the approximate premium-share interval. Screening needs at least 80 baskets, 10 store days and 12 premium baskets per store. A larger basket does not demonstrate willingness to try a new product: initial stock, traffic and prices may differ.','Für die Rangfolge zählt die Untergrenze des näherungsweisen Intervalls für den Premiumanteil. Je Filiale sind mindestens 80 Warenkörbe, 10 Verkaufstage und 12 Premiumbons erforderlich. Ein höherer Warenkorbwert belegt keine höhere Bereitschaft zum Produkttest: Ausgangsbestand, Frequenz und Preise können abweichen.'))+'</p>'+
 '<p class="ff-seg-note">'+escape(tr('Következő lépés: egyeztess hasonló boltnapokat, egyforma polchelyet és árat, majd véletlenszerűen váltogasd az új és a meglévő kínálatot. Mérd a látogatónkénti kategóriafedezetet, a hiányt, a selejtet és a kiváltott eladásokat. Az itt megjelölt másodlagos helyszín nem igazolt kontroll.','Next: match comparable days, shelf space and price, then randomly alternate the new and existing assortments. Track contribution per visitor, availability, waste and displaced sales. The second location shown is not a validated control.','Nächster Schritt: Vergleichbare Verkaufstage, Regalfläche und Preise abstimmen und neues sowie bestehendes Sortiment zufällig abwechseln. Deckungsbeitrag je Besucher, Verfügbarkeit, Abschriften und verdrängte Verkäufe messen. Der zweite Standort ist keine validierte Kontrolle.'))+'</p>';
}
function monthBody(){
 const {stores,ageGroups}=dataset(), selected=monthFor(state.store,state.age);
 const {periods,adjusted}=selected;
 const caption=tr('Igazított változás: hó vége mínusz viszonyítási időszak','Adjusted change: month-end minus reference','Bereinigte Änderung: Monatsende minus Vergleichszeitraum');
 const matrix=table(caption,[labels.store(),...ageGroups],
  stores.map(s=>'<tr>'+th(storeName(s.id))+ageGroups.map(age=>{
   const r=monthFor(s.id,age);
   return '<td><div class="ff-seg-signal" data-signal="'+r.status+'"><strong>'+escape(status(r.status))+'</strong><span>'+escape(deltaFt(r.adjusted.delta))+'</span></div><small>'+escape(tr('Hó végi n: ','Month-end n: ','n am Monatsende: ')+number(r.periods.end.n,0))+'</small></td>';
  }).join('')+'</tr>'));
 const range=maxValue=>[[tr('Viszonyítási időszak','Reference period','Vergleichszeitraum'),adjusted.reference],
  [tr('Hó vége','Month-end','Monatsende'),adjusted.end]].map(([label,value])=>
  '<div class="ff-seg-value-bar"><span>'+escape(label)+'</span><div class="ff-seg-bar" style="--ff-seg-width:'+(value===null?0:100*value/maxValue)+'%"><i aria-hidden="true"></i><strong>'+escape(amount(value))+'</strong></div></div>').join('');
 const a=periods.reference,b=periods.end;
 const denominator=x=>number(x.n,0)+' / '+number(x.days,0);
 return '<p>'+escape(tr('A hónap utolsó három napját hasonlítsd a hó vége előtti 5–15. naphoz, budapesti naptár szerint. Az igazított összevetés hónapon belül csak a mindkét időszakban szereplő naptípusokat hasonlítja, majd a hónapokat azonos súllyal átlagolja. A jelzés nem bizonyít ok-okozatot vagy fizetésnapi hatást.','Compare the last three calendar days with days 5–15 before month-end, using the Budapest calendar. The adjusted comparison matches available weekday/weekend types within each month, then weights months equally. This does not establish a causal or payday effect.','Verglichen werden die letzten drei Kalendertage mit dem 5. bis 15. Tag vor Monatsende (Kalender für Budapest). Im bereinigten Vergleich werden innerhalb jedes Monats nur in beiden Zeiträumen vorhandene Tagestypen verglichen; anschließend werden die Monate gleich gewichtet. Daraus folgt weder eine Ursache noch ein Zahltagseffekt.'))+'</p>'+
 matrix+
 '<h3>'+escape(storeName(state.store)+' · '+ageName(state.age))+'</h3>'+
 '<div class="ff-seg-cards"><div><small>'+escape(tr('Nyers változás','Unadjusted change','Unbereinigte Änderung'))+'</small><strong>'+escape(a.raw!==null&&b.raw!==null?deltaFt(b.raw-a.raw):dash)+'</strong></div><div><small>'+escape(tr('Igazított változás','Adjusted change','Bereinigte Änderung'))+'</small><strong>'+escape(deltaFt(adjusted.delta))+'</strong></div><div><small>'+escape(labels.interval())+'</small><strong>'+escape(between(adjusted.interval,deltaFt))+'</strong></div></div>'+
 '<div class="ff-seg-periods">'+range(Math.max(1,a.raw??0,b.raw??0,adjusted.reference??0,adjusted.end??0))+'</div>'+
 '<div class="trace">'+row(tr('Nyugták / mintanapok (viszonyítás / hó vége)','Receipts / sample days (reference / month-end)','Bons / Verkaufstage (Vergleich / Monatsende)'),denominator(a)+' · '+denominator(b))+
 row(tr('Összemért hónapok / naptípusok','Matched months / day types','Verglichene Monate / Tagestypen'),number(selected.matches.length,0)+' / '+number(selected.matches.reduce((acc,m)=>acc+m.types,0),0))+
 row(tr('Hétköznap / hétvége: nyugta és nap','Weekdays / weekends: receipts and days','Wochentage / Wochenenden: Bons und Tage'),a.groups.map(denominator).join(' · ')+' → '+b.groups.map(denominator).join(' · '))+'</div>'+
 '<p class="ff-seg-note">'+escape(tr('A tartomány a párosított havi különbségekből készül. Legalább 3 hónap kell; minden összevethető naptípus mindkét időszakában legalább 12 nyugta és 3 nap, vagy ha ennyi nincs a naptárban, az összes lehetséges nap szükséges. A „nem egyértelmű” nem az eltérés hiányát jelenti: a tartományban a nulla is benne van. Két korcsoport eltérő jelzése önmagában nem bizonyít közöttük különbséget. A termékkínálat, akciók és más tényezők nincsenek kiszűrve.','The interval uses matched monthly differences. It needs at least three months, 12 receipts per comparable stratum and three days per stratum (or all possible calendar days when fewer exist). “Inconclusive” does not mean no difference: the interval includes zero. Different labels alone do not establish a difference between two age groups. Assortment, promotions and other factors are not controlled.','Das Intervall beruht auf gepaarten Monatsdifferenzen. Es erfordert mindestens drei Monate, 12 Bons je vergleichbarer Gruppe und drei Tage je Gruppe (oder alle möglichen Kalendertage, falls es weniger gibt). „Nicht eindeutig“ bedeutet nicht, dass es keinen Unterschied gibt: Das Intervall umfasst null. Unterschiedliche Kennzeichnungen allein belegen keinen Unterschied zwischen zwei Altersgruppen. Sortiment, Aktionen und weitere Faktoren sind nicht herausgerechnet.'))+'</p>';
}
function promotionBody(){
 const r=promotionScenario(dataset().transactions,state);
 const source='<p>'+escape(tr('Forgatókönyv, nem előrejelzés: ugyanannyi fizetett kosár mellett a feltételezett többlet a megcélzott kategória vásárlási arányát növeli. A kedvezmény minden ilyen eladott egységre jár, a kihelyezés költsége külön vonódik le. Nem modellezi a helyettesítést, a készlethiányt vagy az üzletbe érkezők számát.','A scenario, not a forecast: total paid baskets stay fixed and the assumed uplift increases the target category’s purchase rate. All target units sold are discounted; display cost is deducted separately. Substitution, stockouts and store visits are not modelled.','Ein Szenario, keine Prognose: Die Zahl bezahlter Warenkörbe bleibt konstant, der angenommene Mehrabsatz erhöht den Käuferanteil für die Zielkategorie. Der Rabatt gilt für alle verkauften Zieleinheiten, die Platzierungskosten werden separat abgezogen. Ersatzkäufe, Fehlbestände und Filialbesuche werden nicht modelliert.'))+'</p>';
 if(!r||!r.adequate)return source+'<p class="ff-seg-note">'+escape(tr('Nincs elég megfigyelés ehhez a számításhoz. Válassz másik mintaboltot vagy korcsoportot.','Not enough observations for this calculation. Select another store or age group.','Für diese Berechnung liegen zu wenige Beobachtungen vor. Wählen Sie eine andere Filiale oder Altersgruppe.'))+'</p>';
 const report=r.delta<0?tr('E feltételek mellett a célkategória fedezete csökken.','Category contribution falls under these assumptions.','Unter diesen Annahmen sinkt der Deckungsbeitrag der Zielkategorie.'):
  tr('E feltételek mellett a célkategória fedezete nem csökken. Ez még nem igazolja az akciót.','Under these assumptions category contribution does not fall. This is not proof the promotion will work.','Unter diesen Annahmen sinkt der Deckungsbeitrag nicht. Das belegt noch nicht die Wirksamkeit der Aktion.');
 const breakEven=r.breakEvenUplift===null?tr('Nem érhető el ebben a modellben','Not reachable in this scenario','In diesem Szenario nicht erreichbar'):number(r.breakEvenUplift,2)+' '+tr('százalékpont','percentage points','Prozentpunkte');
 const outsideControl=r.breakEvenUplift!==null&&r.breakEvenUplift>MAX_PROMOTION_UPLIFT;
 const rangeNote=outsideControl?`<p class="ff-seg-note" data-promo-control-limit>${escape(tr(
   'A nullszaldó a modellben elérhető, de a szükséges többlet kívül van a beállítható tartományon. A felső határ +'+MAX_PROMOTION_UPLIFT+' százalékpont.',
   'Break-even is feasible in the model, but the required uplift exceeds the control range. The upper limit is +'+MAX_PROMOTION_UPLIFT+' percentage points.',
   'Die Gewinnschwelle ist im Modell erreichbar, liegt aber außerhalb des Einstellbereichs. Die Obergrenze beträgt +'+MAX_PROMOTION_UPLIFT+' Prozentpunkte.'))}</p>`:'';
 return source+'<div class="ff-seg-cards"><div><small>'+escape(tr('Célkategória fedezetének változása','Change in target category contribution','Änderung des Deckungsbeitrags der Zielkategorie'))+'</small><strong>'+escape(deltaFt(r.delta))+'</strong></div><div><small>'+escape(tr('Nullszaldóhoz kell','Required to break even','Für die Gewinnschwelle nötig'))+'</small><strong>'+escape(breakEven)+'</strong></div></div>'+rangeNote+
 '<div class="trace">'+
 row(tr('Hó végi nyugták / kiinduló vásárlási arány','Month-end receipts / baseline purchase rate','Bons am Monatsende / Ausgangskäuferanteil'),number(r.eligible,0)+' / '+ratio(r.baseBuyerRate))+
 row(tr('Súlyozott átlagár / költség egységenként','Weighted average price / cost per unit','Gewichteter Durchschnittspreis / Kosten je Stück'),amount(r.itemPrice)+' / '+amount(r.cost))+
 row(tr('Becsült egység: akció nélkül → akcióval','Estimated units: without → with a promotion','Geschätzte Stückzahl: ohne → mit Aktion'),number(r.baselineUnits,1)+' → '+number(r.expectedUnits,1))+
 row(tr('Fedezet: akció nélkül → akcióval','Contribution: without → with a promotion','Deckungsbeitrag: ohne → mit Aktion'),amount(r.baseMargin)+' → '+amount(r.promoMargin))+'</div><p class="ff-seg-note">'+escape(report)+'</p>'+
 '<p>'+escape(tr('Ha teszteled: legyen kontrollidőszak, mérd a kategória teljes fedezetét és a helyettesített termékeket, ne csak a darabszámot. A csoportbontás elemzési célú, nem demográfiai célzás.','If you trial it, use a control period and measure total category contribution and displaced sales, not just units. Groups are analytical breakdowns, not demographic targeting.','Nutzen Sie im Test einen Kontrollzeitraum und messen Sie den Deckungsbeitrag der gesamten Kategorie sowie verdrängte Verkäufe, nicht nur Stückzahlen. Die Gruppen dienen der Analyse, nicht der demografischen Ansprache.'))+'</p>';
}
customElements.define('ff-retail-segments',class extends LocalizedCase{
 paintCase(){
  const view=this.getAttribute('view');
  if(!Object.hasOwn(titles,view)){this.replaceChildren();return;}
  const ageGroups=AGE_GROUPS, ids=STORES.map(r=>r.id);
  if(!ids.includes(state.store))state.store=ids[0];
  const common=()=>select('store',labels.store(),ids,storeName)+select('age',labels.age(),['all',...ageGroups],ageName);
  const controls={
   mix:()=>select('mixStore',labels.store(),['all',...ids],storeName)+select('mixAge',labels.age(),['each','all',...ageGroups],age=>age==='each'?tr('Korcsoportonként','By age group','Nach Altersgruppe'):ageName(age)),
   assortment:()=>'',month:common,
   promotion:()=>common()+select('tag',tr('Termékcsoport','Product group','Artikelgruppe'),SEGMENTS,id=>segment[id]())+
    num('discount',tr('Kedvezmény (%)','Discount (%)','Rabatt (%)'),0,50)+
    num('uplift',tr('Feltételezett többlet (százalékpont)','Assumed uplift (percentage points)','Unterstellte Steigerung (Prozentpunkte)'),0,MAX_PROMOTION_UPLIFT)+
    num('setup',tr('Kihelyezés költsége (Ft)','Display cost (HUF)','Platzierungskosten (HUF)'),0,10000000)
  };
  const embedded=this.hasAttribute('embedded');
  const wrapper=embedded?'section':'details', heading=embedded?'h4':'summary';
  this.innerHTML='<'+wrapper+' class="card ff-shift ff-retail-segments"'+(!embedded&&this.hasAttribute('expanded')?' open':'')+'><'+heading+'>'+escape(titles[view]())+'</'+heading+'>'+
   '<p class="ff-shift-source">'+escape(tr('Szintetikus fizetett nyugták · 2026. szeptember–november · Nem valós bolti adatok, nem módosítja a játékot.','Synthetic paid receipts · September–November 2026 · Not real store data; does not change the game.','Synthetische bezahlte Kassenbons · September bis November 2026 · Keine echten Filialdaten; der Spielstand bleibt unverändert.'))+'</p>'+
   '<div class="ff-seg-controls">'+controls[view]()+'</div><div data-seg-body></div></'+wrapper+'>';
  const content=this.querySelector('[data-seg-body]');
  const draw=()=>{content.innerHTML=({mix:mixBody,assortment:assortmentBody,month:monthBody,promotion:promotionBody})[view]();};
  for(const control of this.querySelectorAll('[data-seg-key]')){
   control.addEventListener('change',()=>{
    if(!control.checkValidity()){control.reportValidity();return;}
    state[control.dataset.segKey]=control.type==='number'?control.valueAsNumber:control.value;
    draw();
   });
  }
  const disclosure=this.querySelector('details');
  const load=()=>{if(disclosure.open&&!content.firstElementChild)draw();};
  if(disclosure){disclosure.addEventListener('toggle',load);load();}
  else draw();
 }
});
