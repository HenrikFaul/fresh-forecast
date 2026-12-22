import {PILOT_PROFILES,premiumPilot} from './assortment-pilot.mjs?v=20261221-monthend1';
import {LocalizedCase,tr,number,money,percent,escape} from './i18n-cases.mjs';
const selection={profile:'mixed',design:'assortment',result:null};
const int=x=>number(x,0);
const profiles={
 mixed:['Városi üzlet · mérsékelt érdeklődés','Urban store · moderate interest','Stadtfiliale · mäßiges Interesse'],
 scarce:['Lakóövezeti üzlet · kevés polchely','Residential store · limited shelf space','Filiale im Wohngebiet · wenig Regalfläche'],
 short:['Próbaüzlet · hét megfigyelt nap','Trial store · seven days of observations','Testfiliale · sieben Beobachtungstage']
};
const verdicts={
 HOLD_SAMPLE:['Nincs ajánlás: kevés az összevethető boltnap vagy a látogató.','No recommendation: too few matched store days or visitors.','Keine Empfehlung: zu wenige vergleichbare Filialtage oder Besucher.'],
 HOLD_SHELF:['Nincs ajánlás: túl gyakran elfogy a prémiumtermék. Előbb biztosítani kell az ellátását.','No recommendation: the premium item sells out too often. Improve shelf availability first.','Keine Empfehlung: Der Premiumartikel ist zu oft ausverkauft. Zuerst die Verfügbarkeit sichern.'],
 HOLD_MARGIN:['A mintában a teszt leállítása indokolt: még a kedvező becslés sem éri el a fedezeti küszöböt.','Stop the trial in this example: even the upper estimate falls below the contribution threshold.','Im Beispiel ist ein Teststopp sinnvoll: Selbst die obere Schätzung bleibt unter der Deckungsbeitragsschwelle.'],
 CONTINUE_MEASURING:['Mérj tovább: a becsült tartomány a fedezeti küszöb alá és fölé is nyúlik.','Keep measuring: the estimated range spans the contribution threshold.','Weiter messen: Der geschätzte Bereich reicht unter und über die Deckungsbeitragsschwelle.'],
 REVIEW_EXPANSION:['A szimuláció alapján érdemes külön döntésre előkészíteni a bővítést.','The simulation supports preparing an expansion proposal for separate approval.','Die Simulation spricht dafür, eine Ausweitung zur gesonderten Freigabe vorzubereiten.'],
 PLACEBO:['Kontrollpróba: egyik csoportban sincs új termék. Az eltérés a szimulált minták természetes ingadozása.','Placebo check: neither group gets a new item. The difference is sampling variation in the simulation.','Placebotest: Keine Gruppe erhält einen neuen Artikel. Der Unterschied entsteht durch Stichprobenschwankungen in der Simulation.']
};
function line(parent,head,value){
 const row=document.createElement('div'), label=document.createElement('strong'), text=document.createElement('span');
 label.textContent=head;text.textContent=value;row.append(label,text);parent.append(row);
}
customElements.define('ff-assortment-pilot',class extends LocalizedCase{
 paintCase(){
  const setup=this.getAttribute('view')==='setup';
  this.innerHTML=`<details class="card ff-shift" ${setup?'':'open'}><summary>${setup?tr('Megéri új prémiumterméket felvenni?','Is a new premium item worth stocking?','Lohnt sich ein neuer Premiumartikel?'):tr('Prémiumtermék-teszt: vezetői értékelés','Premium item trial: decision review','Premiumartikeltest: Entscheidung prüfen')}</summary>
   <p class="ff-shift-source">${tr('A kísérlet kitalált üzletnapok adataival fut. Nem változtatja meg a háromnapos próba beállításait vagy pontszámát.','Simulated store days, not a real trial. The trial does not change your game settings or score.','Simulierte Filialtage, kein echter Versuch. Der Test ändert weder Spieleinstellungen noch Punktzahl.')}</p>
   ${setup?`<p>${tr('Válassz üzlettípust, majd nézd meg, megéri-e új prémiumterméket felvenni a jelenlegi választékba. A számítás figyelembe veszi a kihelyezési költséget, a selejtet és a más termékektől elvont eladásokat.','Choose a store type and check whether adding a premium item would improve on the standard range. The result accounts for displaced sales, waste and display costs.','Wählen Sie einen Filialtyp und prüfen Sie, ob ein Premiumartikel das Standardsortiment verbessert. Die Rechnung berücksichtigt verdrängte Verkäufe, Abschriften und Platzierungskosten.')}</p>
   <label class="ff-shift-store">${tr('Üzlettípus','Store type','Filialtyp')}<select data-pilot="profile">${Object.keys(PILOT_PROFILES).map(k=>'<option value="'+k+'">'+escape(tr(...profiles[k]))+'</option>').join('')}</select></label>
   <label class="ff-shift-store">${tr('Tesztváltozat','Trial design','Testaufbau')}<select data-pilot="design"><option value="assortment">${tr('Prémiumtermékkel / nélküle','With / without premium item','Mit / ohne Premiumartikel')}</option><option value="placebo">${tr('Kontrollpróba: mindkét csoportban a meglévő választék','Placebo: standard range in both groups','Placebo: zweimal Standardsortiment')}</option></select></label>
   <button class="btn btn-blue" type="button" data-pilot="run">${tr('Prémiumteszt futtatása','Run premium item trial','Premiumartikeltest starten')}</button>`:`<p>${tr('Itt látod a Döntések nézetben lefuttatott teszt eredményét.','Review the trial you ran in Decisions.','Hier siehst du das Ergebnis des Tests aus dem Bereich Entscheidungen.')}</p>`}
   <p data-pilot="state" role="status"></p><div data-pilot="numbers" class="trace"></div></details>`;
  const q=k=>this.querySelector('[data-pilot="'+k+'"]');
  const paint=()=>{
   const r=selection.result;
   q('numbers').replaceChildren();
   q('state').textContent=r?tr(...verdicts[r.verdict]):tr('Még nem futott le prémiumteszt.','No premium item trial has been run yet.','Es wurde noch kein Premiumartikeltest durchgeführt.');
   if(!r)return;
   const a=int(r.control.exposures), b=int(r.treatment.exposures), d=int(r.blocks.length);
   line(q('numbers'),tr('Minta','Sample','Stichprobe'),tr(`${d} páros nap · ${a} kontroll- és ${b} tesztlátogató`,`${d} matched days · ${a} control and ${b} test visitors`,`${d} vergleichbare Tage · ${a} Besucher in der Kontroll- und ${b} in der Testgruppe`));
   line(q('numbers'),tr('Kategóriafedezet','Category contribution','Deckungsbeitrag der Kategorie'),tr('Kontroll: ','Control: ','Kontrolle: ')+money(r.control.profit)+' · '+tr('Teszt: ','Trial: ','Test: ')+money(r.treatment.profit));
   line(q('numbers'),tr('Becsült különbség látogatónként','Estimated difference per visitor','Geschätzter Unterschied je Besucher'),money(r.difference)+' · '+tr('becsült tartomány: ','estimated range: ','Schätzbereich: ')+money(r.interval[0])+' … '+money(r.interval[1]));
   line(q('numbers'),tr('Kielégített prémiumtermék-kereslet aránya','Share of premium demand fulfilled','Anteil der gedeckten Premiumnachfrage'),r.availability===null?tr('A kontrollpróbában nem értelmezhető.','Not applicable to the placebo check.','Beim Placebotest nicht anwendbar.'):percent(100*r.availability)+' · '+tr('minimum ','minimum ','Mindestwert ')+percent(100*r.limits.availability));
   if(r.availability!==null){
    const requested=r.blocks.reduce((sum,b)=>sum+b.requested,0), shortageDays=r.blocks.filter(b=>b.premiumSold<b.requested).length;
    const sold=int(r.treatment.premium), total=int(requested), shortage=int(shortageDays);
    line(q('numbers'),tr('Teljesített prémiumigény','Premium demand fulfilled','Gedeckte Premiumnachfrage'),tr(`${sold} / ${total} egység · ${shortage} / ${d} napon volt hiány`,`${sold} / ${total} units · stock ran short on ${shortage} / ${d} days`,`${sold} / ${total} Stück · Fehlbestand an ${shortage} / ${d} Tagen`));
   }
   line(q('numbers'),tr('Prémiumtermék-eladás / kiváltott vásárlás / selejt','Premium sales / displaced sales / waste','Premiumverkäufe / verdrängte Verkäufe / Abschriften'),[r.treatment.premium,r.treatment.displaced,r.treatment.discard].map(int).join(' / ')+tr(' db',' units',' Stück'));
   const days=int(r.limits.days), visitors=int(r.limits.exposure), margin=money(r.limits.margin);
   line(q('numbers'),tr('Előre rögzített küszöbök','Predefined thresholds','Vorab festgelegte Schwellenwerte'),tr(`${days} páros nap, ${visitors} látogató csoportonként, +${margin} / látogató`,`${days} matched days, ${visitors} visitors per group, +${margin} per visitor`,`${days} vergleichbare Tage, ${visitors} Besucher je Gruppe, +${margin} je Besucher`));
  };
  if(setup){
   q('profile').value=selection.profile;q('design').value=selection.design;
   q('profile').addEventListener('change',()=>{selection.profile=q('profile').value;selection.result=null;paint();});
   q('design').addEventListener('change',()=>{selection.design=q('design').value;selection.result=null;paint();});
   q('run').addEventListener('click',()=>{selection.result=premiumPilot(selection.profile,selection.design);paint();});
  }
  paint();
 }
});
