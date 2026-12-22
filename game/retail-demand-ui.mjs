import {clock,trafficPlan,shelfPlan,DAY_GROUPS,demandStores} from './retail-demand.mjs?v=20261222-copy1';
import {SAMPLE,PRODUCTS} from './retail-sample.mjs?v=20261222-copy1';
import {tr,number,percent,money,escape} from './i18n-cases.mjs';
const storeTypes={
 transit:()=>tr('közlekedési csomópont','transit hub','Verkehrsknotenpunkt'),
 residential:()=>tr('lakóövezet','residential area','Wohngebiet'),
 office:()=>tr('irodák környéke','office district','Büroviertel'),
 suburban:()=>tr('külső városrész','suburban district','Stadtrand')
};
const products=Object.fromEntries(PRODUCTS.map(p=>[p.id,p]));
const labels={
 traffic:['Bolti csúcsok és felkészülés','Store peaks and preparation','Stoßzeiten und Vorbereitung'],
 baskets:['Kosárérték és polcfeltöltés','Basket spend and restocking','Warenkorbwert und Regalauffüllung'],
};
const caption={
 traffic:['Mikor indul a roham, és mikorra készüljön a műszak?','When does the rush begin, and when should the team be ready?','Wann beginnt der Andrang, und wann sollte das Team bereit sein?'],
 baskets:['Mit visznek együtt, és melyik polcot érdemes először ellenőrizni?','Which items sell together, and which shelf should the team check first?','Welche Artikel werden gemeinsam gekauft, und welches Regal sollte das Team zuerst prüfen?'],
};
const state={traffic:{store:'FF-07',reference:'FF-12',capacity:18,lead:20,group:'weekday'},baskets:{store:'FF-07',group:'weekday',advance:20}};
const css=`
:host{display:block;min-width:0;margin:18px 0;color:var(--ink,#102a42);font-family:inherit}
*{box-sizing:border-box}
.panel{padding:clamp(16px,3vw,30px);border:1px solid #cad9e8;border-radius:20px;background:#fff;box-shadow:0 10px 24px #153d6111;font-size:15px;line-height:1.55}
h2,h3,p{margin:0}h2{font-size:clamp(25px,3.8vw,40px);line-height:1.12;letter-spacing:-.02em;color:#123963;margin:8px 0 6px}
h3{font-size:1.17rem;line-height:1.25;color:#173b62;margin-bottom:8px}
.badge{font-size:.77rem;display:inline-flex;font-weight:800;letter-spacing:.025em;background:#ffe56c;color:#24374a;border-radius:100px;padding:4px 10px}
.controls{margin:18px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
label{display:flex;flex-direction:column;gap:4px;font-size:.88rem;font-weight:760}
select,input{font:inherit;background:#f6f9fd;color:#102a42;border:1px solid #aebfd0;border-radius:8px;padding:8px;min-height:44px;width:100%}
:focus-visible{outline:2px solid #1e68b0;outline-offset:3px}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,155px),1fr));gap:10px;margin:12px 0 18px}
.metric{padding:11px 12px;border:1px solid #d5e0eb;border-radius:11px;background:#f0f7ff;min-width:0}.metric small,.metric b{display:block}.metric b{font-size:clamp(18px,2.4vw,27px);color:#14497b;overflow-wrap:anywhere}
.block{padding:14px;border:1px solid #d8e2ec;border-radius:12px;min-width:0}
.blocks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}@media(max-width:740px){.blocks{grid-template-columns:minmax(0,1fr)}}
.note{color:#415b76;font-size:.87rem;margin:6px 0}.highlight{background:#fff8dc;border-left:4px solid #d1a329;padding:10px 12px;border-radius:6px;margin:12px 0}
.chart{list-style:none;padding:0;margin:0}
.legend{display:flex;flex-wrap:wrap;gap:10px 16px;font-size:.82rem;margin-bottom:10px}
.key::before{display:inline-block;width:10px;height:10px;background:var(--key);content:'';margin-right:5px;border-radius:3px}
.trafficline{display:grid;grid-template-columns:46px minmax(0,1fr) max-content;gap:8px;align-items:center;font-size:.82rem;padding:4px 0}
.track{background:#e8eff6;position:relative;border-radius:5px;height:27px;min-width:0}
.track i{position:absolute;height:8px;left:0;top:3px;background:#276eae;border-radius:4px;width:var(--value)}
.track i.ref{top:16px;background:#ad6509}
.track i.median{top:3px;background:#123d68;height:8px;border-radius:4px 0 0 4px;box-shadow:1px 0 0 #fff}
.track em{position:absolute;top:0;bottom:0;left:var(--cap);border-left:2px dashed #612a67}
.nums{font-variant-numeric:tabular-nums;font-weight:700;white-space:nowrap}
.bar-line{display:grid;grid-template-columns:minmax(5em,8em) 1fr max-content;gap:8px;font-size:.89rem;align-items:center;padding:4px 0}
.bar-line>span{overflow-wrap:anywhere}
.bar-fill{height:13px;border-radius:6px;background:#e8eff6}.bar-fill i{display:block;width:var(--value);height:100%;border-radius:inherit;background:#2c70ac}
.bar-fill i.green{background:#16847a}
.table-scroll{overflow:auto;max-width:100%;border:1px solid #d7e3ee;border-radius:8px;margin:8px 0}
table{width:100%;border-collapse:collapse;font-size:.83rem;color:#163554}
thead th{background:#eaf3fa}td,th{padding:6px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #dee7ef}
th:first-child{text-align:left}td.low{background:#fff0d0;color:#663d00;font-weight:800}
summary{font-weight:750;color:#164879;cursor:pointer;margin:8px 0;padding:4px 0}
.trend{display:block;width:100%;height:clamp(115px,24vw,180px);margin-top:8px}.trend.spend{height:110px}.ticks{position:relative;font-size:.74rem;height:1.75em;margin:2px 0 10px}.ticks span{position:absolute;left:var(--x);transform:translateX(-50%);white-space:nowrap}.ticks span:first-child{transform:none}.ticks span:last-child{transform:translateX(-100%)}.ticks span:nth-child(even){color:#526a82}.range{font-size:.77rem;display:flex;justify-content:space-between;color:#415b76}
@media(max-width:480px){.ticks span:nth-child(even):not(:last-child){display:none}.ticks span:nth-last-child(2){display:none}}
@media(max-width:480px){.controls,.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.controls label:has(select),.metric:last-child:nth-child(odd){grid-column:1/-1}.controls label{justify-content:space-between}.panel{padding:14px}.metric b{font-size:clamp(17px,5vw,25px)}}
@media(max-width:480px){.trafficline{gap:4px;font-size:.76rem;grid-template-columns:40px minmax(0,1fr) max-content}.bar-line{grid-template-columns:minmax(4em,6.6em) 1fr max-content}.track{height:25px}.block{padding:9px}}
`;
const text=(x)=>escape(x);
const fmt=(x)=>x==null?'—':number(x);
const pct=(x)=>x==null?'—':percent(x*100);
const cash=(x)=>x==null?'—':money(x);

