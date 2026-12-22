import {LocalizedCase,tr,escape as esc} from './i18n-cases.mjs';
import {SAMPLE} from './retail-sample.mjs';

const options={
  forecast:[
    ['traffic','Mikor várható csúcs?','When does each store peak?','Wann ist der Andrang am größten?','demand','traffic'],
    ['coverage','Hol fedik egymást a vonzáskörzetek?','Where do catchments overlap?','Wo überschneiden sich die Einzugsgebiete?','coverage',null],
    ['mix','Mit tesznek a kosárba?','What goes into the basket?','Was landet im Einkaufskorb?','segments','mix'],
    ['month','Hol látszik hóvégi visszaesés?','Where does spending dip at month-end?','Wo sinken die Ausgaben zum Monatsende?','segments','month'],
  ],
  decision:[
    ['baskets','Mit és mikor töltsünk fel?','What should we restock, and when?','Was sollte wann nachgefüllt werden?','demand','baskets'],
    ['assortment','Hol próbáljunk ki új terméket?','Where should we trial a new product?','Wo lohnt sich ein Produkttest?','segments','assortment'],
    ['bundle','Mi állítható össze a készletből?','What can we bundle from stock?','Welche Pakete sind aus dem Bestand möglich?','bundle',null],
    ['promotion','Megéri-e a hóvégi akció?','Is a month-end promotion worth it?','Lohnt sich eine Monatsendaktion?','segments','promotion'],
  ],
};
const version='20261221-retail2';
const bundleVersion='20261222-plan5';
const imports={
  demand:suffix=>import('./retail-demand-ui.mjs?v='+version+suffix),
  segments:suffix=>import('./retail-segments-ui.mjs?v='+version+suffix),
  bundle:suffix=>import('./recipe-bundle-ui.mjs?v='+bundleVersion+suffix),
  coverage:suffix=>import('./geo-coverage-ui.mjs?v=20261222-plan6'+suffix),
  sample:()=>import('./retail-sample.mjs'),
};
const panes=new Map(), failures=new Map();
function load(key) {
  if(!panes.has(key)){
    const attempt=failures.get(key)||0;
    panes.set(key,imports[key](attempt?'&retry='+attempt:'').catch(error=>{
      panes.delete(key);failures.set(key,attempt+1);throw error;
    }));
  }
  return panes.get(key);
}
// Keep disclosures and controls in the existing phase, with no reset of a saved pilot.
const shown={forecast:new Set(),decision:new Set()};
function title(view){
  return view==='forecast'
    ?tr('Üzletek és vásárlási szokások','Stores and shopping patterns','Filialen und Einkaufsverhalten')
    :tr('Bolti döntések próbája','Test a store decision','Filialentscheidungen testen');
}
const note=view=>view==='decision'?tr(
  'A bolti elemzések szintetikus mintákon futnak. A készletcsomag külön pillanatképet használ. Egyik próba sem módosítja a játékban leadott rendelést.',
  'Store analyses use synthetic samples. The bundle check uses a separate inventory snapshot. None of these checks changes your pilot order.',
  'Die Filialanalysen nutzen synthetische Stichproben. Die Paketprüfung verwendet einen separaten Bestandsabzug. Keine dieser Prüfungen ändert Ihre Bestellung im Pilotversuch.'
):tr(
  'Négy fiktív budapesti üzlet, három hónapnyi szintetikus minta. Ezek az elemzések nem módosítják a játékban leadott rendelést.',
  'Four fictional Budapest stores and three months of synthetic data. These analyses do not change your pilot order.',
  'Vier fiktive Budapester Filialen, drei Monate synthetische Daten. Diese Analysen ändern Ihre Bestellung im Pilotversuch nicht.');
