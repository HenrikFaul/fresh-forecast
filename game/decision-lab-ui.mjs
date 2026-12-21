import {STORES,PRODUCTS,POLICIES,locationComparison,shiftReceiptName,compare,receipt,basketProfile} from './decision-lab-engine.mjs?v=20261221-locations1';
const seed=42;
const scenario={store:'ff-07',reference:'ff-12',policy:'cashier'};
customElements.define('ff-shift-panel',class extends HTMLElement {
  connectedCallback(){
    if(this.firstChild)return;
    const node=this;
    const decision=node.getAttribute('view')==='decision';
    const common=`<label class="ff-shift-store">Mintabolt<select data-shift="store">
      <option value="ff-07">07 · Városi csomópont</option><option value="ff-12">12 · Lakónegyed</option>
      <option value="ff-25">25 · Korlátozott műszak</option><option value="ff-19">19 · Hiányos adatok</option>
    </select></label>`;
    node.innerHTML=`<details class="card ff-shift" open><summary>${decision?'Péntek, 16:00 · Műszaktervek összehasonlítása':'Péntek, 16:00 · Bolti csúcsterhelés'}</summary>
      <p class="ff-shift-source">Szintetikus minta · 15:15–17:15 · Nem írja át a pilot előrejelzését, rendelését vagy műszakját.</p>
      ${common}${decision?`
      <fieldset class="choices"><legend>Szabadon átcsoportosítható munkaidő: 30 perc</legend>
        <label><input type="radio" name="ff-shift-policy" value="cashier"> Plusz kassza <small>16:00–16:30</small></label>
        <label><input type="radio" name="ff-shift-policy" value="refill"> Korábbi feltöltés <small>15:56</small></label>
        <label><input type="radio" name="ff-shift-policy" value="balanced"> Megosztott kapacitás <small>15 + 15 perc</small></label>
      </fieldset>
      <p data-shift="decision-status" role="status"></p><div data-shift="metrics" class="metrics"></div>
      <p data-shift="scope" class="ff-shift-source"></p>
      <details data-shift="basket-insights" hidden><summary>Kosarak és műszak alakulása</summary>
       <div data-shift="basket-summary" class="trace"></div><p data-shift="basket-pairs"></p>
       <p class="ff-shift-source">Együtt vásárolt termékek, nem oksági állítás.</p><div data-shift="ops-slots" class="trace"></div></details>
      <details><summary>Számítás és ellenőrzés</summary><div data-shift="trace" class="trace"></div>
       <dl><dt>Soridő P90</dt><dd>A fizető vásárlók nagyjából 90%-a eddig vagy ennél rövidebb ideig várt a kiszolgálás kezdetéig.</dd>
       <dt>Elérhetőség</dt><dd>Az azonnal megtalált kért egységek aránya; a helyettesítés külön tétel.</dd>
       <dt>Nettó hozzájárulás</dt><dd>Nyugtabevétel mínusz beszerzés és többletmunka; nem üzleti profit.</dd></dl>
       <button class="btn btn-blue" type="button" data-shift="export">Futás letöltése · JSON</button></details>
      `:`
      <label class="ff-shift-store">Összehasonlított bolt<select data-shift="reference">
        <option value="ff-07">07 · Városi csomópont</option><option value="ff-12">12 · Lakónegyed</option>
        <option value="ff-25">25 · Korlátozott műszak</option><option value="ff-19">19 · Hiányos adatok</option>
      </select></label>
      <p><b data-shift="catchment"></b> · <span data-shift="drivers"></span></p>
      <p data-shift="axis" class="ff-shift-source"></p>
      <div data-shift="chart" class="chart" aria-label="Negyedórás szintetikus látogatószám"></div>
      <div data-shift="locations" class="trace"></div>
      <p class="ff-shift-source">Negyedórás P90, boltonként 21 szintetikus próba. Kék: kiválasztott mintabolt; narancs: összehasonlított bolt. A kártyák azonos plusz kasszás tervet hasonlítanak az adott bolt alapműszakához. A lokáció forgatókönyv-bemenet, nem mért hatás. A műszakváltozatok a következő, meglévő döntési képernyőn érhetők el.</p>
      `}</details>`;
    const $=(key)=>node.querySelector('[data-shift="'+key+'"]');

const number=new Intl.NumberFormat('hu-HU',{maximumFractionDigits:1});
let current;
function el(tag,txt,cls){
  const n=document.createElement(tag); if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;
}
function fmt(v,unit){return Number.isFinite(v)?number.format(v)+unit:'Nincs becslés';}
function delta(v,unit){return Number.isFinite(v)?(v>0?'+':'')+fmt(v,unit):'Nem összevethető';}
function graph(store){
  const pair=locationComparison(store,scenario.reference,seed);
  $('axis').textContent='Közös skála: 0–'+pair.scale+' látogató / 15 perc · nincs boltonkénti átméretezés';
  $('chart').replaceChildren();$('locations').replaceChildren();
  $('chart').dataset.scale=String(pair.scale);
  pair.a.forecast.forEach(({time,p90},index)=>{
    const other=pair.b.forecast[index].p90;
    const col=el('div',undefined,'slot');
    col.setAttribute('role','img');
    col.setAttribute('aria-label',time+' · '+pair.a.label+': P90 '+p90+' · '+pair.b.label+': P90 '+other);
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
    summary.append(el('strong',entry.label),el('span','Csúcs: '+peak.time+' · P90 '+peak.p90+' látogató'));
    if(test.status==='READY'){
      summary.append(el('span','Kasszasor P90: '+fmt(test.baseline.metrics.waitSeconds,' mp')+' → '+fmt(test.alternative.metrics.waitSeconds,' mp')),
       el('span','Plusz kassza: '+fmt(test.alternative.metrics.staffingCost,' Ft')+' · hozzájárulás '+delta(test.difference.contribution,' Ft')));
    }else{
      summary.append(el('span',entry.dataReady?'Nincs ajánlás: nem áll rendelkezésre kasszára jogosult munkatárs.':'Nincs ajánlás: hiányos készletadat; a forgalom csak példaprofil.'));
    }
    $('locations').append(summary);
  }
}
function card(key,a,b,d){
  const settings={
    waitSeconds:['Soridő · P90',' mp',1,-1],
    availability:['Kért áru elérhetősége','%',100,1],
    contribution:['Nettó hozzájárulás',' Ft',1,1]
  };
  const [name,unit,scale,direction]=settings[key];
  const oldVal=a[key]===null?null:a[key]*scale, newVal=b[key]===null?null:b[key]*scale;
  const diff=d[key]===null?null:d[key]*scale, mood=diff===null||diff===0?'flat': diff*direction>0?'good':'bad';
  const n=el('article',undefined,'metric');
  n.append(el('h3',name),el('strong',fmt(newVal,unit)),el('div','Alap: '+fmt(oldVal,unit),'base'),el('p',delta(diff,key==='availability'?' százalékpont':unit)+' az alaphoz képest','delta '+mood));
  return n;
}
function showBaskets(result) {
  const b=basketProfile(result.ledger), chart=$('basket-summary'), slots=$('ops-slots');
  chart.replaceChildren();slots.replaceChildren();
  for(const [label,value] of [['Kosárérték · P10',b.p10],['Kosárérték · medián',b.p50],['Kosárérték · P90',b.p90]]){
    const d=el('div');d.append(el('strong',label),el('span',fmt(value,' Ft')));chart.append(d);
  }
  const pair=b.links[0], sku=(id)=>PRODUCTS.find(p=>p.id===id)?.label||id;
  $('basket-pairs').textContent=pair?
    'Leggyakoribb megjelenített pár: '+sku(pair.left)+' + '+sku(pair.right)+' · '+pair.joint+' / '+b.n+' fizetett kosár · lift '+fmt(pair.lift,'×')+'.':
    'Nincs elegendő közös előfordulás a termékpárok bemutatásához (minimum 30 kosár és 10 közös előfordulás).';
  for(const row of result.reviewed){
    const d=el('div'); d.append(el('strong',row.time),el('small',row.availableTills+' kassza'),el('small',row.queueLength+' várakozó'));slots.append(d);
  }
}
function render(){
  const store=scenario.store,s=STORES[store],policy=scenario.policy,p=POLICIES[policy];
  if(!decision){
    $('catchment').textContent=s.context;$('drivers').textContent=s.drivers.join(' · ');graph(store);return;
  }
  current=compare(store,seed,policy);
  $('metrics').replaceChildren();$('trace').replaceChildren();$('scope').textContent='';
  const status=$('decision-status');
  const held=current.status!=='READY';
  status.classList.toggle('hold',held);
  $('basket-insights').hidden=held;
  $('export').disabled=false;
  if(held){
    const reason=current.alternative.reason||current.baseline.reason;
    const reasons={
      HOLD_STALE_STOCK:['készletbemenet','A készletadat nem elég friss. Az érkezési grafikon csak a szintetikus példaprofil.'],
      HOLD_NO_CASHIER_CERTIFICATION:['műszakkorlát','Nincs átirányítható, kasszára jogosult munkatárs. A korábbi feltöltés külön kipróbálható.'],
      HOLD_STAFF_CAPACITY:['munkaidőkorlát','A terv meghaladja a rendelkezésre álló kapacitást.']
    };
    const [stage,explanation]=reasons[reason]||['nem végrehajtható terv','A változat nem futtatható.'];
    status.textContent='Nincs ajánlás: '+explanation;
    const n=el('div');n.append(el('strong','HOLD · '+stage),el('span','Nincs összevethető KPI erre a változatra.'));
    $('trace').append(n);return;
  }
  const a=current.baseline.metrics,b=current.alternative.metrics,d=current.difference;
  showBaskets(current.alternative);
  status.textContent=p.desc+' Végrehajtási költség: '+fmt(b.staffingCost,' Ft')+'.'+
    (d.waitSeconds<0&&d.contribution<0?' Ebben a próbában kisebb a várakozás, de alacsonyabb a hozzájárulás.':
     d.waitSeconds>0&&d.availability>0?' Ebben a próbában javul az elérhetőség, de nő a várakozás.':' Az eredmény erre a szintetikus esetre vonatkozik.');
  for(const key of ['waitSeconds','availability','contribution']) $('metrics').append(card(key,a,b,d));
  $('scope').textContent='Fizetett nyugta: '+a.paid+' → '+b.paid+' · Sorból távozott: '+a.abandoned+' → '+b.abandoned+' · Időablakon túlnyúló: '+a.censored+' → '+b.censored+' · Helyettesített egység: '+a.substitutes+' → '+b.substitutes;
  for(const [title,description] of [
    ['01 · Adat','Fiktív bolttípus, negyedórás érkezések, öt modellezett termék. Seed: '+seed+'.'],
    ['02 · Operatív terv',p.label+' · '+p.flexibleMinutes+' / 30 perc mozgástér. A forgalmi és kosárbemenet nem változott.'],
    ['03 · Számítás',current.alternative.runId+' · Egyszer könyvelt nyugták, tételszintű bevétel és beszerzési ár.']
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
  const data=JSON.stringify(receipt(current),null,2);
  const link=el('a'); const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  link.href=url;link.download=shiftReceiptName(current);link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
});
render();
  }
});