const metric=(label,value)=>`<div class="metric"><small>${text(label)}</small><b>${text(value)}</b></div>`;
const option=(id,label,selected)=>`<option value="${id}"${id===selected?' selected':''}>${text(label)}</option>`;
const storeSelect=(key,label,id)=>`<label>${text(label)}<select data-config="${key}">${demandStores().map(s=>option(s.id,s.name+' · '+storeTypes[s.location](),id)).join('')}</select></label>`;
const bar=(label,value,count,max,green=false)=>`<li class="bar-line"><span>${text(label)}</span><div class="bar-fill" aria-hidden="true"><i ${green?'class="green" ':''}style="--value:${Math.min(100,count/Math.max(1,max)*100)}%"></i></div><b>${text(value)}</b></li>`;
const sku=(id)=>{const p=products[id];return p?tr(p.nameHu,p.nameEn,p.nameDe):id;};
const groups={all:()=>tr('Minden nap','All days','Alle Tage'),weekday:()=>tr('Hétköznap','Weekdays','Werktage (Mo–Fr)'),weekend:()=>tr('Hétvége','Weekends','Wochenende')};
const groupSelect=(selected)=>`<label>${tr('Naptípus','Day type','Tagestyp')}<select data-config="group">${DAY_GROUPS.map(key=>option(key,groups[key](),selected)).join('')}</select></label>`;
const legend=(color,label)=>`<span class="key" style="--key:${color}">${text(label)}</span>`;