class RetailWorkspace extends HTMLElement {
  connectedCallback(){
    if(this.children.length)return;
    const view=this.getAttribute('view');
    if(!options[view])return;
    this.className='ff-retail-workspace';
    this.setAttribute('data-ff-localized','');
    this.innerHTML='<header><p data-kicker></p><h3></h3><p data-note></p></header>';
    const requested=new URLSearchParams(location.search).get('analysis');
    options[view].forEach(([id,hu,en,de,module,config])=>{
      const details=document.createElement('details');
      details.dataset.analysis=id;
      details.innerHTML='<summary></summary><div class="ff-retail-slot"></div>';
      details.open=shown[view].has(id)||requested===id;
      this.append(details);
      const slot=details.lastElementChild;
      const mount=()=>{
        if(slot.dataset.state==='loading'||slot.dataset.state==='ready')return;
        slot.dataset.state='loading';
        slot.innerHTML='<p role="status">'+esc(tr('Az elemzés betöltése…','Loading analysis…','Analyse wird geladen…'))+'</p>';
        load(module).then(()=>{
          slot.dataset.state='ready';
          slot.replaceChildren();
          const panel=document.createElement({demand:'ff-retail-demand',segments:'ff-retail-segments',bundle:'ff-recipe-bundle',coverage:'ff-geo-coverage'}[module]);
          if(module==='demand')panel.setAttribute('kind',config);
          if(module==='segments'){panel.setAttribute('view',config);panel.setAttribute('embedded','');}
          slot.append(panel);
        }).catch(()=>{
          slot.dataset.state='failed';
          translate();
        });
      };
      const translate=()=>{
        details.firstElementChild.textContent=tr(hu,en,de);
        if(slot.dataset.state==='failed'){
          slot.innerHTML='<p role="status">'+esc(tr('Az elemzés most nem tölthető be.','The analysis could not load.','Die Analyse konnte nicht geladen werden.'))+'</p><button class="btn btn-ghost" type="button">'+esc(tr('Újrapróbálkozás','Retry','Erneut versuchen'))+'</button>';
          slot.lastElementChild.addEventListener('click',mount,{once:true});
        }
      };
      details.addEventListener('toggle',()=>{
        if(details.open){shown[view].add(id);mount();}
        else shown[view].delete(id);
      });
      this.translateRows??=[];
      this.translateRows.push(translate);
      if(details.open)mount();
    });
    this.renderLabels=()=>{
      this.querySelector('[data-kicker]').textContent=tr('ÜZLETHÁLÓZATI ELEMZÉS','STORE NETWORK ANALYSIS','FILIALNETZANALYSE');
      this.querySelector('h3').textContent=title(view);
      this.querySelector('[data-note]').textContent=note(view);
      this.translateRows.forEach(fn=>fn());
    };
    this.renderLabels();
    document.addEventListener('ff:locale',this.renderLabels);
  }
  disconnectedCallback(){document.removeEventListener('ff:locale',this.renderLabels);}
}
function formatCSV(sample){
  const rows=new Map();
  const key=(storeId,date)=>storeId+','+date;
  for(const v of sample.visits){
    const id=key(v.storeId,v.date);
    if(!rows.has(id)) rows.set(id,[0,0,0,0,0]);
    rows.get(id)[0]+=v.visitors;
  }
  for(const t of sample.transactions) {
    const row=rows.get(key(t.storeId,t.date));
    row[1]++;
    for(const i of t.items){row[2]+=i.qty;row[3]+=i.qty*i.priceHuf;row[4]+=i.qty*(i.priceHuf-i.costHuf);}
  }
  return 'dataset,storeId,date,visitors,receipts,units,revenue_huf,product_contribution_huf\n'+[...rows.entries()]
    .sort(([a],[b])=>a.localeCompare(b))
    .map(([id,values])=>[sample.version,id,...values].join(',')).join('\n')+'\n';
}
class RetailEvidence extends LocalizedCase {
  paintCase(){
    this.className='ff-retail-evidence card panel';
    this.innerHTML='<h3>'+esc(tr('A bolti elemzések mintája','Store analytics data sample','Datenbasis der Filialanalysen'))+'</h3>'+
      '<p>'+esc(tr('Külön, szintetikus adatsor: négy fiktív budapesti üzlet, 2026. szeptember–november. A bejárati számláló a vásárlás nélkül távozókat is tartalmazza; a kosárelemzés csak a fizetett nyugtákat használja.',
        'Separate synthetic dataset: four fictional Budapest stores, September–November 2026. Door counts include non-buyers; basket analyses only use paid receipts.',
        'Separater synthetischer Datensatz: vier fiktive Budapester Filialen, September bis November 2026. Die Eingangszählung erfasst auch Besuche ohne Kauf; die Warenkorbanalyse verwendet nur bezahlte Kassenbons.'))+'</p>'+
      '<p class="muted">'+esc(tr('A napi CSV a látogatók, nyugták, darabszám, forgalom és termékszintű fedezet összesítője. Nem tartalmaz személyes vagy valós bolti adatot.',
        'The daily CSV contains visits, receipts, units, sales and product contribution. It contains no personal or real store data.',
        'Die Tages-CSV enthält Besuche, Kassenbons, Stückzahlen, Umsatz und Produktdeckungsbeitrag. Sie enthält weder personenbezogene noch echte Filialdaten.'))+'</p>'+
      '<button class="btn btn-ghost" type="button">'+esc(tr('Napi üzleti adatok letöltése (CSV)','Download daily store totals (CSV)','Tageswerte je Filiale herunterladen (CSV)'))+'</button><p role="status" class="muted"></p>';
    this.querySelector('button').addEventListener('click',async e=>{
      const b=e.currentTarget, status=this.querySelector('[role=status]');b.disabled=true;
      try{
        const {makeRetailData}=await load('sample');
        const sample=makeRetailData(),url=URL.createObjectURL(new Blob([formatCSV(sample)],{type:'text/csv;charset=utf-8'}));
        const a=document.createElement('a');a.href=url;a.download=SAMPLE.id+'-daily.csv';
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
        status.textContent=tr('A böngésző megkapta a napi CSV-t.','The daily CSV is ready in your browser.','Die Tages-CSV ist im Browser bereit.');
      }catch{status.textContent=tr('A letöltés nem sikerült. Próbáld újra.','Download failed. Try again.','Download fehlgeschlagen. Versuchen Sie es erneut.');}
      finally{b.disabled=false;}
    });
  }
}
customElements.define('ff-retail-workspace',RetailWorkspace);
customElements.define('ff-retail-evidence',RetailEvidence);
