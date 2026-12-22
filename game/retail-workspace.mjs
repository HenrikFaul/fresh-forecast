import {LocalizedCase,tr,escape as esc} from './i18n-cases.mjs';
import {SAMPLE,STORES} from './retail-sample.mjs?v=20261222-copy1';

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
const version='20261222-copy1';
const bundleVersion='20261222-copy1';
const imports={
  demand:suffix=>import('./retail-demand-ui.mjs?v='+version+suffix),
  segments:suffix=>import('./retail-segments-ui.mjs?v='+version+suffix),
  bundle:suffix=>import('./recipe-bundle-ui.mjs?v='+bundleVersion+suffix),
  coverage:suffix=>import('./geo-coverage-ui.mjs?v=20261222-copy1'+suffix),
  sample:()=>import('./retail-sample.mjs?v=20261222-copy1'),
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
  'A helynevek valódiak, az üzletek és adataik szimuláltak. A receptcsomag önálló készletpéldán alapul. Ezek az elemzések nem változtatják meg a mentett rendelést.',
  'Place names are real, but the stores and analysis data are fictional. The bundle check uses a separate inventory snapshot. None of these checks changes your pilot order.',
  'Die Ortsnamen sind real, die Filialen und Analysedaten fiktiv. Die Paketprüfung verwendet einen separaten Bestandsabzug. Keine dieser Prüfungen ändert Ihre Bestellung im Pilotversuch.'
):tr(
  'Négy budapesti és Budapest környéki helyszín, három hónapnyi példaadat. A helynevek valódiak, az üzletek és adataik szimuláltak. A mentett rendelés nem változik.',
  'Four example stores in Budapest and its surrounding area, with three months of simulated data. The place names are real; the stores and their data are fictional. These analyses do not change your pilot order.',
  'Vier Beispielfilialen in Budapest und Umgebung, drei Monate simulierte Daten. Die Ortsnamen sind real, die Filialen und ihre Daten fiktiv. Diese Analysen ändern Ihre Bestellung im Pilotversuch nicht.');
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
      details.dataset.analysis=id;details.id='analysis-'+id;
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
          slot.innerHTML='<p role="status">'+esc(tr('Nem sikerült betölteni az elemzést.','The analysis could not load.','Die Analyse konnte nicht geladen werden.'))+'</p><button class="btn btn-ghost" type="button">'+esc(tr('Újrapróbálkozás','Retry','Erneut versuchen'))+'</button>';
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
      '<p>'+esc(tr('Négy budapesti és Budapest környéki helyszín külön példaadatsora, 2026. szeptember–november. A helynevek valódiak, az üzletek és adataik szimuláltak. A látogatószám a vásárlás nélkül távozókat is tartalmazza; a kosárelemzés csak fizetett nyugtákkal dolgozik.',
        'Separate simulated dataset: four example stores in Budapest and its surrounding area, September–November 2026. Real place names; fictional stores and data. Door counts include non-buyers; basket analyses only use paid receipts.',
        'Separater simulierter Datensatz: vier Beispielfilialen in Budapest und Umgebung, September bis November 2026. Reale Ortsnamen, fiktive Filialen und Daten. Die Eingangszählung erfasst auch Besuche ohne Kauf; die Warenkorbanalyse verwendet nur bezahlte Kassenbons.'))+'</p>'+
      '<p class="muted">'+esc(tr('A napi CSV a látogatók, nyugták, darabszám, forgalom és termékszintű fedezet összesítője. Nem tartalmaz személyes vagy valós bolti adatot.',
        'The daily CSV contains visits, receipts, units, sales and product contribution. It contains no personal or real store data.',
        'Die Tages-CSV enthält Besuche, Kassenbons, Stückzahlen, Umsatz und Produktdeckungsbeitrag. Sie enthält weder personenbezogene noch echte Filialdaten.'))+'</p>'+
      '<p class="muted">'+esc(tr('Üzletazonosítók a CSV-ben','Store identifiers in the CSV','Filialkennungen in der CSV'))+': '+STORES.map(s=>esc(s.id+' – '+s.name)).join('; ')+'</p>'+'<button class="btn btn-ghost" type="button">'+esc(tr('Napi üzleti adatok letöltése (CSV)','Download daily store totals (CSV)','Tageswerte je Filiale herunterladen (CSV)'))+'</button><p role="status" class="muted"></p>';
    this.querySelector('button').addEventListener('click',async e=>{
      const b=e.currentTarget, status=this.querySelector('[role=status]');b.disabled=true;
      try{
        const {makeRetailData}=await load('sample');
        const sample=makeRetailData(),url=URL.createObjectURL(new Blob([formatCSV(sample)],{type:'text/csv;charset=utf-8'}));
        const a=document.createElement('a');a.href=url;a.download=SAMPLE.id+'-daily.csv';
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
        status.textContent=tr('A napi összesítő letöltése elindult.','The daily CSV is ready in your browser.','Die Tages-CSV ist im Browser bereit.');
      }catch{status.textContent=tr('A letöltés nem sikerült. Próbáld újra.','Download failed. Try again.','Download fehlgeschlagen. Versuchen Sie es erneut.');}
      finally{b.disabled=false;}
    });
  }
}
// Navigation is an isolated example link, not a phase change in the saved pilot.
const analysisLinks=[
 ['forecast','traffic','Forgalmi csúcsok','Traffic peaks','Spitzenzeiten','15 perc · P50/P90','15 min · P50/P90','15 Min. · P50/P90'],
 ['forecast','coverage','Vonzáskörzetek','Catchment overlap','Einzugsgebiete','Elérhetőség és átfedés','Access and overlap','Erreichbarkeit und Überlappung'],
 ['forecast','mix','A kosarak összetétele','Product mix','Sortimentsmix','Korcsoport és környék','Age and location','Alter und Standort'],
 ['forecast','month','Hóvégi költés','Month-end spending','Ausgaben zum Monatsende','Kiadások változása','Spending changes','Ausgabenverlauf'],
 ['decision','baskets','Kosarak és feltöltés','Baskets and restocking','Warenkörbe und Auffüllung','Készletkockázat és párok','Stock risk and pairs','Bestandsrisiko und Paare'],
 ['decision','assortment','Termékbevezetési próba','Product trial','Produkttest','Prémium termékek','Premium products','Premiumartikel'],
 ['decision','bundle','Receptcsomag készletből','Recipe bundle from stock','Rezeptpaket aus Bestand','Készlet és helyettesítés','Inventory and substitutions','Bestand und Ersatzartikel'],
 ['decision','promotion','Hóvégi akciópróba','Month-end promotion','Monatsendaktion','Fedezet és megtérülés','Margin and break-even','Deckungsbeitrag und Schwelle'],
 ['decision','friday','Péntek 16:00 – műszakdöntés','Friday 16:00 – staffing decision','Freitag 16 Uhr – Personalentscheidung','Kassa vagy feltöltés','Checkout or restocking','Kasse oder Auffüllung'],
 ['decision','replay','Futás visszaellenőrzése','Verify a run','Lauf überprüfen','JSON és bizonyíték','JSON and evidence','JSON und Nachweise']
];
class AnalysisNav extends LocalizedCase{
 paintCase(){
  this.id='retail-analysis-index';
  this.className='ff-analysis-nav card';
  const lang=globalThis.FFL10n?.locale||'hu',active=new URLSearchParams(location.search).get('analysis');
  this.innerHTML='<header><h2>'+esc(tr('Üzlethálózati elemzések','Store network analyses','Filialnetzanalysen'))+'</h2><p>'+
   esc(tr('Válassz elemzést! A példák szimulált adatokon futnak, és nem módosítják a mentett háromnapos próbát.','Choose an independent synthetic example. Opening it does not change your saved pilot.','Wähle ein eigenständiges synthetisches Beispiel. Beim Öffnen bleibt dein gespeicherter Pilot unverändert.'))+'</p></header>'+
   '<nav aria-label="'+esc(tr('Elemzések','Analyses','Analysen'))+'">'+analysisLinks.map(([screen,id,hu,en,de,huNote,enNote,deNote])=>
    '<a data-analysis-link="'+id+'" '+(active===id?' aria-current="location"':'')+' href="?screen='+screen+'&amp;analysis='+id+'&amp;lang='+encodeURIComponent(lang)+'#analysis-'+id+'"><b>'+
    esc(tr(hu,en,de))+'</b><small>'+esc(tr(huNote,enNote,deNote))+'</small><span aria-hidden="true">→</span></a>').join('')+'</nav>';
 }
}
customElements.define('ff-analysis-nav',AnalysisNav);
customElements.define('ff-retail-workspace',RetailWorkspace);
customElements.define('ff-retail-evidence',RetailEvidence);