function trafficUI(s){
 const r=trafficPlan(s.store,s.reference,s.capacity,s.lead,s.group);
 const ratio=(n)=>n/r.scale*100;
 const points=(key)=>r.rows.map((row,i)=>[(i/Math.max(1,r.rows.length-1))*560,104-100*row[key]/r.scale].join(',')).join(' ');
 const threshold=104-100*r.capacity/r.scale;
 const viewHours=r.rows.map((row,i)=>({...row,x:i/Math.max(1,r.rows.length-1)*100})).filter((row,i)=>(i%8===0&&i<r.rows.length-4)||i===r.rows.length-1);
 const context=tr('A grafikonok azonos skálán mutatják a teljes nyitvatartást. A részletes nézet a P90 alapján legforgalmasabb időszakot emeli ki.','Full opening hours, shared scale. The detailed bars zoom in on the highest P90.','Gesamte Öffnungszeit, gemeinsame Skala. Die Detailbalken zeigen den Zeitraum rund um das höchste P90.');
 return `<div class="metrics" role="status">${metric(tr('Csúcsterhelés · P90','Peak load · P90','Spitzenlast · P90'),r.peak?r.peak.time+' · '+fmt(r.peak.p90):'—')}
 ${metric(tr('Küszöb feletti negyedórák','Intervals above threshold','Viertelstunden über Schwelle'),fmt(r.overSlots)+' / '+fmt(r.rows.length))}
 ${metric(tr('Első felkészülési idő','First preparation time','Erster Vorbereitungszeitpunkt'),r.earliestPrepare??tr('Nincs jelzés','No alert','Kein Hinweis'))}</div>
 <div class="block"><h3>${tr('Érkezők negyedóránként','Arrivals per 15 minutes','Ankünfte je 15 Minuten')}</h3>
 <div class="legend">${legend('#123d68',tr('Medián (P50)','Median (P50)','Median (P50)'))}${legend('#276eae',tr('Kiválasztott bolt P90','Selected store P90','Ausgewählte Filiale P90'))}${legend('#ad6509',tr('Viszonyítási bolt P90','Comparison store P90','Vergleichsfiliale P90'))}${legend('#612a67',tr('Tervezési küszöb','Planning threshold','Planungsschwelle'))}</div>
 <p class="note">${context}</p>
 <svg class="trend" viewBox="0 0 560 110" preserveAspectRatio="none" aria-hidden="true">
   <path d="M0 104H560 M0 54H560 M0 4H560" fill="none" stroke="#dbe5ed" vector-effect="non-scaling-stroke"/>
   <line x1="0" x2="560" y1="${threshold}" y2="${threshold}" stroke="#612a67" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
   <polyline points="${points('referenceP90')}" fill="none" stroke="#ad6509" stroke-width="2" vector-effect="non-scaling-stroke"/>
   <polyline points="${points('p90')}" fill="none" stroke="#276eae" stroke-width="2" vector-effect="non-scaling-stroke"/>
   <polyline points="${points('p50')}" fill="none" stroke="#123d68" stroke-width="1.2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>
 </svg><div class="ticks" aria-hidden="true">${viewHours.map(x=>'<span style="--x:'+x.x+'%">'+x.time+'</span>').join('')}</div>
 <ol class="chart">${r.detail.map(row=>`<li class="trafficline"><b>${row.time}</b><div class="track" aria-hidden="true" style="--cap:${ratio(r.capacity)}%"><i style="--value:${ratio(row.p90)}%"></i><i class="median" style="--value:${ratio(row.p50)}%"></i><i class="ref" style="--value:${ratio(row.referenceP90)}%"></i><em></em></div><span class="nums" aria-label="P50 ${row.p50}, P90 ${row.p90}; ${text(tr('viszonyítás P90','comparison P90','Vergleich P90'))} ${row.referenceP90}">${row.p50} / ${row.p90} · ${row.referenceP90}</span></li>`).join('')}</ol>
 <p class="note">${tr('Függőleges skála: ','Vertical scale: ','Vertikale Skala: ')} 0–${fmt(r.scale)}. ${tr('A sorok végén a kiválasztott bolt P50 és P90, illetve az összehasonlított bolt P90 értéke szerepel.','Values: P50 / P90 · comparison P90.','Werte: P50 / P90 · Vergleichs-P90.')}</p>
 <details><summary>${tr('Összes negyedóra · táblázat','All 15-minute slots · table','Alle Viertelstunden · Tabelle')}</summary><div class="table-scroll">
 <table><thead><tr><th scope="col">${tr('Idő','Time','Uhrzeit')}</th><th scope="col">P50</th><th scope="col">P90</th><th scope="col">${tr('Viszonyítás P90','Comparison P90','Vergleich P90')}</th><th scope="col">${tr('Megfigyelt napok','Days observed','Beobachtete Tage')}</th></tr></thead><tbody>${r.rows.map(x=>`<tr><th scope="row">${x.time}</th><td>${fmt(x.p50)}</td><td class="${x.above?'low':''}">${fmt(x.p90)}</td><td>${fmt(x.referenceP90)}</td><td>${fmt(x.n)} / ${fmt(x.referenceN)}</td></tr>`).join('')}</tbody></table></div></details></div>
 ${r.rushWindows.length?`<div class="block" data-rush-windows><h3>${tr('Küszöb feletti idősávok','Above-threshold windows','Zeiträume über dem Schwellenwert')}</h3>
 <ul>${r.rushWindows.map(w=>`<li><strong>${clock(w.startMinute)}–${clock(w.endMinute)}</strong> · ${tr('Felkészülés','Prepare at','Vorbereitung um')} <b>${clock(w.prepMinute)}</b> · P90 ${fmt(w.peakP90)}</li>`).join('')}</ul>
 <p class="note">${tr('A csúcsidőszak az utolsó, küszöbértéket elérő negyedórával zárul. A beállított küszöb nem egy ténylegesen mért pénztári kapacitás.','Each window ends at the end of its final above-threshold slot. The threshold is not measured checkout capacity.','Der Zeitraum endet mit der letzten Viertelstunde über dem Schwellenwert. Der Schwellenwert ist keine gemessene Kassenkapazität.')}</p></div>`:
 `<p class="highlight">${tr('A választott küszöb fölött nincs becsült csúcsidőszak. Ettől még egy működő üzletben kialakulhat sor.','No modelled P90 exceeds the selected threshold. This does not establish that actual staffing would suffice.','Kein modelliertes P90 überschreitet die gewählte Schwelle. Das belegt keine ausreichende tatsächliche Besetzung.')}</p>`}
 <p class="note">${tr('A két bolt szimulált napjainak száma: ','Synthetic sample days at the two stores: ','Synthetische Stichprobentage der beiden Filialen: ')}${fmt(r.primaryDays)} / ${fmt(r.comparisonDays)} · ${SAMPLE.start} – ${SAMPLE.end}. ${tr('A P90 az a látogatószám, amelyet az adott negyedórában a mintanapok mintegy 90%-án nem haladtak meg. A belépők között a vásárlás nélkül távozók is szerepelnek. A bolti helyszínek szerinti eltérések a szimulációból erednek, nem mért helyszínhatások.','P90 is the arrival count not exceeded on roughly 90% of the observed days in that slot. It is not a confidence interval. Location is a model input, not a proven effect; visitors can leave without buying.','P90 ist die Zahl der Ankünfte, die in dieser Viertelstunde an rund 90 % der beobachteten Tage nicht überschritten wurde. Das ist kein Konfidenzintervall. Der Standort ist ein Modelleingang, kein nachgewiesener Effekt; auch Personen ohne Einkauf zählen.')}</p>`;
}

