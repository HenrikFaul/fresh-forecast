import {CASES,basketComparison,promotionComparison} from './month-end.mjs?v=20261221-monthend1';

const state={caseId:'mix',run:null};
const fmt=new Intl.NumberFormat('hu-HU',{maximumFractionDigits:2});
const ft=n=>fmt.format(n)+' Ft';
const diff=n=>(n>0?'+':'')+ft(n);
const explanation={
 MIX_ONLY:'A nyers csökkenést ebben a mintában a hétköznapok és hétvégék eltérő aránya adja. Azonos összetételnél nincs eltérés.',
 DESCRIPTIVE_SIGNAL:'Az eltérés azonos összetételnél is látható. Ez még nem bizonyít okot vagy kedvezményhatást.',
 HOLD_RECEIPT_COVERAGE:'Nincs döntés: hiányzik a hó végi hétvégi nyugtacsoport. A hiányzó adat nem nulla.',
 REJECT_MARGIN:'Ne vezesd be ezzel a feltétellel: nő a darabszám, de csökken a kategóriafedezet.',
 REVIEW_CONTROLLED_TEST:'A következő lépés ellenőrzött bolti teszt, nem azonnali bevezetés.'
};
function line(parent,label,value){
 const row=document.createElement('div'), head=document.createElement('strong'), body=document.createElement('span');
 head.textContent=label;body.textContent=value;row.append(head,body);parent.append(row);
}
customElements.define('ff-month-end',class extends HTMLElement{
 connectedCallback(){
  if(this.firstChild)return;
  const view=this.getAttribute('view');
  const title={forecast:'Hó vége · Nyers és összehasonlítható kosárérték',decision:'Hó végi promóció · kontroll és fedezet',review:'Hó végi promóció · vezetői értékelés'}[view];
  this.innerHTML=`<details class="card ff-shift" ${view==='review'?'open':''}><summary>${title}</summary>
   <p class="ff-shift-source">Szintetikus minta. Nem élő forgalom, nem bérnap- vagy korcsoportbecslés. Nem módosítja a játék beállításait, promócióját vagy pontszámát.</p>
   ${view==='forecast'?'<label class="ff-shift-store">Hó végi üzletprofil<select data-month="case">'+Object.entries(CASES).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><p>Az utolsó három budapesti naptári nap a hó vége előtti 4–14. nappal szemben. Egy kosár egy teljes, fizetett nyugta; az egységesített összevetés 50–50% súlyt ad a hétköznapnak és hétvégének.</p>':''}
   ${view==='decision'?'<p>A Forecast Labban kiválasztott mintára. A kontroll nem ad kedvezményt; a próba azonos számú jogosult látogatót feltételez. Az egységfedezet már tartalmazza a kedvezményt, a kihelyezési költséget külön vonjuk le.</p><button class="btn btn-blue" type="button" data-month="run">Promóciós próba futtatása</button>':''}
   <p data-month="case-label"></p><p data-month="status" role="status"></p><div data-month="numbers" class="trace"></div>
   ${view==='review'?'<button class="btn btn-blue" type="button" data-month="export" hidden>Hó végi futás letöltése · JSON</button>':''}
   </details>`;
  const q=k=>this.querySelector('[data-month="'+k+'"]');
  const paint=()=>{
   const base=basketComparison(state.caseId), report=state.run;
   q('case-label').textContent=CASES[state.caseId];
   q('numbers').replaceChildren();
   q('status').textContent=view==='forecast'?explanation[base.reason]:report?explanation[report.reason]:'Még nincs lefuttatott próba ehhez a mintabolthoz.';
   if(view==='forecast'){
    const print=b=>b?ft(b.reference)+' → '+ft(b.monthEnd)+' ('+diff(b.delta)+')':'Nem számolható';
    line(q('numbers'),'Nyers átlag',print(base.raw));
    line(q('numbers'),'Azonos összetételű átlag',print(base.matched));
    if(base.raw){
     const chart=document.createElement('div');chart.className='ff-month-chart';chart.setAttribute('aria-hidden','true');
     for(const [label,pair] of [['Nyers',base.raw],['Azonos összetétel',base.matched]]){
      const group=document.createElement('div'), head=document.createElement('strong');
      head.textContent=label;group.append(head);
      for(const [period,value] of [['Referencia',pair.reference],['Hó vége',pair.monthEnd]]){
       const row=document.createElement('div'), name=document.createElement('span'), track=document.createElement('span'), bar=document.createElement('i');
       row.className='ff-month-bar';name.textContent=period;bar.style.width=(100*value/4000)+'%';track.append(bar);row.append(name,track);group.append(row);
      }
      chart.append(group);
     }
     const scale=document.createElement('small');scale.textContent='Közös skála: 0–4 000 Ft / kosár';chart.append(scale);
     q('numbers').append(chart);
    }

    for(const [p,b] of Object.entries(base.buckets))line(q('numbers'),base.periods[p]+' · nyugták',b.map((x,i)=>(i?'hétvége: ':'hétköznap: ')+(x.completePaidReceipts??'nincs adat')).join(' · '));
    line(q('numbers'),'Konverzió','Nem számolható: nincs mért bolti belépésszám.');
   }
   if(q('export'))q('export').hidden=!report;
   if(view==='forecast'||!report?.result)return;
   const {control,treatment,unitsDelta,netDeltaFt,breakEvenUnits}=report.result;
   line(q('numbers'),'Jogosult látogató · modell',fmt.format(control.eligibleVisitors)+' / '+fmt.format(treatment.eligibleVisitors));
   line(q('numbers'),'Eladott egység',control.units+' → '+treatment.units+' (+'+unitsDelta+')');
   line(q('numbers'),'Nettó hozzájárulás',ft(control.netFt)+' → '+ft(treatment.netFt)+' ('+diff(netDeltaFt)+')');
   line(q('numbers'),'Hozzájárulás látogatónként',ft(control.netPerVisitorFt)+' → '+ft(treatment.netPerVisitorFt));
   line(q('numbers'),'Fedezeti pont',breakEvenUnits+' eladott egység ezen a kedvezményen és költségen.');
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
