import {storeLocation} from './store-locations.mjs';
import {CASES,basketComparison,promotionComparison} from './month-end.mjs?v=20261222-copy1';
import {LocalizedCase,tr,number,money,signed,escape} from './i18n-cases.mjs';
const state={caseId:'mix',run:null};
const ft=n=>money(n,2), diff=n=>(n>0?'+':'')+ft(n);
const explanation={
 MIX_ONLY:['A nyers átlag azért csökkent, mert megváltozott a hétköznapok és hétvégék aránya. Azonos súlyozás mellett nincs eltérés.','The raw average fell because the mix of weekdays and weekends changed. With equal weights, there is no difference.','Der unbereinigte Durchschnitt sank, weil sich der Anteil von Wochentagen und Wochenenden änderte. Bei gleicher Gewichtung gibt es keinen Unterschied.'],
 DESCRIPTIVE_SIGNAL:['Az eltérés azonos súlyozás mellett is látszik. Az okát ebből nem lehet megállapítani, és az sem derül ki, segítene-e egy kedvezmény.','The difference remains with equal weights. This does not tell us what caused it or whether a discount would help.','Der Unterschied bleibt bei gleicher Gewichtung bestehen. Daraus lässt sich weder die Ursache noch die Wirkung eines Rabatts ableiten.'],
 HOLD_RECEIPT_COVERAGE:['Nincs döntés: hiányoznak a hó végi hétvége nyugtái. A hiányzó adat nem nulla.','No decision: month-end weekend receipts are missing. Missing data is not zero.','Keine Entscheidung: Die Kassenbons vom Monatsendwochenende fehlen. Fehlende Daten sind keine Nullwerte.'],
 REJECT_MARGIN:['Ezekkel a feltételekkel nem érdemes bevezetni: nő az eladott mennyiség, de csökken a kategóriafedezet.','Do not launch on these terms: unit sales rise but category contribution falls.','Unter diesen Bedingungen nicht einführen: Der Absatz steigt, aber der Deckungsbeitrag der Kategorie sinkt.'],
 REVIEW_CONTROLLED_TEST:['A következő lépés ellenőrzött bolti teszt, nem azonnali bevezetés.','The next step is a controlled store trial, not an immediate rollout.','Als Nächstes folgt ein kontrollierter Filialtest, keine sofortige Einführung.']
};
const labels={
 mix:[storeLocation('FF-07')+' · Változó hétköznap–hétvége arány',storeLocation('FF-07')+' · Changing weekday/weekend mix',storeLocation('FF-07')+' · Wechselnder Anteil von Wochentagen und Wochenenden'],
 signal:[storeLocation('FF-12')+' · Eltérés azonos súlyozás mellett',storeLocation('FF-12')+' · Difference remains with equal weights',storeLocation('FF-12')+' · Unterschied trotz gleicher Gewichtung'],
 missing:[storeLocation('FF-19')+' · Hiányos nyugtaadat',storeLocation('FF-19')+' · Missing receipt data',storeLocation('FF-19')+' · Unvollständige Kassenbondaten']
};
function line(parent,label,value){
 const row=document.createElement('div'), head=document.createElement('strong'), body=document.createElement('span');
 head.textContent=label;body.textContent=value;row.append(head,body);parent.append(row);
}
customElements.define('ff-month-end',class extends LocalizedCase{
 paintCase(){
  const view=this.getAttribute('view');
  const title={
   forecast:tr('Valóban kisebb a kosárérték hó végén?','Is basket value really lower at month-end?','Ist der Warenkorbwert am Monatsende tatsächlich niedriger?'),
   decision:tr('Megéri a hó végi akció?','Is the month-end promotion worth running?','Lohnt sich die Monatsendaktion?'),
   review:tr('Hó végi akció: vezetői értékelés','Month-end promotion: decision review','Monatsendaktion: Entscheidung prüfen')
  }[view];
  this.innerHTML=`<details class="card ff-shift" ${view==='review'?'open':''}><summary>${title}</summary>
   <p class="ff-shift-source">${tr('A helynevek valódiak, a bolti adatok szimuláltak. Ezekből nem lehet igazolni a fizetésnap vagy életkor hatását.','Real place names, fictional stores and sales data. It does not infer a payday or age effect and does not change your game state.','Reale Ortsnamen, fiktive Filialen und Umsatzdaten. Daraus wird kein Einfluss von Zahltag oder Alter abgeleitet. Der Spielstand bleibt unverändert.')}</p>
   ${view==='forecast'?`<label class="ff-shift-store">${tr('Üzlet','Sample store','Beispielfiliale')}<select data-month="case">${Object.keys(CASES).map(k=>'<option value="'+k+'">'+escape(tr(...labels[k]))+'</option>').join('')}</select></label><p>${tr('Hasonlítsd össze a hó vége előtti 4–14. napot a hónap utolsó három napjával (budapesti idő szerint). Egy kosár egy teljes, fizetett nyugta. Az összevetésben azonos, 50–50 százalékos súlyt kapnak a hétköznapok és a hétvégék.','Compare days 4–14 before month-end with the last three calendar days (Budapest time). Each basket is one complete, paid receipt. The adjusted average gives weekdays and weekends equal weight.','Vergleichen Sie den 4. bis 14. Tag vor Monatsende mit den letzten drei Kalendertagen (Ortszeit Budapest). Ein Warenkorb entspricht einem vollständigen bezahlten Kassenbon. Für den Vergleich werden Wochentage und Wochenenden jeweils mit 50 Prozent gewichtet.')}</p>`:''}
   ${view==='decision'?`<p>${tr('Próbáld ki az akciót az Előrejelzésben kiválasztott üzleten. Mindkét változat ugyanannyi érintett látogatóval számol. A kedvezmény csökkenti az egységenkénti fedezetet, a kihelyezés költségét külön vonjuk le.','Try a promotion at the sample store selected in Forecast. Both scenarios assume the same number of eligible visitors. Unit contribution includes the discount; display costs are deducted separately.','Testen Sie die Aktion für die im Prognosebereich gewählte Beispielfiliale. Beide Varianten rechnen mit gleich vielen teilnahmeberechtigten Besuchern. Der Stückdeckungsbeitrag enthält bereits den Rabatt. Die Platzierungskosten werden separat abgezogen.')}</p><button class="btn btn-blue" type="button" data-month="run">${tr('Akciós próba futtatása','Run promotion trial','Aktionstest starten')}</button>`:''}
   <p data-month="case-label"></p><p data-month="status" role="status"></p><div data-month="numbers" class="trace"></div>
   ${view==='review'?`<button class="btn btn-blue" type="button" data-month="export" hidden>${tr('Hó végi eredmény letöltése · JSON','Download month-end result · JSON','Monatsendergebnis herunterladen · JSON')}</button>`:''}
   </details>`;
  const q=k=>this.querySelector('[data-month="'+k+'"]');
  const paint=()=>{
   const base=basketComparison(state.caseId), report=state.run;
   q('case-label').textContent=tr(...labels[state.caseId]);
   q('numbers').replaceChildren();
   q('status').textContent=view==='forecast'?tr(...explanation[base.reason]):report?tr(...explanation[report.reason]):tr('Ehhez az üzlethez még nem számoltunk akciós eredményt.','No promotion trial has been run for this sample store.','Für diese Beispielfiliale wurde noch kein Aktionstest durchgeführt.');
   if(view==='forecast'){
    const print=b=>b?ft(b.reference)+' → '+ft(b.monthEnd)+' ('+diff(b.delta)+')':tr('Nem számolható','Cannot be calculated','Nicht berechenbar');
    line(q('numbers'),tr('Nyers átlag','Raw average','Unbereinigter Durchschnitt'),print(base.raw));
    line(q('numbers'),tr('Igazított átlag','Adjusted average','Bereinigter Durchschnitt'),print(base.matched));
    if(base.raw){
     const chart=document.createElement('div');chart.className='ff-month-chart';chart.setAttribute('aria-hidden','true');
     for(const [label,pair] of [[tr('Nyers','Raw','Unbereinigt'),base.raw],[tr('Igazított','Adjusted','Bereinigt'),base.matched]]){
      const group=document.createElement('div'), head=document.createElement('strong');
      head.textContent=label;group.append(head);
      for(const [period,value] of [[tr('Viszonyítási időszak','Reference period','Vergleichszeitraum'),pair.reference],[tr('Hó vége','Month-end','Monatsende'),pair.monthEnd]]){
       const row=document.createElement('div'), name=document.createElement('span'), track=document.createElement('span'), bar=document.createElement('i');
       row.className='ff-month-bar';name.textContent=period;bar.style.width=(100*value/4000)+'%';track.append(bar);row.append(name,track);group.append(row);
      }
      chart.append(group);
     }
     const scale=document.createElement('small');scale.textContent=tr('Közös skála: ','Shared scale: ','Gemeinsame Skala: ')+'0–'+ft(4000)+tr(' / kosár',' per basket',' je Warenkorb');chart.append(scale);
     q('numbers').append(chart);
    }
    const periods={reference:tr('Hó vége előtt 4–14 nappal','4–14 days before month-end','4–14 Tage vor Monatsende'),monthEnd:tr('A hónap utolsó 3 napja','Last 3 days of the month','Letzte 3 Tage des Monats')};
    for(const [p,b] of Object.entries(base.buckets))line(q('numbers'),periods[p]+tr(' · nyugták',' · receipts',' · Kassenbons'),b.map((x,i)=>(i?tr('hétvége: ','weekend: ','Wochenende: '):tr('hétköznap: ','weekday: ','Wochentag: '))+(x.completePaidReceipts===null?tr('nincs adat','no data','keine Daten'):number(x.completePaidReceipts))).join(' · '));
    line(q('numbers'),tr('Vásárlási arány','Purchase conversion','Kaufquote'),tr('Nem számolható: nincs mért bolti belépésszám.','Cannot be calculated: store entries were not measured.','Nicht berechenbar: Filialeintritte wurden nicht gemessen.'));
   }
   if(q('export'))q('export').hidden=!report;
   if(view==='forecast'||!report?.result)return;
   const {control,treatment,unitsDelta,netDeltaFt,breakEvenUnits}=report.result;
   line(q('numbers'),tr('Jogosult látogatók (modell)','Eligible visitors (modelled)','Teilnahmeberechtigte Besucher (Modell)'),number(control.eligibleVisitors)+' / '+number(treatment.eligibleVisitors));
   line(q('numbers'),tr('Eladott mennyiség','Units sold','Absatzmenge'),number(control.units)+' → '+number(treatment.units)+' ('+signed(unitsDelta)+')');
   line(q('numbers'),tr('Nettó hozzájárulás','Net contribution','Nettodeckungsbeitrag'),ft(control.netFt)+' → '+ft(treatment.netFt)+' ('+diff(netDeltaFt)+')');
   line(q('numbers'),tr('Hozzájárulás látogatónként','Contribution per visitor','Deckungsbeitrag je Besucher'),ft(control.netPerVisitorFt)+' → '+ft(treatment.netPerVisitorFt));
   const u=number(breakEvenUnits);
   line(q('numbers'),tr('Megtérülési küszöb','Break-even threshold','Gewinnschwelle'),tr(`Ennél a kedvezménynél és költségnél legalább ${u} darabot kell eladni.`,`Sell at least ${u} units at this discount and cost.`,`Bei diesem Rabatt und diesen Kosten sind mindestens ${u} verkaufte Stück nötig.`));
  };
  if(q('case')){
   q('case').value=state.caseId;
   q('case').addEventListener('change',()=>{state.caseId=q('case').value;state.run=null;paint();});
  }
  q('run')?.addEventListener('click',()=>{state.run=promotionComparison(state.caseId);paint();});
  q('export')?.addEventListener('click',()=>{
   if(!state.run)return;
   const a=document.createElement('a'), url=URL.createObjectURL(new Blob([JSON.stringify(state.run,null,2)],{type:'application/json'}));
   a.href=url;a.download='fresh-forecast-'+state.run.diagnostic.fixtureVersion+'-'+state.caseId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
  });
  paint();
 }
});