function basketUI(s){
 const r=shelfPlan(s.store,s.group,s.advance);
 if(r.status!=='READY')return `<p class="highlight" role="status">${tr('Ehhez az összehasonlításhoz kevés a rendelkezésre álló nap vagy nyugta.','Not enough store days or paid receipts in this sample.','Nicht genügend Filialtage oder bezahlte Kassenbons in dieser Stichprobe.')}</p>`;
 const b=r.basket;
 const max=(rows)=>Math.max(1,...rows.map(x=>x.n));
 const first=r.priorities.find(x=>x.criticalAt);
 const shelfRows=r.priorities.slice(0,6);
 const snapshots=shelfRows[0]?.exposure.map((x,i)=>({time:x.time,i})).filter((_,i)=>i%4===3)??[];
 const days=r.meanBasketByDate.filter(x=>x.mean!==null);
 const maxSpend=Math.max(1,...days.map(x=>x.mean));
 const spendPoints=days.map((x,i)=>`${i/Math.max(1,days.length-1)*560},${75-x.mean/maxSpend*68}`).join(' ');
 return `<div class="metrics">${metric(tr('Fizetett nyugták','Paid receipts','Bezahlte Kassenbons'),fmt(b.n))}
 ${metric(tr('Medián kosárérték','Median basket spend','Median Warenkorbwert'),cash(b.p50))}
 ${metric(tr('Alsó / felső tized határa','P10 / P90 basket spend','Warenkorbwert P10 / P90'),cash(b.p10)+' / '+cash(b.p90))}</div>
 <div class="blocks">
 <section class="block"><h3>${tr('Kosárérték megoszlása','Basket spend distribution','Verteilung der Warenkorbwerte')}</h3><ul class="chart">${b.bands.map(x=>bar(cash(x.min)+(x.max==null?'+':'–<'+cash(x.max)),fmt(x.n),x.n,max(b.bands))).join('')}</ul><p class="note">${tr('Nyugták száma kosárérték szerint.','Paid receipts by spend band.','Bezahlte Kassenbons je Wertklasse.')}</p></section>
 <section class="block"><h3>${tr('Kosárméret','Basket size','Warenkorbgröße')}</h3><ul class="chart">${b.sizeBands.map(x=>bar(fmt(x.units)+(x.units===6?'+':'')+' '+tr('egység','units','Stück'),fmt(x.n),x.n,max(b.sizeBands),true)).join('')}</ul><p class="note">${tr('A sávok a fizetett nyugták számát mutatják.','Bars count paid receipts.','Die Balken zeigen die Zahl bezahlter Kassenbons.')}</p></section>
 <section class="block"><h3>${tr('Mely termék kerül a kosárba?','Which items make it into the basket?','Welche Artikel landen im Warenkorb?')}</h3><ul class="chart">${[...b.products].sort((a,b)=>b.baskets-a.baskets).slice(0,8).map(x=>bar(sku(x.id),pct(x.reach),x.baskets,b.n)).join('')}</ul><p class="note">${tr('A nyugtákon leggyakrabban előforduló nyolc termék. Egy kosár több termékhez is hozzászámít.','Eight most common products. A basket can count for more than one product.','Acht häufigste Artikel. Ein Warenkorb kann bei mehreren Artikeln zählen.')}</p></section>
 <section class="block"><h3>${tr('Gyakori termékpárok','Common product pairs','Häufige Artikelpaare')}</h3>
 ${b.links.length?`<ul class="chart">${b.links.slice(0,5).map(x=>bar(sku(x.left)+' + '+sku(x.right),fmt(x.joint)+' · '+number(x.lift,2)+'×',x.joint,b.links[0].joint,true)).join('')}</ul>`:`<p>${tr('Nincs elég megfigyelés a termékpárokhoz.','Not enough observations for item pairs.','Nicht genügend Beobachtungen für Artikelpaare.')}</p>`}
 <p class="note">${tr('Közös előfordulások és lift: az elemzéshez legalább 30 nyugta, páronként 10 közös vásárlás kell. Az együttvásárlás nem bizonyítja, hogy egyik termék miatt vették meg a másikat.','Joint receipts · lift. At least 30 receipts and 10 joint purchases per pair. Co-purchase is not causal evidence.','Gemeinsame Kassenbons · Lift. Mindestens 30 Bons und 10 gemeinsame Käufe je Paar. Gemeinsame Käufe belegen keine Ursache.')}</p></section>
 </div>
 <section class="block"><h3>${tr('Átlagos kosárérték naponta','Average basket spend by day','Durchschnittlicher Warenkorbwert je Tag')}</h3>
 <svg class="trend spend" viewBox="0 0 560 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 75H560 M0 41H560 M0 7H560" stroke="#dbe5ed" fill="none" vector-effect="non-scaling-stroke"/><polyline points="${spendPoints}" stroke="#16847a" fill="none" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg><div class="range" aria-hidden="true"><span>${days[0]?.date??''}</span><span>${days.at(-1)?.date??''}</span></div>
 <p class="note">${tr('A diagram minden pontja egy mintanap átlagos kosárértéke. A készlethiány miatt elmaradt vásárlások nem szerepelnek a nyugtákon.','One point per observed day. Paid baskets omit unmet demand.','Ein Punkt je beobachtetem Tag. Bezahlte Warenkörbe erfassen keine unerfüllte Nachfrage.')}</p>
 <details><summary>${tr('Napi átlagok és nyugtaszámok','Daily averages and receipt counts','Tagesmittel und Anzahl Kassenbons')}</summary><div class="table-scroll"><table><thead><tr><th scope="col">${tr('Dátum','Date','Datum')}</th><th scope="col">${tr('Fizetett nyugták','Paid receipts','Bezahlte Kassenbons')}</th><th scope="col">${tr('Átlagos érték','Mean spend','Durchschnittlicher Wert')}</th></tr></thead><tbody>${days.map(x=>`<tr><th scope="row">${x.date}</th><td>${fmt(x.n)}</td><td>${cash(x.mean)}</td></tr>`).join('')}</tbody></table></div></details></section>
 <div class="block"><h3>${tr('Polcfeltöltés: hol kezdjük az ellenőrzést?','Restocking: which shelf should the team check first?','Regalauffüllung: Welches Regal zuerst prüfen?')}</h3>
 <p class="note">${tr('A becslés tele polccal indul, és napközben nem feltételez feltöltést. Az óránként várható maradékot a polckapacitásból az addig eladott mennyiség P90 értékének levonásával számoljuk. Kiemeltük, ha a készlet eléri vagy alulmúlja a beállított tartalékot.','Units by hour: full shelves at opening and no daytime refills; estimated remaining stock is capacity less P90 cumulative paid sales. Inventory at or below reserve is highlighted.','Stück je Stunde: volle Regale bei Öffnung, tagsüber keine Auffüllung; geschätzter Restbestand ist Kapazität abzüglich P90 der kumulierten Verkäufe. Bestand auf oder unter Reserve ist markiert.')}</p>
 <p class="highlight">${first?tr('Ellenőrizd először: ','Check first: ','Zuerst prüfen: ')+text(sku(first.id))+' · '+first.inspectAt+' · '+tr('a modellezett tartalékszint elérése: ','modelled reserve reached at ','modellierte Reserve erreicht um ')+first.criticalAt+'.':tr('A modell egyik vizsgált terméknél sem jelez feltöltési igényt a választott küszöb alapján.','No tracked item reaches its warning level.','Kein beobachteter Artikel erreicht seine Warnschwelle.')}</p>
 <div class="table-scroll" tabindex="0" role="region" aria-label="${tr('Becsült polckészlet táblázat','Estimated shelf stock table','Tabelle zum geschätzten Regalbestand')}"><table><thead><tr><th scope="col">${tr('Termék','Item','Artikel')}</th><th scope="col">${tr('Tartalék','Reserve','Reserve')}</th>${snapshots.map(x=>`<th scope="col">${x.time}</th>`).join('')}</tr></thead><tbody>${shelfRows.map(p=>`<tr><th scope="row">${text(sku(p.id))}</th><td>${fmt(p.reorderPoint)}</td>${snapshots.map(x=>`<td class="${p.exposure[x.i].left<=p.reorderPoint?'low':''}">${fmt(p.exposure[x.i].left)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <details><summary>${tr('Teljes prioritási lista','Full priority list','Vollständige Prioritätenliste')}</summary><div class="table-scroll">
 <table><thead><tr><th scope="col">${tr('Termék','Item','Artikel')}</th><th scope="col">${tr('Polckapacitás','Shelf capacity','Regalkapazität')}</th><th scope="col">${tr('Ellenőrzés kezdete','Begin check','Prüfen ab')}</th><th scope="col">${tr('Kockázatos napok','Days at risk','Tage mit Risiko')}</th></tr></thead><tbody>${r.priorities.map(p=>`<tr><th scope="row">${text(sku(p.id))}</th><td>${fmt(p.capacity)}</td><td>${p.inspectAt??'—'}</td><td>${fmt(p.daysAtRisk)} / ${fmt(r.days)}</td></tr>`).join('')}</tbody></table></div></details>
 <p class="note">${tr('Valódi üzletben feltöltés előtt ellenőrizni kell a polcon és a raktárban lévő készletet, és csak a szabad helyre szabad árut kihelyezni. A diagram tervezési segítség, nem tényleges készletmérés.','Before refilling, count shelf units, check backroom stock and fill only the available space. This is neither an observed stock reading nor an order recommendation.','Zählen Sie vor dem Auffüllen den Regalbestand, prüfen Sie das Lager und füllen Sie nur bis zur freien Kapazität auf. Das ist weder ein gemessener Bestand noch eine Bestellempfehlung.')}</p></div>`;
}

customElements.define('ff-retail-demand',class extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});this.onLocale=()=>this.paint();}
 connectedCallback(){document.addEventListener('ff:locale',this.onLocale);this.paint();}
 disconnectedCallback(){document.removeEventListener('ff:locale',this.onLocale);}
 paint(){
  const kind=this.getAttribute('kind')==='baskets'?'baskets':'traffic',s=state[kind],focused=this.shadowRoot.activeElement?.dataset.config;
  const store=storeSelect('store',tr('Üzlet','Sample store','Beispielfiliale'),s.store);
  this.shadowRoot.innerHTML=`<style>${css}</style><section class="panel" aria-labelledby="title"><span class="badge">${tr('SZIMULÁLT ADATOK','SYNTHETIC CASE','SYNTHETISCHER FALL')}</span>
  <h2 id="title">${tr(...labels[kind])}</h2><p>${tr(...caption[kind])}</p><p class="note">${tr("A helynevek valódiak, az üzletek és a bolti adatok szimuláltak.","Real place names, fictional stores and data.","Reale Ortsnamen, fiktive Filialen und Daten.")}</p>
  <div class="controls">${store}${groupSelect(s.group)}${kind==='traffic'?storeSelect('reference',tr('Összehasonlított üzlet','Comparison store','Vergleichsfiliale'),s.reference)+
   `<label>${tr('Terhelési küszöb (látogató / 15 perc)','Threshold · arrivals / 15 min','Schwelle · Ankünfte / 15 Min.')}<input data-config="capacity" type="number" min="8" max="90" value="${s.capacity}"></label>
   <label>${tr('Felkészülési idő · perc','Lead time · minutes','Vorlaufzeit · Minuten')}<input data-config="lead" type="number" min="5" max="45" value="${s.lead}"></label>`:
   `<label>${tr('Felkészülési idő a polcellenőrzés előtt (perc)','Shelf check lead time · minutes','Vorlauf Regalprüfung · Minuten')}<input data-config="advance" type="number" min="5" max="45" value="${s.advance}"></label>`}</div>
   <div id="output">${kind==='traffic'?trafficUI(s):basketUI(s)}</div></section>`;
  this.shadowRoot.querySelectorAll('[data-config]').forEach(input=>input.onchange=()=>{
   const value=input.type==='number'?input.valueAsNumber:input.value;
   if(!input.checkValidity()||(input.type==='number'&&!Number.isInteger(value))){input.value=s[input.dataset.config];return;}
   s[input.dataset.config]=value;
   this.shadowRoot.querySelector('#output').innerHTML=kind==='traffic'?trafficUI(s):basketUI(s);
  });
  if(focused)this.shadowRoot.querySelector('[data-config="'+focused+'"]')?.focus({preventScroll:true});
 }
});
