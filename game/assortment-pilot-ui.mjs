import {PILOT_PROFILES,premiumPilot} from './assortment-pilot.mjs?v=20261221-monthend1';
const selection={profile:'mixed',design:'assortment',result:null};
const int=new Intl.NumberFormat('hu-HU',{maximumFractionDigits:0});
const num=new Intl.NumberFormat('hu-HU',{maximumFractionDigits:1});
const verdicts={
 HOLD_SAMPLE:'Nincs ajánlás: nem elegendő a páros nap vagy a látogatószám.',
 HOLD_SHELF:'Nincs ajánlás: a prémiumtermék túl gyakran elfogy. Előbb a polckapacitást kell rendezni.',
 HOLD_MARGIN:'Leállítás indokolt a mintában: a becsült felső sáv sem éri el a fedezeti küszöböt.',
 CONTINUE_MEASURING:'További mérés kell: a bizonytalansági sáv metszi a fedezeti küszöböt.',
 REVIEW_EXPANSION:'A szintetikus minta alapján érdemes külön jóváhagyásra előkészíteni a bővítést.',
 PLACEBO:'Placebo: egyik karban sincs új termék. Az eltérés mintavételi zaj a szimulációban.'
};
const ft=x=>num.format(x)+' Ft';
function line(parent,head,value){
 const row=document.createElement('div'), label=document.createElement('strong'), text=document.createElement('span');
 label.textContent=head;text.textContent=value;row.append(label,text);parent.append(row);
}
customElements.define('ff-assortment-pilot',class extends HTMLElement{
 connectedCallback(){
  if(this.firstChild)return;
  const setup=this.getAttribute('view')==='setup';
  this.innerHTML=`<details class="card ff-shift" ${setup?'':'open'}><summary>Prémiumtermék-pilot · ${setup?'kontroll és teszt':'vezetői értékelés'}</summary>
   <p class="ff-shift-source">Szimulált páros boltnapok, nem tényleges kísérlet. Az eredmény nem változtatja meg a playthrough promócióját, boltját vagy pontszámát.</p>
   ${setup?`<p>A kontroll a standard választékot tartja meg. A tesztüzlet ugyanazt az alapválasztékot prémium tétellel bővíti. Az értékelés levonja az átváltás és a selejt hatását, valamint a kihelyezési költséget.</p>
   <label class="ff-shift-store">Pilotprofil<select data-pilot="profile">${Object.entries(PILOT_PROFILES).map(([k,p])=>'<option value="'+k+'">'+p.label+'</option>').join('')}</select></label>
   <label class="ff-shift-store">Pilotterv<select data-pilot="design"><option value="assortment">Új prémium termék vs. standard</option><option value="placebo">Placebo · standard vs. standard</option></select></label>
   <button class="btn btn-blue" type="button" data-pilot="run">Prémium pilot futtatása</button>`:`<p>A döntési táblán kiválasztott és futtatott pilotot mutatja. Nem hasonlítja össze a valódi vállalati boltokat.</p>`}
   <p data-pilot="state" role="status"></p><div data-pilot="numbers" class="trace"></div>
   </details>`;
  const q=k=>this.querySelector('[data-pilot="'+k+'"]');
  const paint=()=>{
   const r=selection.result;
   q('numbers').replaceChildren();
   q('state').textContent=r?verdicts[r.verdict]:'Még nincs lefuttatott prémium pilot.';
   if(!r)return;
   line(q('numbers'),'Minta és összehasonlítás',int.format(r.blocks.length)+' páros nap · kontroll '+int.format(r.control.exposures)+' / teszt '+int.format(r.treatment.exposures)+' látogató');
   line(q('numbers'),'Kategória-hozzájárulás',ft(r.control.profit)+' kontroll / '+ft(r.treatment.profit)+' teszt');
   line(q('numbers'),'Hatásbecslés látogatónként',ft(r.difference)+' · óvatos, közelítő sáv: '+ft(r.interval[0])+' … '+ft(r.interval[1]));
   line(q('numbers'),'Prémium elérhetőség',r.availability===null?'Nem értelmezett placebo esetén':num.format(100*r.availability)+'% · minimum '+num.format(100*r.limits.availability)+'%');
   if(r.availability!==null){
    const requested=r.blocks.reduce((sum,b)=>sum+b.requested,0), shortageDays=r.blocks.filter(b=>b.premiumSold<b.requested).length;
    line(q('numbers'),'Teljesített prémiumigény',int.format(r.treatment.premium)+' / '+int.format(requested)+' modellezett egység · '+int.format(shortageDays)+' / '+int.format(r.blocks.length)+' napon volt hiány');
   }
   line(q('numbers'),'Eladott prémium / átváltás / selejt',[r.treatment.premium,r.treatment.displaced,r.treatment.discard].map(x=>int.format(x)).join(' / ')+' db');
   line(q('numbers'),'Előre rögzített küszöbök',r.limits.days+' páros nap, '+int.format(r.limits.exposure)+' látogató karonként, +'+ft(r.limits.margin)+' / látogató');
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
