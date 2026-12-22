/* Fresh Forecast Live Store — 3D retail simulation
 * Three.js scene graph + OrbitControls camera + grid navmesh/A* agents.
 * Procedural store + instancing; varied articulated low-poly people.
 * Exposes window.FF3D { start(canvas, sim, hooks), stop(), preset(i),
 * toggleLabels(), metrics() }. Sim object fields (agents/stock/salesEur/
 * served/entered/lostSales/picked/history/worstOverlaps/t) are maintained
 * for the existing HUD in app.js. */
import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './meshopt-client.mjs';
import * as SkeletonUtils from './vendor/SkeletonUtils.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { createShelf3D, buildCheckoutSet } from './shelf3d-spec.js';
import { OBSTACLES, TILLS_X, inObstacle, sweptMove, separateAgents,
  resolvePolygons, maxPenetration, customerParams, staffParams, deptWeights,
  pickDept, buyDecision, QUEUE_CAPACITY, abandonChance, scanIntervalSec,
  restockPriority, marginRate, footfallTarget, SUBSTITUTE, DEPT_PRICE,
  TALK_LINES, AGENT_RADIUS, visualOverlapPairs, avoidance, laneSteer, queueSlot as brainQueueSlot,
  chooseBrowseSpot, spawnClear, deadlockAction, localDensity, inGondolaAisle } from './brain.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function mulberry(seed){let s=seed>>>0||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
const DEPTS=[
 {id:'produce',name:'Fresh',x:17.5,z:0,color:0x2e9e4f,spot:()=>({x:14.3,z:-3.6+rng()*7.2,face:Math.PI})},
 {id:'bakery',name:'Bakery',x:16.5,z:-12.2,color:0xd97706,spot:()=>({x:13.2+rng()*6.6,z:-10.25,face:Math.PI/2})},
 {id:'dairy',name:'Dairy',x:-14,z:-14.2,color:0x3b82c4,spot:()=>({x:-19.5+rng()*11,z:-12.65,face:Math.PI/2})},
 {id:'meat',name:'Meat',x:2.5,z:-14.2,color:0xc0392b,spot:()=>({x:-2.5+rng()*10,z:-12.65,face:-Math.PI/2})},
 {id:'frozen',name:'Frozen',x:-19,z:1,color:0x5bc0de,spot:()=>({x:-16.82,z:-2.6+rng()*7.2,face:0})},
 {id:'drinks',name:'Drinks',x:6,z:-3,color:0x7c4dbd,spot:()=>({x:4.22,z:-8+rng()*10,face:Math.PI})},
];
const deptById=id=>DEPTS.find(d=>d.id===id);
const TILLS=TILLS_X;

/* ---------- navmesh: 0.5m grid + A* ---------- */
const CELL=0.5,GX0=-22.5,GZ0=-15.5,GW=91,GD=63;
const blocked=new Uint8Array(GW*GD);
for(let j=0;j<GD;j++)for(let i=0;i<GW;i++)
  blocked[j*GW+i]=inObstacle(GX0+i*CELL,GZ0+j*CELL,0.58)?1:0;
const cellOf=(x,z)=>[clamp(Math.round((x-GX0)/CELL),0,GW-1),clamp(Math.round((z-GZ0)/CELL),0,GD-1)];
/* Neon crowd-aware A*: soft cost where agents stand, refreshed in stepAgents,
   so new paths route around queues instead of through them. */
const crowdGrid=new Float32Array(GW*GD);let crowdAt=0;
function refreshCrowd(){crowdGrid.fill(0);const add=(x,z,w)=>{const[i,j]=cellOf(x,z);
  for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const ni=i+di,nj=j+dj;
    if(ni>=0&&nj>=0&&ni<GW&&nj<GD)crowdGrid[nj*GW+ni]+=w*((di||dj)?0.42:1);}};
  for(const a of agents){const still=!a.path||!a.path.length||a.wait>0||a.state==='talk'||a.state==='queue';
    add(a.x,a.z,still?3.2:2.1);                       // stationary browsers/queues cost most
    if(a.cart)add(a.x+Math.sin(a.heading)*0.95,a.z+Math.cos(a.heading)*0.95,1.7); // cart footprint
    if(a.tx!=null&&still)add(a.tx,a.tz,1.2);}}        // reserved browse spots
function nearestFree(i,j){if(!blocked[j*GW+i])return[i,j];
  for(let r=1;r<12;r++)for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){
    const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<GW&&b<GD&&!blocked[b*GW+a])return[a,b];}return[i,j];}
function los(x0,z0,x1,z1){const d=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.ceil(d/0.22));
  for(let k=1;k<n;k++){const t=k/n;if(inObstacle(lerp(x0,x1,t),lerp(z0,z1,t),0.56))return false;}return true;}
function findPath(x0,z0,x1,z1){
  let[sx,sz]=nearestFree(...cellOf(x0,z0));let[tx,tz]=nearestFree(...cellOf(x1,z1));
  const open=new Map(),came=new Map(),gs=new Map(),key=(i,j)=>j*GW+i;
  const h=(i,j)=>Math.hypot(i-tx,j-tz);gs.set(key(sx,sz),0);open.set(key(sx,sz),h(sx,sz));
  const DIRS=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
  let guard=0;
  while(open.size&&guard++<9000){
    let bk=null,bf=1e18;for(const[k,f]of open)if(f<bf){bf=f;bk=k;}
    const ci=bk%GW,cj=(bk/GW)|0;open.delete(bk);
    if(ci===tx&&cj===tz){const pts=[];let k=bk;
      while(k!==undefined){pts.push({x:GX0+(k%GW)*CELL,z:GZ0+((k/GW)|0)*CELL});k=came.get(k);}
      pts.reverse();pts.push({x:x1,z:z1});
      const smooth=[];let anchor={x:x0,z:z0};
      for(let i=1;i<pts.length;i++){if(!los(anchor.x,anchor.z,pts[i].x,pts[i].z)){smooth.push(pts[i-1]);anchor=pts[i-1];}}
      smooth.push(pts[pts.length-1]);return smooth;}
    for(const[di,dj,c]of DIRS){const ni=ci+di,nj=cj+dj;
      if(ni<0||nj<0||ni>=GW||nj>=GD||blocked[nj*GW+ni])continue;
      if(di&&dj&&(blocked[cj*GW+ni]||blocked[nj*GW+ci]))continue;
      const nk=key(ni,nj),wx=GX0+ni*CELL,wz=GZ0+nj*CELL;
      const centrePen=(wz>-9.8&&wz<3.9&&[-15.3,-9,-3,3].some(cc=>Math.abs(wx-cc)<0.36))?0.30:0;
      const ng=gs.get(bk)+c+crowdGrid[nk]*0.85+centrePen;
      if(ng<(gs.get(nk)??1e18)){gs.set(nk,ng);came.set(nk,bk);open.set(nk,ng+h(ni,nj));}}}
  return[{x:x1,z:z1}];
}

/* ---------- shared state ---------- */
let rng=Math.random,renderer,scene,camera,controls,raf=null,sim=null,hooks=null;
let agents=[],labelEls=[],popPool=[],deptStockMesh={},promoStack=null,scanFx={};
let wallSegments=[],ceilingGroup=null,ceilingMats=[],compassEl=null,compassNeedle=null,compassText=null;
let clock={last:0,fps:60,frames:0,fpsAt:0},camTween=null,labelsOn=true,violations=0,worstOverlap=0,sunLight=null,qualityDropped=false;
/* Smooth continuous zoom (2026-12-21): OrbitControls' own dolly is disabled;
   wheel/pinch/buttons/slider/keyboard only move a TARGET distance+focus,
   and the camera eases toward it every frame (exponential damping), so
   every intermediate distance between overview and aisle close-up is
   actually rendered — no preset jump, no two-level zoom. */
const ZOOM_MIN=3.2,ZOOM_MAX=62;
let zoomTarget={dist:null,focus:null};
let zoomCleanup=null;
let debugOn=false,debugGroup=null,bubblePool=[],penetrationEvents=0,maxPenDepth=0,overlapPairs=0;
const newCongestion=()=>({deadlocks:0,yields:0,sidesteps:0,replans:0,stuckNow:0,spawnHeld:0,deptReroutes:0});
let congestion=newCongestion();
function econ(){if(!sim.econ)sim.econ={reputation:0.75,satisfaction:0.78,abandoned:0,
  substitutions:0,compares:0,rejects:0,talks:0,stockouts:0,marginEur:0,promoItems:0,
  basketSum:0,basketN:0,decisions:{}};
  return sim.econ;}
function decideCount(k){const e=econ();e.decisions[k]=(e.decisions[k]||0)+1;}
function satisfy(a,delta){if(a.params)a.params.satisfaction=clamp(a.params.satisfaction+delta,0,1);
  const e=econ();e.satisfaction=clamp(e.satisfaction+delta*0.03,0,1);
  e.reputation=clamp(e.reputation+delta*0.01,0,1);}
const matCache=new Map(),geoCache=new Map();
function mat(color,rough=0.85,metal=0){const k=color+'/'+rough+'/'+metal;
  if(!matCache.has(k)){const _m=new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});_m.userData.shared=true;matCache.set(k,_m);}
  return matCache.get(k);}
function box(w,h,d,color,x=0,y=0,z=0,rough=0.85){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(color,rough));
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
const PALETTES={produce:['#e23b2e','#f59e0b','#7ac74f','#f6d743','#8e44ad'],bakery:['#d9a45b','#b97a35','#f0d0a0','#8a5a2b'],
 dairy:['#ffffff','#3b82c4','#f6d743','#a8d8f0','#e23b2e'],meat:['#e88a8a','#c0392b','#f3c6c6','#8e2f25'],
 frozen:['#a8d8f0','#ffffff','#5bc0de','#3b82c4','#f59e0b'],drinks:['#e23b2e','#1a1a2e','#f59e0b','#2e9e4f','#3b82c4'],
 dry:['#f6d743','#e23b2e','#3b82c4','#2e9e4f','#f39c6b','#8e44ad','#ffffff']};
function shelfTexture(palette,seed){const r=mulberry(seed);return canvasTex(512,256,(g,w,h)=>{
  g.fillStyle='#2b3440';g.fillRect(0,0,w,h);
  for(let shelf=0;shelf<4;shelf++){const y=8+shelf*62;
    for(let x=4;x<w-10;){const pw=16+r()*26,ph=38+r()*16;
      g.fillStyle=palette[(r()*palette.length)|0];g.fillRect(x,y+52-ph,pw,ph);
      g.fillStyle='rgba(255,255,255,.85)';g.fillRect(x+2,y+56-ph,pw-4,9);
      g.fillStyle='rgba(0,0,0,.18)';g.fillRect(x,y+52-ph,3,ph);x+=pw+2;}
    g.fillStyle='#454f5c';g.fillRect(0,y+52,w,5);
    g.fillStyle='#ffd21a';for(let x=8;x<w;x+=34)g.fillRect(x,y+53,20,4);}});}
function signTexture(text,color){return canvasTex(512,128,(g,w,h)=>{
  g.fillStyle='#0b2a52';g.fillRect(0,0,w,h);g.fillStyle=color;g.fillRect(0,h-14,w,14);
  g.fillStyle='#fff';g.font='800 58px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(text.toUpperCase(),w/2,h/2-4);});}
function starburstTexture(){return canvasTex(256,256,(g)=>{
  g.translate(128,128);g.fillStyle='#e30613';g.beginPath();
  for(let i=0;i<24;i++){const a=i/24*Math.PI*2,r=i%2?92:122;g[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);}
  g.closePath();g.fill();g.fillStyle='#fff';g.textAlign='center';
  g.font='900 44px system-ui';g.fillText('AKCIÓ',0,-8);g.font='900 52px system-ui';g.fillText('-30%',0,44);});}


/* ---------- REALISM: photoreal packshot shelves + people billboards ---------- */
const ASSET_V='?v=20261220u';
const _imgCache=new Map();
function loadImg(src){if(_imgCache.has(src))return _imgCache.get(src);
  const pr=new Promise(res=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>res(null);im.src=src;});
  _imgCache.set(src,pr);return pr;}
const packImg=id=>loadImg('assets/sprites/v14/catalog/'+id+'.webp'+ASSET_V);
const SHELF_SETS={
 dry:['coffee-beans','spaghetti','penne','rice','muesli','cornflakes','honey','jam','peanut-butter','ketchup','canned-tomatoes','tuna','oats','olive-oil','passata','ground-coffee'],
 drinks:['orange-juice','apple-juice','lemonade','iced-tea','energy-drink','beer','white-wine','red-wine','soda','smoothie','tonic','szorp'],
 dairy:['kefir','tejfol','butter','gouda','mozzarella','feta','eggs','skyr','pudding','brie','fruit-yogurt','chocolate-milk','dairy-trappista','dairy-cheddar'],
 meat:['pork-chop','minced-beef','beef-steak','kolbasz','salami','bacon','virsli','whole-chicken','salmon','prosciutto','meat-cooked-ham','meat-gyulai'],
 bakery:['baguette','roll','kifli','pretzel','donut','muffin','cinnamon-roll','wholemeal-bread','rye-bread','brioche','apple-pie','kakaos-csiga'],
 frozen:['fries','frozen-peas','mixed-veg','fish-fingers','ice-lolly','sorbet','lasagne','shrimp','frozen-pizza-margherita','frozen-chocolate-ice-cream'],
 snacks:['chips-paprika','chips-salt','peanuts','cashew','popcorn','milk-chocolate','dark-chocolate','biscuits','cookies','gummy','wafer','protein-bar'],
 household:['toilet-paper','paper-towel','dish-soap','laundry','shampoo','shower-gel','toothpaste','hand-soap','foil','sunscreen'],
 parkside:['parkside-pabs-20li','parkside-pws-125','parkside-phksa-20li','parkside-work-light','parkside-socket-set','parkside-pressure-washer','parkside-chainsaw'],
 produce:['apple','banana','orange','lemon','strawberry','tomato','pepper','carrot','broccoli','avocado','grape','peach'],
};
/* Composite a photoreal shelf strip from real catalog packshots.
 * PHYSICALLY SCALED: caller passes the real-world size (metres) of ONE
 * texture repeat, so products render at true size/aspect (bottles tall &
 * narrow, meat trays wide & flat), bottoms sit exactly on the shelf-board
 * line (matching the 3D board geometry), price tag centred under each
 * product, uprights every 1.6m that products never cross, darker back row
 * for depth. Draws fallback immediately, redraws when packshots arrive. */
const PRODUCT_SIZE={ // metres [width,height] per category
  dry:[0.20,0.30],drinks:[0.11,0.34],dairy:[0.16,0.26],meat:[0.30,0.20],
  bakery:[0.34,0.22],frozen:[0.24,0.28],snacks:[0.22,0.28],
  household:[0.16,0.33],parkside:[0.36,0.36],produce:[0.28,0.24]};
const _shelfTexCache=new Map();
function packShelfTexture(setName,seed,rows=5,repeatX=1,physW=3.2,physH=1.95){
  const _ck=[setName,seed,rows,repeatX,physW,physH].join('|');
  if(_shelfTexCache.has(_ck))return _shelfTexCache.get(_ck);
  const ids=SHELF_SETS[setName]||SHELF_SETS.dry;
  const c=document.createElement('canvas');c.width=1600;c.height=800;
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=renderer?Math.min(8,renderer.capabilities.getMaxAnisotropy()):8;
  tex.wrapS=THREE.RepeatWrapping;tex.repeat.x=repeatX;
  const [prodW,prodH]=PRODUCT_SIZE[setName]||PRODUCT_SIZE.dry;
  const draw=imgs=>{
    const g=c.getContext('2d'),r=mulberry(seed),W=1600,H=800,rh=H/rows;
    const pxmX=W/physW,pxmY=H/physH;              // pixels per metre
    const edgeH=Math.max(12,0.045*pxmY);          // shelf-edge strip height
    const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#3a4350');bg.addColorStop(1,'#20262f');
    g.fillStyle=bg;g.fillRect(0,0,W,H);
    const uprightEvery=1.6*pxmX,uprightW=Math.max(8,0.05*pxmX);
    const drawProduct=(im,x,baseY,pw,ph,dark)=>{
      const py=baseY-ph;
      g.fillStyle='rgba(0,0,0,.42)';g.fillRect(x+2,baseY-3,pw,5); // contact shadow ON board
      if(im){ // contain: preserve packshot aspect, bottom-aligned on board
        // crop to the product area of the square packshot, then contain
        const sw=im.width*0.66,sh=im.height*0.84,sx=(im.width-sw)/2,sy=im.height*0.08;
        const sc=Math.min(pw/sw,ph/sh);
        const dw=sw*sc,dh=sh*sc,dx=x+(pw-dw)/2,dy=baseY-dh;
        g.save();try{g.filter='saturate(1.4) contrast(1.12) brightness('+(dark?0.6:1.06)+')';}catch(e){}
        g.drawImage(im,sx,sy,sw,sh,dx,dy,dw,dh);try{g.filter='none';}catch(e){}g.restore();
      }else{
        const pal=PALETTES.dry;g.fillStyle=pal[(r()*pal.length)|0];
        g.globalAlpha=dark?0.55:1;g.fillRect(x,py,pw,ph);g.globalAlpha=1;
        g.fillStyle='rgba(255,255,255,.88)';g.fillRect(x+pw*0.12,py+ph*0.14,pw*0.76,ph*0.34);
      }
    };
    for(let row=0;row<rows;row++){const y0=row*rh,baseY=y0+rh-edgeH;
      const lg=g.createLinearGradient(0,y0,0,y0+rh);
      lg.addColorStop(0,'rgba(255,244,214,.16)');lg.addColorStop(.4,'rgba(255,255,255,0)');
      lg.addColorStop(1,'rgba(0,0,0,.30)');g.fillStyle=lg;g.fillRect(0,y0,W,rh);
      let x=uprightW+4;
      while(x<W-uprightW-20){
        const pw=prodW*pxmX*(0.88+r()*0.3),ph=Math.min(prodH*pxmY*(0.9+r()*0.18),rh-edgeH-4);
        // never cross an upright / repeat seam
        const segEnd=Math.min(W,(Math.floor(x/uprightEvery)+1)*uprightEvery-uprightW/2);
        if(x+pw>segEnd){x=segEnd+uprightW+4;continue;}
        const im=imgs?imgs[(r()*imgs.length)|0]:null;
        drawProduct(im,x+pw*0.38,baseY-0.03*pxmY,pw*0.92,ph*0.94,true); // back row, depth
        drawProduct(im,x,baseY,pw,ph,false);                              // front row on board
        // price tag centred under THIS product, on the shelf edge
        const tw=Math.min(pw*0.78,0.16*pxmX),tx=x+(pw-tw)/2;
        g.fillStyle='#ffd21a';g.fillRect(tx,baseY+2,tw,edgeH-4);
        g.fillStyle='#c00';g.fillRect(tx+3,baseY+4,tw*0.34,edgeH-9);
        g.fillStyle='rgba(0,0,0,.82)';
        g.fillRect(tx+tw*0.46,baseY+4,tw*0.44,3);g.fillRect(tx+tw*0.46,baseY+edgeH-8,tw*0.32,3);
        x+=pw+Math.max(3,0.018*pxmX);
      }
      // shelf board + metal edge exactly at product baseline
      const eg=g.createLinearGradient(0,baseY,0,y0+rh);
      eg.addColorStop(0,'#c3ccd8');eg.addColorStop(.35,'#7d8898');eg.addColorStop(1,'#454f5c');
      g.fillStyle=eg;g.fillRect(0,baseY,W,edgeH);
      g.fillStyle='rgba(255,255,255,.55)';g.fillRect(0,baseY,W,2);
    }
    // uprights over everything (products stop before them)
    for(let ux=0;ux<=W;ux+=uprightEvery){
      const ug=g.createLinearGradient(ux-uprightW/2,0,ux+uprightW/2,0);
      ug.addColorStop(0,'#20262f');ug.addColorStop(.5,'#525d6c');ug.addColorStop(1,'#1c222b');
      g.fillStyle=ug;g.fillRect(ux-uprightW/2,0,uprightW,H);
    }
    tex.needsUpdate=true;
  };
  draw(null);
  Promise.all(ids.map(packImg)).then(imgs=>{const ok=imgs.filter(Boolean);if(ok.length)draw(ok);});
  tex.userData.shared=true; // cached across screen switches, never disposed per-scene
  if(_shelfTexCache.size>48){const k=_shelfTexCache.keys().next().value;
    const old=_shelfTexCache.get(k);_shelfTexCache.delete(k);if(old!==tex)old.dispose();}
  _shelfTexCache.set(_ck,tex);
  return tex;
}
/* 3D shelf boards + uprights aligned to the texture rows, so the drawn
 * product baseline coincides with real geometry from every angle. */
function addShelfGeometry(group,w,h,centerY,rows,face){ // face: {axis:'x'|'z', at, dir}
  const bottom=centerY-h/2,rh=h/rows;
  for(let i=0;i<rows;i++){
    const y=bottom+i*rh;
    const board=face.axis==='x'
      ?box(0.07,0.045,w,0x8b96a5,face.at+face.dir*0.035,y-0.022,0,0.45)
      :box(w,0.045,0.07,0x8b96a5,0,y-0.022,face.at+face.dir*0.035,0.45);
    group.add(board);
  }
  const n=Math.max(2,Math.round(w/3.2));
  for(let i=0;i<=n;i++){
    const t=-w/2+i*(w/n);
    const up=face.axis==='x'
      ?box(0.06,h,0.07,0x39434f,face.at+face.dir*0.03,centerY,t,0.5)
      :box(0.07,h,0.06,0x39434f,t,centerY,face.at+face.dir*0.03,0.5);
    group.add(up);
  }
}
function photoTex(src){const t=new THREE.TextureLoader().load(src+ASSET_V);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.flipY=true;return t;}
/* Photoreal people: 12 generated atlases (4 walk frames x front/back/side;
   side profile faces LEFT in every atlas), cylindrical billboards in 3D,
   row chosen from heading vs camera, stride-locked frames.
   Direction math (unit-tested 8 headings x 8 camera azimuths):
   rel = heading - camAzimuth; cos(rel)>0 walking toward camera (front row),
   cos(rel)<0 away (back row), sin(rel) = screen-right component of heading,
   so side row must mirror=-1 when sin(rel)>0 (profile faces left). */
const PEOPLE_TEX=[0,1,2,3,4,5,6,7,8,9,10,11].map(i=>{const t=photoTex('assets/sprites/people/photo-'+i+'.webp');t.userData.shared=true;return t;});
const STAFF_IDX=[3,11],SHOPPER_IDX=[0,1,2,4,5,6,7,8,9];
function peopleView(rel,prevRow){
  const cos=Math.cos(rel),sin=Math.sin(rel);
  // hysteresis: keep current row a little past the boundary to avoid flicker
  const hi=prevRow===0?0.62:0.72, lo=prevRow===1?-0.62:-0.72;
  if(cos>hi)return{row:0,mirror:1};
  if(cos<lo)return{row:1,mirror:1};
  return{row:2,mirror:sin>0?-1:1};
}
const WALK_SEQ=[0,1,2,3,2,1]; // ping-pong = 6-phase gait from 4 generated frames
const PEOPLE_TINTS=[0xffe9d2,0xffdcbc,0xf2e2cc,0xffe0d6,0xe8ecd8,0xf5e3d0,0xffecc4,0xe6dccf,0xdfe6f2,0xf7d9c8];
const shadowTex=canvasTex(128,128,g=>{const gr=g.createRadialGradient(64,64,4,64,64,62);
  gr.addColorStop(0,'rgba(15,18,24,.52)');gr.addColorStop(.62,'rgba(15,18,24,.28)');
  gr.addColorStop(1,'rgba(15,18,24,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);});
function buildPhotoPerson(staff){
  const g=new THREE.Group();
  const idx=staff?STAFF_IDX[(rng()*STAFF_IDX.length)|0]:SHOPPER_IDX[(rng()*SHOPPER_IDX.length)|0];
  const tint=staff?[0xffffff,0xeaf1ff,0xfff1e0][(rng()*3)|0]:PEOPLE_TINTS[(rng()*PEOPLE_TINTS.length)|0];
  const tex=PEOPLE_TEX[idx].clone();tex.needsUpdate=true;
  tex.wrapS=THREE.RepeatWrapping;tex.repeat.set(0.25,1/3);tex.offset.set(0,2/3);
  const hgt=staff?1.72+rng()*0.12:((idx===2||idx===9)?1.58+rng()*0.08:1.68+rng()*0.18);
  const wid=hgt*0.52*(0.94+rng()*0.12); // plane width; opaque body ~43% front, ~66% side
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(wid,hgt),
    new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:0.42,side:THREE.DoubleSide,color:tint}));
  plane.position.y=hgt/2;plane.renderOrder=4;g.add(plane);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(wid*1.25,wid*0.62),
    new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.set(0.16,0.015,0.05);shadow.renderOrder=1;g.add(shadow);
  return{group:g,plane,tex,hgt,width:wid,visualHalfWidth:wid*0.34,variant:idx+'/'+tint.toString(16),
    legL:{rotation:{x:0}},legR:{rotation:{x:0}},armL:{rotation:{x:0}},armR:{rotation:{x:0}},
    torso:{rotation:{x:0}},headG:{rotation:{y:0}}};
}
function updatePhotoPerson(a,dt,now){
  const b=a.body;if(!b.plane)return;
  // cylindrical billboard: face camera around Y
  const camA=Math.atan2(camera.position.x-a.x,camera.position.z-a.z);
  b.group.rotation.y=camA;
  // view row from ACTUAL velocity direction (not smoothed heading, which lags
  // in turns and made people appear to walk backwards/sideways)
  const viewHeading=a.moving?(a.viewHeading??Math.atan2(a.vx,a.vz)):a.heading;
  let rel=viewHeading-camA;while(rel>Math.PI)rel-=6.283;while(rel<-Math.PI)rel+=6.283;
  const {row,mirror}=peopleView(rel,b.viewRow);
  b.viewRow=row;
  const frame=a.moving?WALK_SEQ[Math.floor(a.stride/0.85)%6]:(a.state==='shop'&&a.wait>0?1:0);
  b.tex.repeat.x=0.25*mirror;
  b.tex.offset.x=(mirror>0?frame:frame+1)*0.25;
  b.tex.offset.y=(2-row)/3;
  const bob=a.moving?Math.abs(Math.sin(a.stride))*0.035:Math.sin(now*1.6+a.phase)*0.008;
  const lean=(a.state==='shop'&&a.wait>0&&!a.moving)?0.045:0;
  b.plane.position.y=b.hgt/2+bob;
  b.plane.rotation.z=lean*Math.sin(now*1.8+a.phase);
  b.group.position.set(a.x,0,a.z);
}

/* ---------- Meshy GLB people (Sims-like) + checkout ---------- */
const GLB_CHARS={staff:'assets/glb/char_store_worker_walk.glb',
 shoppers:['assets/glb/char_young_woman_walk.glb','assets/glb/char_middle_aged_man_walk.glb',
 'assets/glb/char_elderly_woman_walk.glb','assets/glb/char_young_man_backpack_walk.glb']};
let glbTemplates=null,glbCheckout=null,shelf3d=null,checkoutSet=null;
/* Hero parking cars (László-supplied Sketchfab GLBs, decimated/texture-
 * resized/meshopt offline; credits in Help + assets/glb/CAR_CREDITS.md).
 * scale/ground/rotY are measured per model: native length axis and front
 * direction differ (Camaro length is +X, the rest +Z front), and Porsche
 * bbox has outlier planes so percentile size was used, not Box3. */
const HERO_CARS={
 ford:{url:'assets/glb/car_ford_gt.glb',scale:0.98,minY:-0.01,rotY:0},
 porsche:{url:'assets/glb/car_porsche_911.glb',scale:1.02,minY:-0.63,rotY:0},
 camaro:{url:'assets/glb/car_camaro.glb',scale:0.717,minY:-0.96,rotY:-Math.PI/2},
 scion:{url:'assets/glb/car_scion_frs.glb',scale:0.256,minY:-0.03,rotY:0}};
let heroCarTemplates=null,heroCarSpots=[];
function loadHeroCars(){
  if(heroCarTemplates){placeHeroCars();return;}
  const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
  const load=u=>new Promise(res=>loader.load(u+'?v=20261221ac',g=>res(g),undefined,()=>res(null)));
  Promise.all(Object.entries(HERO_CARS).map(([k,c])=>load(c.url).then(g=>[k,g])))
    .then(entries=>{heroCarTemplates={};
      entries.forEach(([k,g])=>{if(!g)return;heroCarTemplates[k]=g;
        // Templates are cached across screen switches: mark shared so
        // disposeScene never frees their geometry/materials/textures.
        g.scene.traverse(o=>{if(o.isMesh){o.userData.sharedGeo=true;
          const ms=Array.isArray(o.material)?o.material:[o.material];
          ms.forEach(m=>{if(m){m.userData.shared=true;
            for(const key in m){const v=m[key];
              if(v&&v.isTexture)v.userData.shared=true;}}});}});});
      placeHeroCars();}).catch(()=>{});
}
function placeHeroCars(){
  if(!heroCarTemplates||!scene)return;
  heroCarSpots.forEach((spot,i)=>{
    if(scene.getObjectByName('heroCar'+i))return;
    const tpl=heroCarTemplates[spot.model];if(!tpl)return;
    try{
      const cfg=HERO_CARS[spot.model];
      const m=tpl.scene.clone(true);
      m.scale.setScalar(cfg.scale);
      const wrap=new THREE.Group();
      m.position.y=-cfg.minY*cfg.scale+0.01;
      m.rotation.y=cfg.rotY;
      wrap.add(m);
      wrap.position.set(spot.x,0,spot.z);
      wrap.rotation.y=spot.ry;
      wrap.name='heroCar'+i;
      wrap.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      scene.add(wrap);
    }catch(e){}
  });
}
function loadGLBs(){
  if(glbTemplates)return;
  const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
  const load=u=>new Promise(res=>loader.load(u+ASSET_V,g=>res(g),undefined,()=>res(null)));
  Promise.all([load(GLB_CHARS.staff),...GLB_CHARS.shoppers.map(load),
    load('assets/glb/prop_checkout_counter.glb')]).then(([staff,...rest])=>{
    const checkout=rest.pop();
    glbTemplates={staff,shoppers:rest.filter(Boolean)};
    if(checkout)glbCheckout=checkout;
    agents.forEach(a=>attachGLB(a));
    if(glbCheckout)placeCheckoutGLBs();
  }).catch(()=>{});
}
function attachGLB(a){
  if(!glbTemplates||a.body.glb)return;
  const tpl=a.staff?glbTemplates.staff:glbTemplates.shoppers[(a.id*7)%Math.max(1,glbTemplates.shoppers.length)];
  if(!tpl)return;
  try{
    const model=SkeletonUtils.clone(tpl.scene);
    const box=new THREE.Box3().setFromObject(model);
    // Box3 on a SKINNED mesh measures the bind-pose geometry, not the posed
    // bones, and can badly underestimate height -> target/hgt then blows the
    // model up into a giant. Only trust a plausible human height; otherwise
    // treat the Meshy character as ~1.7m native. Scale is hard-clamped to a
    // sane band either way. Billboard hgt (1.58-1.86) stays the target.
    const rawH=box.max.y-box.min.y;
    const target=clamp(a.body.hgt||1.72,1.58,1.86);
    const trusted=isFinite(rawH)&&rawH>=0.8&&rawH<=3;
    const nativeH=trusted?rawH:1.7;
    const sc=clamp(target/nativeH,0.45,1.35);
    model.scale.setScalar(sc);
    // Only ground by box.min.y when the box itself was trusted and sane.
    const groundY=(trusted&&isFinite(box.min.y)&&box.min.y>=-0.35&&box.min.y<=0.35)
      ?-box.min.y*sc:0;
    model.position.y=groundY;
    a.body.glbScale=sc;a.body.glbRawH=rawH;a.body.glbGroundY=groundY;
    const tint=a.staff?0xffffff:[0xffffff,0xf3e2ff,0xffe9d2,0xdfeaff,0xe6ffe9][a.id%5];
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;
      if(o.material){o.material=o.material.clone();if(o.material.color)o.material.color.multiply(new THREE.Color(tint));}}});
    const mixer=new THREE.AnimationMixer(model);
    let action=null;
    if(tpl.animations&&tpl.animations.length){
      // These rigs have one walk clip and a planted-foot rest pose. A zero
      // weight action restores that rest pose instead of freezing a raised leg.
      action=mixer.clipAction(tpl.animations[0]);
      action.setEffectiveTimeScale(0).setEffectiveWeight(0).play();
      a.body.walkWeight=0;
    }
    if(a.body.plane)a.body.plane.visible=false;
    a.body.group.rotation.y=a.heading;
    a.body.group.add(model);
    a.body.glb=model;a.body.mixer=mixer;a.body.action=action;a.body.bones={};model.traverse(o=>{if(/^(Left|Right)(Arm|ForeArm|Hand)$/.test(o.name))a.body.bones[o.name]=o;});
  }catch(e){}
}
function placeCheckoutGLBs(){
  if(!glbCheckout||!scene)return;
  TILLS.forEach((tx,ti)=>{
    if(scene.getObjectByName('glbTill'+ti))return;
    try{
      const m=glbCheckout.scene.clone(true);
      const box=new THREE.Box3().setFromObject(m);
      const size=new THREE.Vector3();box.getSize(size);
      // Counter height ~0.90m (matches the detailed checkout set's belt),
      // not the old 1.15m cap that towered over shoppers.
      const sc=Math.min(2.6/Math.max(size.x,0.01),3.3/Math.max(size.z,0.01),0.90/Math.max(size.y,0.01));
      m.scale.setScalar(sc);
      const b2=new THREE.Box3().setFromObject(m);
      m.position.set(tx-(b2.min.x+b2.max.x)/2,-b2.min.y,11-(b2.min.z+b2.max.z)/2);
      m.name='glbTill'+ti;
      m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
      scene.add(m);
    }catch(e){}
  });
}

function photoProp(src,w,h,y){
  const g=new THREE.Group();
  const tex=photoTex(src);
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshBasicMaterial({map:tex,transparent:true,alphaTest:0.35,side:THREE.DoubleSide}));
  plane.position.y=y;plane.renderOrder=3;g.add(plane);g.userData.plane=plane;
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(w*1.1,w*0.5),
    new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=0.015;shadow.renderOrder=1;g.add(shadow);
  return g;
}

/* ---------- store construction ---------- */
function buildStore(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x8fa8bc);
  scene.fog=new THREE.Fog(0xcbb894,85,175);
  scene.add(new THREE.HemisphereLight(0xfff6e8,0x5c6a7e,1.28));
  const sun=new THREE.DirectionalLight(0xffe0b8,2.7);
  sun.position.set(42,20,30);sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:30,bottom:-30,near:5,far:110});
  sun.shadow.bias=-0.0004;if(qualityDropped)sun.castShadow=false;scene.add(sun);sunLight=sun;
  const fill=new THREE.DirectionalLight(0x9fc0e8,0.38);fill.position.set(-24,26,-14);scene.add(fill);

  const floorTex=canvasTex(1024,1024,(g,w,h)=>{g.fillStyle='#e6d6b8';g.fillRect(0,0,w,h);
    const r=mulberry(7);for(let i=0;i<2600;i++){g.fillStyle=`rgba(${140+r()*60|0},${125+r()*50|0},${100+r()*40|0},.12)`;
      g.fillRect(r()*w,r()*h,2,2);}
    g.strokeStyle='#8a7a63';g.lineWidth=4;
    for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,h);g.stroke();
      g.beginPath();g.moveTo(0,i*128);g.lineTo(w,i*128);g.stroke();}});
  floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;floorTex.repeat.set(7,5);floorTex.anisotropy=8;
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(47,33),
    new THREE.MeshStandardMaterial({map:floorTex,roughness:0.08,metalness:0.28,envMapIntensity:1.2}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const apron=new THREE.Mesh(new THREE.PlaneGeometry(160,120),mat(0x55604f,1));
  apron.rotation.x=-Math.PI/2;apron.position.y=-0.03;apron.receiveShadow=true;scene.add(apron);

  // Full-height walls on ALL sides (360 orbit) with Diablo wall-fade:
  // the wall(s) between camera and interior fade to ~13% smoothly.
  wallSegments=[];ceilingMats=[];
  function wallSeg(nx,nz){const seg={normal:new THREE.Vector3(nx,0,nz),items:[],opacity:1};
    wallSegments.push(seg);return seg;}
  function wallBox(seg,w,h,d,color,x,y,z,rough=0.9,baseOpacity=1){
    const m=new THREE.MeshStandardMaterial({color,roughness:rough,transparent:true,
      opacity:baseOpacity,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);seg.items.push({mesh,mat:m,base:baseOpacity});return mesh;}
  function wallPlane(seg,w,h,color,x,y,z,ry,baseOpacity=1,rough=0.6){
    const m=new THREE.MeshStandardMaterial({color,roughness:rough,transparent:true,
      opacity:baseOpacity,side:THREE.DoubleSide,metalness:0.15});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
    mesh.position.set(x,y,z);mesh.rotation.y=ry;scene.add(mesh);
    seg.items.push({mesh,mat:m,base:baseOpacity});return mesh;}
  const W={back:wallSeg(0,-1),left:wallSeg(-1,0),front:wallSeg(0,1),right:wallSeg(1,0)};
  // Back (north) + Left (west): solid, blue/yellow facade band, windows outside
  wallBox(W.back,47,6.4,0.4,0xe8e2d4,0,3.2,-16.2,0.95);
  wallBox(W.back,47,1.15,0.46,0x0b4ea2,0,5.85,-16.2,0.7);
  wallBox(W.back,47,0.28,0.48,0xffd21a,0,5.18,-16.2,0.7);
  for(let x=-18;x<=18;x+=6)wallPlane(W.back,3.6,1.5,0x9fd4e8,x,4.15,-16.43,Math.PI,0.85,0.15);
  wallBox(W.left,0.4,6.4,33,0xe8e2d4,-23.2,3.2,0,0.95);
  wallBox(W.left,0.46,1.15,33,0x0b4ea2,-23.2,5.85,0,0.7);
  wallBox(W.left,0.48,0.28,33,0xffd21a,-23.2,5.18,0,0.7);
  for(let z=-12;z<=12;z+=6)wallPlane(W.left,3.6,1.5,0x9fd4e8,-23.43,4.15,z,-Math.PI/2,0.85,0.15);
  // Right (east): solid lower + glass upper + facade band
  wallBox(W.right,0.4,2.0,33,0xe8e2d4,23.2,1.0,0,0.95);
  wallBox(W.right,0.16,3.0,33,0x9fd4e8,23.2,3.5,0,0.15,0.3);
  wallBox(W.right,0.46,1.15,33,0x0b4ea2,23.2,5.85,0,0.7);
  wallBox(W.right,0.48,0.28,33,0xffd21a,23.2,5.18,0,0.7);
  for(let z=-14;z<=14;z+=4)wallBox(W.right,0.24,5.2,0.24,0x39434f,23.2,2.6,z,0.5);
  // Front (south): storefront glass + solid ends + entrance + canopy + disc
  wallBox(W.front,9,6.4,0.4,0xe8e2d4,-19,3.2,16.2,0.95);
  wallBox(W.front,5,6.4,0.4,0xe8e2d4,20.9,3.2,16.2,0.95);
  wallBox(W.front,30,0.9,0.4,0xe8e2d4,-0.5,0.45,16.2,0.95);
  wallBox(W.front,30,3.6,0.16,0x9fd4e8,-0.5,2.7,16.2,0.15,0.3);
  wallBox(W.front,47,1.15,0.46,0x0b4ea2,0,5.85,16.2,0.7);
  wallBox(W.front,47,0.28,0.48,0xffd21a,0,5.18,16.2,0.7);
  for(let x=-14;x<=13;x+=3.4)wallBox(W.front,0.22,4.5,0.24,0x39434f,x,2.7,16.2,0.5);
  for(let i=0;i<3;i++)wallBox(W.front,2.2,3.2,0.12,0xbfe6f5,14.6+i*2.5,1.6,16.25,0.12,0.4);
  wallBox(W.front,9,0.35,2.6,0x0b4ea2,17,3.75,17.3,0.6);
  wallBox(W.front,9,0.5,0.2,0xffd21a,17,3.4,18.55,0.6);
  // Exterior parking (south, only 13m deep so it never dominates the store):
  // detailed asphalt canvas + detailed low-poly cars/trees/lamps/hedges.
  // All static parts are merged by material bucket (vertex colours), so the
  // whole car park is ~5 draw calls instead of hundreds. It sits outside the
  // brain obstacle polygons (agents stay inside); full 360 orbit is kept, so
  // cars/trees are modelled all round. Canvas is 40px/m: X/Y map metres->px.
  {
    const PARK={x0:-25,z0:16.7,w:50,d:13,bayW:2.5,bayX0:-23.75,bays:19,
      northZ:19.0,southZ:27.4,crossBay:16,disabledBay:15};
    const parkTex=canvasTex(2000,520,(g,w,h)=>{
      const X=x=>(x-PARK.x0)*40,Y=z=>(z-PARK.z0)*40,r=mulberry(20261221);
      g.fillStyle='#41464e';g.fillRect(0,0,w,h);
      for(let i=0;i<48;i++){ // worn patches / repairs
        g.fillStyle=`rgba(${28+r()*40|0},${32+r()*40|0},${38+r()*42|0},${0.06+r()*0.12})`;
        g.beginPath();g.ellipse(r()*w,r()*h,40+r()*190,16+r()*60,r()*3,0,7);g.fill();}
      for(let i=0;i<15000;i++){const v=48+r()*82|0; // aggregate noise
        g.fillStyle=`rgba(${v},${v+4},${v+11},${0.15+r()*0.32})`;
        g.fillRect(r()*w,r()*h,2,2);}
      g.strokeStyle='rgba(16,18,22,.5)';g.lineWidth=2; // cracks
      for(let i=0;i<26;i++){let x=r()*w,y=r()*h;g.beginPath();g.moveTo(x,y);
        for(let k=0;k<5;k++){x+=(r()-0.5)*130;y+=(r()-0.5)*54;g.lineTo(x,y);}g.stroke();}
      g.strokeStyle='rgba(20,22,26,.38)';g.lineWidth=3; // expansion joints, 5m grid
      for(let x=0;x<=w;x+=200){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
      for(let y=0;y<=h;y+=200){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
      for(let i=0;i<PARK.bays;i++){ // oil stains where engines sit
        if(r()<0.45)continue;const cx=PARK.bayX0+(i+0.5)*PARK.bayW;
        [18.6,27.9].forEach(z=>{g.fillStyle=`rgba(12,13,16,${0.13+r()*0.18})`;
          g.beginPath();g.ellipse(X(cx+(r()-0.5)*0.7),Y(z+(r()-0.5)*0.8),22+r()*30,13+r()*20,0,0,7);g.fill();});}
      // concrete curb/sidewalk strips (store side + far side) with joints
      g.fillStyle='#969da1';g.fillRect(0,0,w,Y(17.05));g.fillRect(0,Y(29.35),w,h-Y(29.35));
      g.fillStyle='rgba(70,76,80,.65)';
      for(let x=0;x<=w;x+=100){g.fillRect(x,0,3,Y(17.05));g.fillRect(x,Y(29.35),3,h-Y(29.35));}
      g.fillStyle='#f2c230';g.fillRect(0,Y(17.02),w,4);g.fillRect(0,Y(29.35),w,4);
      // disabled bay (north row, beside the crossing, left empty to read)
      const dbx=PARK.bayX0+PARK.disabledBay*PARK.bayW;
      g.fillStyle='#1d5fae';g.fillRect(X(dbx),Y(17.05),PARK.bayW*40,Y(21.3)-Y(17.05));
      g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=4;
      g.strokeRect(X(dbx)+3,Y(17.05)+3,PARK.bayW*40-6,Y(21.3)-Y(17.05)-6);
      g.fillStyle='#fff';g.font='700 96px system-ui,sans-serif';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText('♿',X(dbx+PARK.bayW/2),Y(19.35));
      // bay lines: 2.5m bays, north row + south row, wheel stops at the curb
      g.strokeStyle='rgba(245,247,248,.92)';g.lineWidth=5;g.lineCap='round';
      for(let i=0;i<=PARK.bays;i++){const x=X(PARK.bayX0+i*PARK.bayW);
        g.beginPath();g.moveTo(x,Y(17.05));g.lineTo(x,Y(21.3));g.stroke();
        g.beginPath();g.moveTo(x,Y(25.1));g.lineTo(x,Y(29.35));g.stroke();}
      g.fillStyle='rgba(212,217,221,.9)';
      for(let i=0;i<PARK.bays;i++){if(i===PARK.crossBay)continue;
        const cx=PARK.bayX0+(i+0.5)*PARK.bayW;
        g.fillRect(X(cx-0.8),Y(17.3),64,9);g.fillRect(X(cx-0.8),Y(28.95),64,9);}
      // driving aisle: edge lines, dashed centre, direction arrows, drains
      g.fillStyle='rgba(245,247,248,.55)';
      g.fillRect(0,Y(21.3),w,4);g.fillRect(0,Y(25.1)-4,w,4);
      for(let x=-23;x<23;x+=3)g.fillRect(X(x),Y(23.2)-3,72,6);
      const arrow=(cx,dir)=>{g.fillStyle='rgba(248,249,250,.78)';
        const y=Y(23.2);g.fillRect(X(cx)-dir*58,y-11,dir*116,22);
        g.beginPath();g.moveTo(X(cx)+dir*104,y);g.lineTo(X(cx)+dir*52,y-38);
        g.lineTo(X(cx)+dir*52,y+38);g.closePath();g.fill();};
      arrow(-13,1);arrow(7,-1);
      [-19,-7,5,20].forEach(x=>{g.fillStyle='#262b31';g.fillRect(X(x),Y(21.55),54,20);
        g.fillStyle='#4c545d';for(let k=0;k<5;k++)g.fillRect(X(x)+5+k*10,Y(21.55)+3,5,14);});
      [[-10,23.9],[12.5,22.5]].forEach(([x,z])=>{g.strokeStyle='rgba(24,27,32,.8)';
        g.lineWidth=5;g.beginPath();g.arc(X(x),Y(z),24,0,7);g.stroke();
        g.beginPath();g.arc(X(x),Y(z),13,0,7);g.stroke();});
      // pedestrian crossing: zebra corridor from the entrance (x~17.5) south
      const cx0=PARK.bayX0+PARK.crossBay*PARK.bayW; // 16.25 .. 18.75
      g.fillStyle='rgba(248,249,250,.94)';
      for(let z=17.4;z<29.15;z+=1.05)g.fillRect(X(cx0+0.2),Y(z),(PARK.bayW-0.4)*40,22);
      g.fillStyle='#f2c230';
      g.fillRect(X(cx0),0,6,h);g.fillRect(X(cx0+PARK.bayW)-6,0,6,h);
    });
    parkTex.anisotropy=8;
    const parking=new THREE.Mesh(new THREE.PlaneGeometry(PARK.w,PARK.d),
      new THREE.MeshStandardMaterial({map:parkTex,roughness:0.96}));
    parking.rotation.x=-Math.PI/2;
    parking.position.set(0,0.005,PARK.z0+PARK.d/2);
    parking.receiveShadow=true;scene.add(parking);

    // --- merged static geometry buckets (vertex-coloured) ---
    const buckets={paint:[],glass:[],trim:[],lights:[],shadow:[]};
    let carM=new THREE.Matrix4();
    const part=(bucket,geo,color,x,y,z,rx=0,ry=0,rz=0)=>{
      const gg=geo.index?geo.toNonIndexed():geo;
      const local=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),
        new THREE.Vector3(1,1,1));
      gg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(carM,local));
      if(bucket!=='shadow'){const c=new THREE.Color(color),
        n=gg.attributes.position.count,col=new Float32Array(n*3);
        for(let i=0;i<n;i++){col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b;}
        gg.setAttribute('color',new THREE.BufferAttribute(col,3));}
      buckets[bucket].push(gg);};
    const bx=(b,w,h,d,c,x,y,z,rx,ry,rz)=>part(b,new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
    const cyl=(b,r0,r1,len,c,x,y,z,rx,ry,rz,seg=14)=>
      part(b,new THREE.CylinderGeometry(r0,r1,len,seg),c,x,y,z,rx,ry,rz);
    const sph=(b,r,c,x,y,z)=>part(b,new THREE.SphereGeometry(r,9,7),c,x,y,z);
    const ell=(b,r,sx,sy,sz,c,x,y,z,ry=0)=>{const g=new THREE.SphereGeometry(r,12,8);
      g.scale(sx,sy,sz);part(b,g,c,x,y,z,0,ry,0);};
    const tor=(b,R,tube,c,x,y,z,rx=0,ry=0,rz=0,arc=Math.PI*2)=>
      part(b,new THREE.TorusGeometry(R,tube,7,18,arc),c,x,y,z,rx,ry,rz);
    const shade=(c,f)=>{const col=new THREE.Color(c);col.multiplyScalar(f);return col.getHex();};
    /* Curved car silhouette: side profile (x=longitudinal front+, y=height)
     * extruded across the width with a bevel, so hood/roof/tail flow and
     * every edge is rounded — not stacked boxes. Points are [x,y] with
     * optional quadratic control via midpoint smoothing. */
    const profile=(b,pts,width,c,bevel=0.075)=>{
      const sh=new THREE.Shape();
      sh.moveTo(pts[0][0],pts[0][1]);
      for(let i=1;i<pts.length;i++){
        const [x,y]=pts[i],[px,py]=pts[i-1];
        sh.quadraticCurveTo(px,py,(px+x)/2,(py+y)/2);
      }
      sh.quadraticCurveTo(pts[pts.length-1][0],pts[pts.length-1][1],pts[0][0],pts[0][1]);
      const g=new THREE.ExtrudeGeometry(sh,{depth:Math.max(0.1,width-bevel*2),
        bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel*0.9,bevelSegments:2,curveSegments:5});
      g.rotateY(-Math.PI/2);            // shape x -> +z (front), extrusion -> -x
      g.translate(width/2,0,0);
      part(b,g,c,0,0,0);
    };

    // Detailed low-poly car. Local +z = front. Types: hatch / SUV / van.
    function buildCar(color,type,x,z,ry){
      const S={hatch:{L:4.05,W:1.78,H:1.47,wr:0.32,top:0.92,cabL:2.05,cabZ:-0.28,hood:0.80},
               sedan:{L:4.62,W:1.84,H:1.44,wr:0.33,top:0.90,cabL:2.15,cabZ:-0.42,hood:0.78},
               estate:{L:4.68,W:1.86,H:1.50,wr:0.33,top:0.94,cabL:2.85,cabZ:-0.55,hood:0.80},
               suv:{L:4.55,W:1.90,H:1.72,wr:0.37,top:1.08,cabL:2.45,cabZ:-0.32,hood:0.98},
               van:{L:4.65,W:1.95,H:1.92,wr:0.35,top:1.12,cabL:3.55,cabZ:-0.42,hood:1.02}}[type];
      carM=new THREE.Matrix4().compose(new THREE.Vector3(x,0,z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)),
        new THREE.Vector3(1,1,1));
      const{L,W,H,wr,top}=S,cabH=H-top,cabY=top+cabH/2-0.03;
      part('shadow',new THREE.PlaneGeometry(W+0.42,L+0.34),0,0,0.02,0,-Math.PI/2);
      // body shell: one bevelled extruded profile — flowing hood,
      // beltline and tail with rounded shoulders, like a real car
      profile('paint',[
        [L/2-0.28,0.20],[L/2-0.02,0.34],[L/2-0.04,0.58],[L/2-0.42,S.hood],
        [L/2-1.05,top-0.03],[0.55,top],[-L/2+0.55,top-0.01],[-L/2+0.10,top-0.16],
        [-L/2+0.02,0.62],[-L/2+0.06,0.34],[-L/2+0.30,0.20]],W,color,0.085);
      // shoulder crease + lower door sculpting (darker paint shade)
      [-1,1].forEach(s=>{
        bx('paint',0.03,0.05,L*0.66,shade(color,1.18),s*(W/2+0.005),top-0.14,-0.12);
        bx('paint',0.025,0.30,L*0.52,shade(color,0.88),s*(W/2+0.002),0.52,-0.10);
      });
      ell('trim',0.5,W*0.96,0.30,0.34,0x23272d,0,0.34,L/2-0.10);   // rounded bumpers
      ell('trim',0.5,W*0.96,0.30,0.34,0x23272d,0,0.36,-L/2+0.10);
      bx('trim',W*0.86,0.10,L*0.80,0x1d2126,0,0.20,0);             // underbody
      [-1,1].forEach(s=>{
        bx('trim',0.05,0.14,L*0.62,0x23272d,s*(W/2-0.01),0.34,-0.05);   // side skirt
        bx('trim',0.03,0.045,L*0.58,0xd7dde3,s*(W/2+0.012),0.78,-0.08); // chrome waist trim
        [0.42,-0.48].forEach(dz=>bx('trim',0.025,0.52,0.03,0x14181d,s*(W/2+0.008),0.66,dz)); // door seams
        [0.18,-0.72].forEach(dz=>bx('trim',0.035,0.045,0.24,0xc9d2da,s*(W/2+0.02),0.86,dz)); // handles
        bx('lights',0.03,0.07,0.16,0xf39c2c,s*(W/2+0.015),0.74,L/2-0.78); // side indicator
        bx('trim',0.16,0.04,0.05,0x23272d,s*(W/2+0.05),top+0.20,S.cabZ+S.cabL/2-0.12); // mirror arm
        ell('paint',0.5,0.13,0.20,0.30,color,s*(W/2+0.15),top+0.23,S.cabZ+S.cabL/2-0.12); // rounded housing
        ell('glass',0.5,0.10,0.15,0.05,0xa9cddd,s*(W/2+0.15),top+0.23,S.cabZ+S.cabL/2-0.27); // mirror glass
      });
      // grille, headlights/DRL, taillights, plates
      ell('trim',0.5,W*0.58,0.24,0.10,0x161a20,0,0.62,L/2+0.02);    // grille surround
      [0.56,0.63,0.70].forEach(y=>bx('trim',W*0.50,0.022,0.03,0xd7dde3,0,y,L/2+0.075)); // chrome slats
      ell('trim',0.5,0.16,0.16,0.05,0xc9d2da,0,0.63,L/2+0.08);      // badge
      [-1,1].forEach(s=>{
        ell('lights',0.5,0.52,0.17,0.10,0xfff1bd,s*W*0.34,0.74,L/2+0.01,s*0.18); // swept headlight
        bx('lights',0.40,0.04,0.04,0xffffff,s*W*0.34,0.82,L/2+0.05);             // DRL strip
        sph('lights',0.055,0xffffff,s*W*0.30,0.74,L/2+0.07);                     // projector lens
        sph('lights',0.045,0xe8f2ff,s*W*0.40,0.74,L/2+0.06);
        ell('lights',0.5,0.54,0.15,0.09,0xc0161d,s*W*0.34,0.80,-L/2-0.01,-s*0.15); // taillight
        bx('lights',0.16,0.06,0.04,0xf39c2c,s*W*0.44,0.68,-L/2-0.04);
        ell('lights',0.5,0.14,0.10,0.06,0xfff1bd,s*W*0.40,0.40,L/2+0.05);        // fog lamp
      });
      bx('lights',W*0.42,0.035,0.03,0xe0232e,0,0.84,-L/2-0.045);   // rear light bar
      bx('trim',0.54,0.14,0.04,0xf4f6f7,0,0.42,L/2+0.085);
      bx('trim',0.54,0.14,0.04,0xf4f6f7,0,0.55,-L/2-0.065);
      // glasshouse: bevelled extruded cabin — raked windshield, curved
      // roofline, tapered tail; tinted glass over a dark interior core
      const cabF=S.cabZ+S.cabL/2,cabR=S.cabZ-S.cabL/2;
      profile('glass',[
        [cabF+0.28,top-0.04],[cabF-0.42,H-0.10],[cabR+0.55,H-0.06],
        [cabR-0.22,top+0.06],[cabR+0.10,top-0.10],[cabF-0.10,top-0.12]],
        W*0.82,type==='van'?0x1b2c3c:0x162635,0.07);
      // painted roof panel following the curve + panoramic option tint
      profile('paint',[
        [cabF-0.38,H-0.13],[cabF-0.62,H-0.015],[cabR+0.62,H-0.005],
        [cabR+0.34,H-0.12],[cabR+0.70,H-0.16],[cabF-0.70,H-0.17]],
        W*0.76,shade(color,1.04),0.045);
      [-1,1].forEach(s=>{
        bx('paint',0.07,cabH,0.09,color,s*W*0.415,cabY,S.cabZ+S.cabL/2-0.05,0.35);   // A-pillar
        bx('paint',0.07,cabH,0.10,color,s*W*0.415,cabY,S.cabZ-S.cabL/2+0.05,-0.28);  // C-pillar
        bx('trim',0.04,cabH*0.92,0.06,0x14181d,s*W*0.425,cabY,S.cabZ+0.05);         // B-pillar
        bx('trim',0.03,0.04,S.cabL*0.94,0xd7dde3,s*W*0.43,top+0.03,S.cabZ);         // window sill
      });
      if(type==='suv'){[-1,1].forEach(s=>
          bx('trim',0.06,0.06,S.cabL*0.72,0xc9d2da,s*W*0.30,H+0.035,S.cabZ-0.05)); // roof rails
        bx('trim',W*0.62,0.16,0.08,0xb9c4cd,0,0.30,L/2+0.06);}                    // skid plate
      if(type==='hatch')bx('paint',W*0.72,0.05,0.34,color,0,H-0.02,S.cabZ-S.cabL/2-0.18,-0.22); // spoiler
      if(type==='van'){[-1,1].forEach(s=>{ // panel sides aft of cab + sliding-door rail
          bx('paint',0.04,cabH*0.86,S.cabL*0.58,color,s*W*0.425,cabY,S.cabZ-S.cabL*0.18);
          bx('trim',0.03,0.04,1.5,0x2a2f36,s*(W/2+0.01),top+0.12,-0.55);});
        bx('trim',0.035,cabH*0.9,0.04,0x14181d,0,cabY,-L/2-0.02);}                // rear-door seam
      if(type!=='van')part('paint',new THREE.ConeGeometry(0.07,0.16,6),color,
        0,H+0.06,S.cabZ-S.cabL*0.34,-0.5);                                        // shark-fin antenna
      // wheels: torus tyre with sidewall, arch lip, brake disc, 5 spokes
      const wz=L/2-(type==='hatch'?0.78:0.88);
      [-1,1].forEach(sx=>[-1,1].forEach(sz=>{
        bx('trim',0.07,wr*1.85,wr*2.25,0x101318,sx*(W/2-0.035),wr,sz*wz); // arch backing
        tor('trim',wr+0.055,0.045,shade(color,0.82),sx*(W/2+0.01),wr,sz*wz,0,Math.PI/2,0,Math.PI); // arch lip
        tor('trim',wr-0.085,0.095,0x14171b,sx*(W/2-0.10),wr,sz*wz,0,Math.PI/2);  // tyre
        cyl('trim',wr*0.62,wr*0.62,0.20,0x2a3038,sx*(W/2-0.10),wr,sz*wz,0,0,Math.PI/2,16); // rim barrel
        cyl('trim',wr*0.50,wr*0.50,0.215,0x9aa6b0,sx*(W/2-0.10),wr,sz*wz,0,0,Math.PI/2,16); // brake disc
        for(let k=0;k<5;k++){const ang=k/5*Math.PI*2+0.4;
          bx('trim',0.035,wr*0.92,0.075,0xd3dae1,
            sx*(W/2+0.005),wr+Math.cos(ang)*wr*0.30,sz*wz+Math.sin(ang)*wr*0.30,ang,0,0);} // spokes
        cyl('trim',wr*0.20,wr*0.20,0.24,0x39424c,sx*(W/2-0.08),wr,sz*wz,0,0,Math.PI/2,10); // hub
      }));
      cyl('trim',0.045,0.045,0.22,0x9aa6b0,W*0.30,0.22,-L/2-0.08,Math.PI/2,0,0,10); // exhaust
    }

    // Fill bays (~64%): nose-in to the curb, ~28% reverse-parked facing the
    // aisle. Crossing + disabled bays stay empty. Own seeded rng: the sim
    // rng sequence is untouched.
    const carCols=[0xf2f3f4,0xc9ced4,0x2b2f36,0x5d6d7e,0x2471a3,0xc0392b,0x1e5631,
      0xd8cfc0,0xe67e22,0x6c3483,0x922b3c,0x148f77];
    const carTypes=['hatch','sedan','suv','hatch','estate','suv','van','sedan','hatch','suv'];
    const pr=mulberry(20261243);let carN=0; // seed picked for even bay spread (23 cars)
    // Hero GLB bays (real Sketchfab cars) — procedural fill skips these.
    const heroBays={'north:2':'ford','north:5':'porsche','north:8':'camaro',
      'north:11':'scion','south:4':'camaro','south:13':'porsche'};
    heroCarSpots=[];
    [['north',PARK.northZ,Math.PI],['south',PARK.southZ,0]].forEach(([row,cz,noseIn])=>{
      for(let i=0;i<PARK.bays;i++){
        if(i===PARK.crossBay)continue;
        if(row==='north'&&i===PARK.disabledBay)continue;
        const hero=heroBays[row+':'+i];
        if(hero){heroCarSpots.push({model:hero,
          x:PARK.bayX0+(i+0.5)*PARK.bayW,z:cz,
          ry:(row==='south'&&i===13)?noseIn+Math.PI:noseIn});continue;}
        if(pr()>0.64)continue;
        const cx=PARK.bayX0+(i+0.5)*PARK.bayW+(pr()-0.5)*0.14;
        buildCar(carCols[(carN*7+((pr()*4)|0))%carCols.length],
          carTypes[(carN*5+((pr()*3)|0))%carTypes.length],
          cx,cz+(pr()-0.5)*0.12,(pr()<0.28?noseIn+Math.PI:noseIn)+(pr()-0.5)*0.03);
        carN++;
      }});

    // --- landscape: curbs, hedge, trees, lamp posts, bollards, P sign ---
    carM=new THREE.Matrix4();
    const curb=(x,z,w,d)=>bx('trim',w,0.15,d,0xb7bcbe,x,0.075,z);
    curb(-4.4,29.55,41.2,0.28);curb(21.9,29.55,6.2,0.28);   // south, crossing gap
    curb(-4.4,16.82,41.2,0.24);curb(21.9,16.82,6.2,0.24);   // store side, entrance gap
    curb(-24.9,23.2,0.28,13);curb(24.9,23.2,0.28,13);
    const greens=[0x356b3d,0x2c5a34,0x3f7a45];
    const hedge=(x0,x1,z)=>{bx('trim',x1-x0,0.55,0.62,0x2c5a34,(x0+x1)/2,0.42,z);
      for(let x=x0+0.35;x<x1;x+=0.72)
        sph('trim',0.42+(Math.abs(Math.round(x*13))%3)*0.05,
          greens[Math.abs(Math.round(x*7))%3],x,0.72,
          z+(Math.round(x*10)%2?0.10:-0.10));};
    hedge(-24.6,15.9,30.25);hedge(19.1,24.6,30.25);          // south, crossing gap
    [-24.55,24.55].forEach(x=>{bx('trim',0.62,0.55,9.6,0x2c5a34,x,0.42,24.4);
      for(let z=19.9;z<29.2;z+=0.72)
        sph('trim',0.44+(Math.abs(Math.round(z*11))%3)*0.05,
          greens[Math.abs(Math.round(z*7))%3],x,0.72,z);});
    function tree(x,z,s){
      bx('trim',1.5*s,0.16,1.5*s,0x5d4a33,x,0.08,z);                       // soil planter
      cyl('trim',0.09*s,0.15*s,1.9*s,0x6b4a2f,x,0.95*s,z,0,0,0,8);        // trunk
      cyl('trim',0.045*s,0.06*s,1.15*s,0x6b4a2f,x-0.34*s,2.15*s,z,0,0,0.62,7);
      cyl('trim',0.045*s,0.06*s,1.15*s,0x6b4a2f,x+0.34*s,2.15*s,z,0.3,0,-0.62,7);
      [[0,3.15,0,1.12],[-0.72,2.62,0.18,0.82],[0.72,2.68,-0.14,0.86],
       [0.1,2.55,0.62,0.74],[-0.16,3.62,-0.3,0.78]].forEach(([dx,dy,dz,rr],i)=>
        sph('trim',rr*s,greens[i%3],x+dx*s,dy*s,z+dz*s));                  // foliage
    }
    tree(-20,30.65,1.05);tree(-10,30.75,0.92);tree(0,30.65,1.1);
    tree(10,30.75,0.95);tree(22.5,30.65,1.0);
    tree(-24.0,17.7,0.85);tree(24.0,17.7,0.85);                            // storefront corners
    function lamp(x,z){ // on the south curb, arm reaching north over the bays
      cyl('trim',0.16,0.20,0.35,0x39424c,x,0.18,z,0,0,0,10);
      cyl('trim',0.055,0.075,4.7,0x39424c,x,2.35,z,0,0,0,8);
      bx('trim',0.09,0.09,1.15,0x39424c,x,4.72,z-0.55);
      bx('trim',0.34,0.12,0.62,0x2b3138,x,4.68,z-1.05);
      bx('lights',0.26,0.04,0.5,0xffe6b0,x,4.61,z-1.05);
    }
    [-18.75,-6.25,6.25,21.25].forEach(x=>lamp(x,29.5));
    [[16.0,17.3],[19.0,17.3],[16.0,29.1],[19.0,29.1]].forEach(([x,z])=>{  // crossing bollards
      cyl('trim',0.09,0.09,0.85,0xf2c230,x,0.43,z,0,0,0,10);
      cyl('trim',0.095,0.095,0.16,0x1d2126,x,0.62,z,0,0,0,10);});
    cyl('trim',0.045,0.045,2.3,0x5d6d7e,13.4,1.15,17.15,0,0,0,8);         // P-sign pole
    const pSign=new THREE.Mesh(new THREE.PlaneGeometry(0.85,0.85),
      new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:0.6,
        map:canvasTex(256,256,g=>{g.fillStyle='#0b4ea2';g.fillRect(0,0,256,256);
          g.strokeStyle='#fff';g.lineWidth=12;g.strokeRect(14,14,228,228);
          g.fillStyle='#fff';g.font='900 168px system-ui,sans-serif';
          g.textAlign='center';g.textBaseline='middle';g.fillText('P',128,138);})}));
    pSign.position.set(13.4,2.15,17.15);pSign.castShadow=true;scene.add(pSign);

    const bucketMats={
      paint:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:0.30,metalness:0.18,
        clearcoat:1,clearcoatRoughness:0.12,envMapIntensity:1.15}),
      glass:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:0.07,metalness:0.10,
        clearcoat:1,transparent:true,opacity:0.92,envMapIntensity:1.4}),
      trim:new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.86,metalness:0.08}),
      lights:new THREE.MeshBasicMaterial({vertexColors:true}),
      shadow:new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false})};
    Object.entries(buckets).forEach(([k,geos])=>{if(!geos.length)return;
      const mesh=new THREE.Mesh(mergeGeometries(geos,false),bucketMats[k]);
      mesh.castShadow=k!=='shadow'&&k!=='lights';
      mesh.receiveShadow=k!=='shadow';
      if(k==='shadow')mesh.renderOrder=1;
      mesh.name='parking-'+k;scene.add(mesh);});
  }
  // Ceiling group: roof slab + beams + light strips, fades from above
  ceilingGroup=new THREE.Group();scene.add(ceilingGroup);
  function ceilMesh(geo,color,x,y,z,emissive=0){
    const m=new THREE.MeshStandardMaterial({color,roughness:0.8,transparent:true,
      side:THREE.DoubleSide,emissive:emissive?0xfff2d8:0x000000,emissiveIntensity:emissive});
    const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);
    ceilingGroup.add(mesh);ceilingMats.push(m);return mesh;}
  ceilMesh(new THREE.BoxGeometry(47.4,0.3,33.4),0xd8d2c4,0,6.95,0);
  ceilMesh(new THREE.BoxGeometry(47.6,0.5,0.5),0x0b4ea2,0,6.75,-16.4);
  ceilMesh(new THREE.BoxGeometry(47.6,0.5,0.5),0x0b4ea2,0,6.75,16.4);
  ceilMesh(new THREE.BoxGeometry(0.5,0.5,33.6),0x0b4ea2,-23.4,6.75,0);
  ceilMesh(new THREE.BoxGeometry(0.5,0.5,33.6),0x0b4ea2,23.4,6.75,0);
  for(let x=-20;x<=20;x+=8){
    ceilMesh(new THREE.BoxGeometry(0.35,0.35,32),0x5d6f87,x,6.55,0);
    ceilMesh(new THREE.BoxGeometry(0.5,0.08,30),0xffffff,x,6.32,0,0.9);}

  // Gondolas with product-texture sides + instanced top stock
  // Gondola body 1.85m tall (was 2.15m: shelf top loomed over 1.7m shoppers);
  // product faces 1.70m centred at 0.97 (0.12 kick plate -> 1.82 top row).
  const gondolaTex=[packShelfTexture('dry',11,5,4,3.2,1.7),packShelfTexture('snacks',17,5,4,3.2,1.7),packShelfTexture('household',19,5,4,3.2,1.7),packShelfTexture('drinks',23,5,4,3.2,1.7)];
  [-12,-6,0,6].forEach((gx,gi)=>{
    const g=new THREE.Group();
    g.add(box(1.44,1.85,12.2,0x39434f,0,0.93,0,0.6));
    const tex=gondolaTex[gi];
    [-1,1].forEach(s=>{const side=new THREE.Mesh(new THREE.PlaneGeometry(12.8,1.7),
      new THREE.MeshStandardMaterial({map:tex,roughness:0.75,emissive:0xffffff,emissiveIntensity:0.18,emissiveMap:tex}));
      side.position.set(s*0.73,0.97,0);side.rotation.y=s>0?Math.PI/2:-Math.PI/2;side.receiveShadow=true;g.add(side);
      addShelfGeometry(g,12.8,1.7,0.97,5,{axis:'x',at:s*0.73,dir:s});});
    [3.56,-3.56].forEach((ez,ei)=>{const end=new THREE.Mesh(new THREE.PlaneGeometry(2.2,1.7),
      new THREE.MeshStandardMaterial({map:packShelfTexture(ei?'bakery':'parkside',31+gi*7+ei,5,1,2.2,1.7),roughness:0.7}));
      end.position.set(0,0.97,ez*1.845);end.rotation.y=ez>0?0:Math.PI;g.add(end);
      addShelfGeometry(g,2.2,1.7,0.97,5,{axis:'z',at:ez*1.845,dir:Math.sign(ez)});
      g.add(box(2.35,0.32,0.12,0xffd21a,0,2.02,ez*1.845));});
    g.add(box(2.4,0.08,13.1,0x39434f,0,1.89,0));
    g.position.set(gx,0,-3);scene.add(g);
    // instanced product boxes along the top (stock visual for drinks gondola)
    const inst=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.42,0.3),
      new THREE.MeshStandardMaterial({map:packShelfTexture(['dry','snacks','household','drinks'][gi],90+gi,2),roughness:0.8}),72);
    const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(50+gi);
    for(let i=0;i<72;i++){const sx=gx+(i%2?0.55:-0.55),sz=-9+((i/2)|0)*0.36;
      m4.makeRotationY(r()*0.3-0.15);m4.setPosition(sx,2.14,sz);inst.setMatrixAt(i,m4);
      inst.setColorAt(i,col.setHSL(0,0,0.86+r()*0.14));}
    inst.castShadow=true;scene.add(inst);
    if(gi===3)deptStockMesh.drinks=inst;
  });

  // Fridge walls (dairy / meat)
  [['dairy',-14,14.5],['meat',2.5,12.5]].forEach(([id,cx,w])=>{
    const g=new THREE.Group();
    g.add(box(w,2.7,1.6,0x2b3440,0,1.35,0,0.5));
    const ftex=packShelfTexture(id,id==='dairy'?41:43,5,4,(w-0.4)/4,2.25);
    const front=new THREE.Mesh(new THREE.PlaneGeometry(w-0.4,2.25),
      new THREE.MeshStandardMaterial({map:ftex,roughness:0.22,emissive:0xffffff,emissiveIntensity:0.32,emissiveMap:ftex}));
    front.position.set(0,1.3,0.82);g.add(front);addShelfGeometry(g,w-0.4,2.25,1.3,5,{axis:'z',at:0.82,dir:1});
    const glow=new THREE.Mesh(new THREE.BoxGeometry(w,0.14,0.14),
      new THREE.MeshStandardMaterial({color:0xbfe6ff,emissive:0xbfe6ff,emissiveIntensity:2}));
    glow.position.set(0,2.85,0.8);g.add(glow);
    g.position.set(cx,0,-14.6);scene.add(g);});

  // Produce tables + fruit piles (instanced spheres)
  const fruit=new THREE.InstancedMesh(new THREE.SphereGeometry(0.17,7,5),
    new THREE.MeshStandardMaterial({roughness:0.55}),420);
  {const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(99);let idx=0;
   for(let t=0;t<3;t++){const tz=-3.4+t*3.4;
     scene.add(box(4.6,0.95,3,0x8a6b45,17.5,0.48,tz,0.9));
     {const top=new THREE.Mesh(new THREE.BoxGeometry(4.8,0.12,3.2),new THREE.MeshStandardMaterial({map:packShelfTexture('produce',300+t,2),roughness:0.85}));top.position.set(17.5,1.0,tz);top.receiveShadow=true;scene.add(top);}
     for(let i=0;i<140&&idx<420;i++){const fx=15.6+r()*3.8,fz=tz-1.3+r()*2.6;
       m4.identity();m4.setPosition(fx,1.16+((i/35)|0)*0.13,fz);fruit.setMatrixAt(idx,m4);
       fruit.setColorAt(idx,col.set(PALETTES.produce[(r()*5)|0]));idx++;}}
   fruit.count=idx;fruit.castShadow=true;scene.add(fruit);deptStockMesh.produce=fruit;}

  // Bakery wooden shelves + bread (instanced capsules)
  {const g=new THREE.Group();
   g.add(box(9.5,2.5,1.7,0x9a7448,0,1.25,0,0.9));
   const front=new THREE.Mesh(new THREE.PlaneGeometry(9.1,2.1),
     new THREE.MeshStandardMaterial({map:packShelfTexture('bakery',61,5,3,9.1/3,2.1),roughness:0.8}));
   front.position.set(0,1.25,0.87);g.add(front);addShelfGeometry(g,9.1,2.1,1.25,5,{axis:'z',at:0.87,dir:1});
   g.add(box(9.6,0.4,1.9,0x6e4f2a,0,2.75,0));
   g.position.set(16.5,0,-12.6);scene.add(g);
   const bread=new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.16,0.34,2,6),
     new THREE.MeshStandardMaterial({color:0xd9a45b,roughness:0.9}),60);
   const m4=new THREE.Matrix4(),r=mulberry(63);
   for(let i=0;i<60;i++){m4.makeRotationZ(Math.PI/2);m4.setPosition(12.6+(i%12)*0.72,2.15+((i/12)|0)*0.0,-11.55);
     bread.setMatrixAt(i,m4);}bread.castShadow=true;scene.add(bread);deptStockMesh.bakery=bread;}

  // Freezer island with glass top
  {const g=new THREE.Group();
   g.add(box(3.2,1.05,9.5,0xe8eef4,0,0.53,0,0.4));
   g.add(box(3.3,0.18,9.6,0x0b4ea2,0,0.12,0));
   const inside=new THREE.InstancedMesh(new THREE.BoxGeometry(0.5,0.3,0.5),
     new THREE.MeshStandardMaterial({map:packShelfTexture('frozen',71,2),roughness:0.75}),90);
   const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(71);
   for(let i=0;i<90;i++){m4.identity();m4.setPosition(-1.1+(i%3)*1.1,1.12,-4.2+((i/3)|0)*0.29);
     inside.setMatrixAt(i,m4);inside.setColorAt(i,col.setHSL(0,0,0.88+r()*0.12));}
   g.add(inside);deptStockMesh.frozen=inside;
   const top=new THREE.Mesh(new THREE.BoxGeometry(3.25,0.07,9.55),
     new THREE.MeshStandardMaterial({color:0xcfeaf8,transparent:true,opacity:0.2,roughness:0.06,metalness:0.4}));
   top.position.y=1.34;g.add(top);g.position.set(-19,0,1);scene.add(g);}

  // Promo pallet + starburst
  {const g=new THREE.Group();
   g.add(box(3.4,0.18,2.2,0x9a7448,0,0.09,0,0.95));
   promoStack=new THREE.InstancedMesh(new THREE.BoxGeometry(0.62,0.5,0.62),
     new THREE.MeshStandardMaterial({map:packShelfTexture('snacks',83,2),roughness:0.8}),36);
   const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(83);let idx=0;
   for(let layer=0;layer<3;layer++)for(let i=0;i<5;i++)for(let j=0;j<3;j++){
     if(idx>=36)break;m4.makeRotationY(r()*0.24-0.12);
     m4.setPosition(-1.3+i*0.66,0.43+layer*0.52,-0.66+j*0.66);
     promoStack.setMatrixAt(idx,m4);promoStack.setColorAt(idx,col.setHSL(0,0,0.85+r()*0.15));idx++;}
   promoStack.castShadow=true;g.add(promoStack);
   const burst=new THREE.Sprite(new THREE.SpriteMaterial({map:starburstTexture(),transparent:true,depthWrite:false}));
   burst.scale.set(2.3,2.3,1);burst.position.set(0,2.9,0);burst.name='burst';g.add(burst);
   g.position.set(11,0,7.2);scene.add(g);}

  // Checkouts: detailed set + Meshy GLB added at end of buildStore
  // Cart corral: simplified instanced carts
  {for(let row=0;row<3;row++)for(let i=0;i<5;i++){ // nested real 3D carts
     const c=buildCart();c.position.set(19.7+row*1.0,0,8.9+i*0.62);
     c.rotation.y=Math.PI+(i%2?0.05:-0.05);scene.add(c);}
   scene.add(box(0.08,1.1,6.8,0x5d6f87,18.9,0.55,11.5));}

  // Backroom crates + dock
  for(let i=0;i<7;i++)scene.add(box(1.1,0.8,1.1,i%2?0xc9a06b:0xb98d55,
    -21.4+(i%3)*1.25,0.4+((i/3)|0)*0.82,-14.6+((i%2)*0.4),0.95));
  scene.add(box(3.4,2.6,0.2,0x5d6f87,-20.5,1.3,-15.9));


  // Cinematic warm light: sun shafts, floor reflection streaks, dust, posters
  {const shaftTex=canvasTex(256,256,g=>{const gr=g.createLinearGradient(0,0,256,0);
     gr.addColorStop(0,'rgba(255,214,150,0)');gr.addColorStop(.5,'rgba(255,214,150,.34)');
     gr.addColorStop(1,'rgba(255,214,150,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);});
   for(let i=0;i<5;i++){const shaft=new THREE.Mesh(new THREE.PlaneGeometry(3.2,17),
     new THREE.MeshBasicMaterial({map:shaftTex,transparent:true,depthWrite:false,
       blending:THREE.AdditiveBlending,side:THREE.DoubleSide,opacity:0.55}));
     shaft.position.set(-14+i*7,3.4,7-i*1.2);shaft.rotation.set(0.5,0.35,0.62);
     shaft.renderOrder=6;scene.add(shaft);}
   const streakTex=canvasTex(128,256,g=>{const gr=g.createLinearGradient(0,0,0,256);
     gr.addColorStop(0,'rgba(255,240,210,.5)');gr.addColorStop(1,'rgba(255,240,210,0)');
     g.fillStyle=gr;g.fillRect(0,0,128,256);});
   for(let i=0;i<7;i++){const st=new THREE.Mesh(new THREE.PlaneGeometry(1.6,9),
     new THREE.MeshBasicMaterial({map:streakTex,transparent:true,depthWrite:false,opacity:0.5}));
     st.rotation.x=-Math.PI/2;st.rotation.z=0.5;st.position.set(-16+i*5.2,0.02,8.5);
     st.renderOrder=2;scene.add(st);}
   const dustGeo=new THREE.BufferGeometry();const dn=260,dp=new Float32Array(dn*3),dr=mulberry(5);
   for(let i=0;i<dn;i++){dp[i*3]=-20+dr()*40;dp[i*3+1]=0.5+dr()*5;dp[i*3+2]=-14+dr()*28;}
   dustGeo.setAttribute('position',new THREE.BufferAttribute(dp,3));
   const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xffe6bb,size:0.055,
     transparent:true,opacity:0.55,depthWrite:false}));
   dust.renderOrder=7;scene.add(dust);
   // warm interior point lights (no shadow cost)
   [[-12,5.6,2],[0,5.6,-4],[12,5.6,2],[16,5.2,-10]].forEach(([x,y,z])=>{
     const pl=new THREE.PointLight(0xffd9a8,34,24,1.9);pl.position.set(x,y,z);scene.add(pl);});
   // promo posters with packshots on back wall
   ['apple','coffee-beans','parkside-pabs-20li','strawberry'].forEach((id,i)=>{
     const poster=new THREE.Mesh(new THREE.PlaneGeometry(2.0,2.6),
       new THREE.MeshStandardMaterial({map:packShelfTexture(i===2?'parkside':'produce',200+i,2),roughness:0.85}));
     poster.position.set(-18+i*11,3.6,-15.95);scene.add(poster);
     scene.add(box(2.15,0.16,0.08,0xffd21a,-18+i*11,4.98,-15.92));});
  }


  // CINEMATIC DENSITY: AO pools, window gobo, bottle pallets, flowers,
  // non-food cage, ceiling ducts, endcap signs
  {const aoTex=canvasTex(128,128,g=>{const gr=g.createRadialGradient(64,64,8,64,64,63);
     gr.addColorStop(0,'rgba(20,16,10,.5)');gr.addColorStop(1,'rgba(20,16,10,0)');
     g.fillStyle=gr;g.fillRect(0,0,128,128);});
   const ao=(x,z,w,d,op=0.85)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),
     new THREE.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false,opacity:op}));
     m.rotation.x=-Math.PI/2;m.position.set(x,0.018,z);m.renderOrder=1;scene.add(m);};
   [-12,-6,0,6].forEach(x=>ao(x,-3,4.6,15.5));
   ao(17.5,0,7.5,11.5);ao(-19,1,5.4,11.5);ao(16.5,-12.4,11,4.6);
   TILLS.forEach(x=>ao(x,11,4,5.2));ao(11,7.2,5,3.8);
   // window-light gobo: warm slatted sunlight pools on floor (east windows)
   const goboTex=canvasTex(512,512,g=>{g.clearRect(0,0,512,512);
     for(let i=0;i<9;i++){const gr=g.createLinearGradient(i*58,0,i*58+34,0);
       gr.addColorStop(0,'rgba(255,190,110,0)');gr.addColorStop(.5,'rgba(255,196,118,.55)');
       gr.addColorStop(1,'rgba(255,190,110,0)');g.fillStyle=gr;
       g.save();g.translate(256,256);g.rotate(0.62);g.fillRect(-360+i*58,-360,34,720);g.restore();}});
   const gobo=new THREE.Mesh(new THREE.PlaneGeometry(46,32),
     new THREE.MeshBasicMaterial({map:goboTex,transparent:true,depthWrite:false,
       blending:THREE.AdditiveBlending,opacity:0.16}));
   gobo.rotation.x=-Math.PI/2;gobo.position.y=0.025;gobo.renderOrder=2;scene.add(gobo);
   // bottle pallets (drinks stacks) near gondola end, in open floor gaps
   [[9.8,-9.8,'drinks'],[9.8,-7.6,'drinks'],[-19.0,7.8,'dry']].forEach(([x,z,set],pi)=>{
     const g=new THREE.Group();g.add(box(1.7,0.14,1.5,0x9a7448,0,0.07,0,0.95));
     const inst=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.52,0.34),
       new THREE.MeshStandardMaterial({map:packShelfTexture(set,400+pi,2),roughness:0.6}),36);
     const m4=new THREE.Matrix4(),r=mulberry(400+pi);let idx=0;
     for(let layer=0;layer<3;layer++)for(let i=0;i<4;i++)for(let j=0;j<3;j++){
       m4.makeRotationY(r()*0.14-0.07);m4.setPosition(-0.6+i*0.4,0.4+layer*0.54,-0.45+j*0.45);
       inst.setMatrixAt(idx++,m4);}
     inst.castShadow=true;g.add(inst);g.position.set(x,0,z);scene.add(g);ao(x,z,3,2.8,0.7);});
   // flower stand by entrance
   {const g=new THREE.Group();g.add(box(3.6,0.85,1.1,0x6e5638,0,0.43,0,0.9));
    const cols=[0xf2a7c3,0xe23b6e,0xf6d743,0xffffff,0xc0398a,0xf39c6b];
    const fl=new THREE.InstancedMesh(new THREE.SphereGeometry(0.21,8,6),
      new THREE.MeshStandardMaterial({roughness:0.85}),42);
    const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(77);
    for(let i=0;i<42;i++){m4.identity();
      m4.setPosition(-1.6+(i%7)*0.53,1.06+((i/7)|0)%2*0.2,-0.32+((i/14)|0)*0.34);
      fl.setMatrixAt(i,m4);fl.setColorAt(i,col.set(cols[(r()*cols.length)|0]));}
    fl.castShadow=true;g.add(fl);
    for(let i=0;i<7;i++)g.add(box(0.3,0.42,0.3,0x9aa7b4,-1.6+i*0.53,0.95,0,0.4));
    g.position.set(13.4,0,13.6);g.rotation.y=0.2;scene.add(g);ao(13.4,13.6,5,2.6,0.7);}
   // non-food cage row (clothes/tools) in centre aisle gap
   {const g=new THREE.Group();
    const cageTex=packShelfTexture('parkside',501,3,3);
    const body=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.25,7.6),
      new THREE.MeshStandardMaterial({map:cageTex,roughness:0.8}));
    body.position.y=0.72;body.castShadow=true;g.add(body);
    const wire=new THREE.Mesh(new THREE.BoxGeometry(2.0,1.35,7.7),
      new THREE.MeshStandardMaterial({color:0x8a97a8,wireframe:true,roughness:0.4,metalness:0.6}));
    wire.position.y=0.72;g.add(wire);
    g.add(box(2.1,0.3,0.14,0xffd21a,0,1.62,3.85));
    g.position.set(10.6,0,-1.5);scene.add(g);ao(10.6,-1.5,4,9.5,0.8);}
   // ceiling ducts + extra light rows (fade with ceiling)
   for(let x=-16;x<=16;x+=16){
     const duct=ceilMesh(new THREE.CylinderGeometry(0.42,0.42,31,12),0x7d8a99,x,6.15,0);
     duct.rotation.x=Math.PI/2;}
   for(let z=-12;z<=12;z+=8)
     ceilMesh(new THREE.BoxGeometry(44,0.07,0.4),0xffffff,0,6.28,z,0.9);
   // endcap price signs on gondolas
   [-12,-6,0,6].forEach((gx,gi)=>{
     const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.7,0.62),
       new THREE.MeshStandardMaterial({map:canvasTex(512,192,(g,w,h)=>{
         g.fillStyle=gi%2?'#e30613':'#ffd21a';g.fillRect(0,0,w,h);
         g.fillStyle=gi%2?'#fff':'#c00';g.font='900 74px system-ui';g.textAlign='center';
         g.fillText(gi%2?'AKCIÓ':'Heti akció',w/2,88);
         g.font='900 62px system-ui';g.fillText(gi%2?'-30%':'999 Ft',w/2,162);}),
         side:THREE.DoubleSide,roughness:0.7}));
     sign.position.set(gx,2.42,3.85);scene.add(sign);});
  }

  // Hanging department signs
  DEPTS.forEach(d=>{const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.4,0.85),
      new THREE.MeshStandardMaterial({map:signTexture(d.name,'#'+d.color.toString(16).padStart(6,'0')),
        side:THREE.DoubleSide,roughness:0.7}));
    sign.position.set(d.x,4.15,d.z);scene.add(sign);
    [-1.4,1.4].forEach(off=>scene.add(box(0.04,2.1,0.04,0x39434f,d.x+off,5.5,d.z)));});
  // Generic blue/yellow disc sign (no logo)
  const disc=new THREE.Mesh(new THREE.CircleGeometry(1.5,36),
    new THREE.MeshStandardMaterial({map:canvasTex(256,256,(g)=>{g.fillStyle='#0b4ea2';g.fillRect(0,0,256,256);
      g.fillStyle='#ffd21a';g.beginPath();g.arc(128,128,104,0,7);g.fill();
      g.fillStyle='#e30613';g.beginPath();g.moveTo(128,58);g.lineTo(178,128);g.lineTo(128,198);g.lineTo(78,128);g.closePath();g.fill();
      g.fillStyle='#0b2a52';g.font='900 44px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
      g.fillText('LÉDA',128,130);}),
      side:THREE.DoubleSide}));
  disc.position.set(0,5.1,-15.9);scene.add(disc);
  // LÉDA facade signs (front + back, fade with their wall segment)
  [[W.front,16.48,0],[W.back,-16.48,Math.PI]].forEach(([seg,z,ry])=>{
    const m=new THREE.MeshStandardMaterial({transparent:true,side:THREE.DoubleSide,roughness:0.6,
      map:canvasTex(1024,160,(g,w,h)=>{g.fillStyle='#0b4ea2';g.fillRect(0,0,w,h);
        g.fillStyle='#ffd21a';g.fillRect(0,h-18,w,18);
        g.fillStyle='#fff';g.font='900 104px system-ui,sans-serif';
        g.textAlign='center';g.textBaseline='middle';g.fillText('L É D A',w/2,h/2-6);})});
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(11,1.7),m);
    sign.position.set(0,5.85,z);sign.rotation.y=ry;scene.add(sign);
    seg.items.push({mesh:sign,mat:m,base:1});
    });
  const discF=disc.clone();discF.material=disc.material.clone();
  discF.position.set(-17,5.1,16.48);scene.add(discF);
  // Instanced 3D shelf products + detailed checkouts
  try{
    shelf3d=createShelf3D(THREE,{catalog:(typeof window!=='undefined'&&window.FF_CATALOG)||[],
      quality:qualityDropped?'low':'medium',assetVersion:ASSET_V});
    if(shelf3d&&shelf3d.group)scene.add(shelf3d.group);
  }catch(e){shelf3d=null;}
  try{
    checkoutSet=buildCheckoutSet(THREE,{money:saleCurrency});
    if(checkoutSet&&checkoutSet.group)scene.add(checkoutSet.group);
  }catch(e){checkoutSet=null;}
  loadGLBs();
  loadHeroCars();

}

/* ---------- varied articulated people ---------- */
const SKIN=[0xf2c9a4,0xe8b48c,0xc98a5e,0x9c6642,0x6f4630,0xffd9b8];
const HAIR=[0x1c1410,0x3a2415,0x6b4423,0xa8763e,0xd9c08a,0x8a8a8a,0xb03a2e,0x2e4a6b];
const CLOTH=[0xc0392b,0x2471a3,0x229954,0xf39c12,0x7d3c98,0x148f77,0xd35400,0x2e4053,
 0xf2e6d8,0x884ea0,0x1a7f8e,0xe67e22,0x566573,0xa93226,0x1e8449,0x6c3483];
const PANTS=[0x2e4053,0x1a1a2e,0x5d6d7e,0x7e5109,0x273746,0x935116];
const pickFrom=a=>a[(rng()*a.length)|0];
function limb(r,len,color){const pivot=new THREE.Group();
  const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,len,2,6),mat(color,0.9));
  m.position.y=-len/2-r*0.4;m.castShadow=true;pivot.add(m);return pivot;}
function buildPerson(staff){
  const g=new THREE.Group();
  const hgt=0.92+rng()*0.2,width=0.88+rng()*0.34;
  const skin=pickFrom(SKIN),hairC=pickFrom(HAIR),top=staff?0x0b4ea2:pickFrom(CLOTH),
        bottom=staff?0x1c2b3a:pickFrom(PANTS),female=rng()<0.52;
  const hipsY=0.92*hgt;
  const legL=limb(0.085*width,0.62*hgt,bottom),legR=limb(0.085*width,0.62*hgt,bottom);
  legL.position.set(-0.13*width,hipsY,0);legR.position.set(0.13*width,hipsY,0);
  [legL,legR].forEach(l=>{const shoe=box(0.15,0.09,0.3,pickFrom([0x22262c,0xffffff,0xc0392b,0x39434f]),0,-0.86*hgt,0.05);
    l.add(shoe);g.add(l);});
  const torso=new THREE.Group();torso.position.y=hipsY;g.add(torso);
  const chest=new THREE.Mesh(new THREE.CapsuleGeometry(0.27*width,0.42*hgt,3,8),mat(top,0.88));
  chest.position.y=0.34*hgt;chest.scale.z=0.72;chest.castShadow=true;torso.add(chest);
  if(female&&rng()<0.5){const skirt=new THREE.Mesh(new THREE.ConeGeometry(0.34*width,0.42*hgt,10,1,true),
    mat(pickFrom(CLOTH),0.9));skirt.position.y=0.02;skirt.castShadow=true;torso.add(skirt);}
  if(staff){const apron=box(0.44*width,0.72*hgt,0.05,0x123a6e,0,0.22*hgt,0.21*width,0.9);torso.add(apron);
    torso.add(box(0.44*width,0.09,0.055,0xffd21a,0,0.52*hgt,0.215*width));}
  else if(rng()<0.4){const bag=box(0.3,0.38,0.14,pickFrom(CLOTH),0.36*width,0.18*hgt,-0.05,0.9);torso.add(bag);}
  else if(rng()<0.35){const pack=box(0.42*width,0.55*hgt,0.2,pickFrom(CLOTH),0,0.36*hgt,-0.27*width,0.9);torso.add(pack);}
  const armL=limb(0.07*width,0.5*hgt,top),armR=limb(0.07*width,0.5*hgt,top);
  armL.position.set(-0.34*width,0.56*hgt,0);armR.position.set(0.34*width,0.56*hgt,0);
  [armL,armR].forEach(a=>{const hand=new THREE.Mesh(new THREE.SphereGeometry(0.075,8,8),mat(skin,0.75));
    hand.position.y=-0.66*hgt;a.add(hand);torso.add(a);});
  const headG=new THREE.Group();headG.position.y=0.78*hgt;torso.add(headG);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.19,11,9),mat(skin,0.7));
  head.position.y=0.16;head.scale.y=1.12;head.castShadow=true;headG.add(head);
  const hairStyle=(rng()*4)|0;
  const hair=new THREE.Mesh(new THREE.SphereGeometry(0.2,11,8,0,Math.PI*2,0,Math.PI*0.55),mat(hairC,0.95));
  hair.position.y=0.2;hair.rotation.x=-0.18;headG.add(hair);
  if(female&&(hairStyle===0||hairStyle===1)){ // long hair back panel
    const back=box(0.3,0.62*hgt,0.1,hairC,0,-0.18,-0.16,0.95);headG.add(back);}
  if(hairStyle===2){const bun=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),mat(hairC,0.95));
    bun.position.set(0,0.38,-0.08);headG.add(bun);}
  if(hairStyle===3){const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.21,0.22,0.12,14),mat(pickFrom(CLOTH),0.9));
    cap.position.y=0.3;headG.add(cap);
    headG.add(box(0.3,0.04,0.24,cap.material.color.getHex(),0,0.26,0.26));}
  if(rng()<0.28){[-0.08,0.08].forEach(x=>{const lens=new THREE.Mesh(
      new THREE.TorusGeometry(0.055,0.012,6,14),mat(0x22262c,0.4));
      lens.position.set(x,0.18,0.175);headG.add(lens);});}
  if(rng()<0.3){const beard=new THREE.Mesh(new THREE.SphereGeometry(0.15,12,9,0,Math.PI*2,Math.PI*0.45,Math.PI*0.4),
    mat(hairC,0.95));beard.position.set(0,0.08,0.05);headG.add(beard);}
  return{group:g,legL,legR,armL,armR,torso,headG,hgt,width};
}

/* ---- REAL 3D carried/pushed props (no photo planes) ----
 * Local axes for every prop: +Z = agent facing, +X = agent LEFT (right-handed
 * coords: forward x up = right = -X local), origin at
 * the HAND ANCHOR (cart handle centre / basket grip / crate centre-bottom).
 * Geometry is merged per material once and shared by all clones, so a wire
 * cart costs ~6 draw calls, not 60. Dimensions are real metres: cart
 * 0.60w x 1.02h x 0.95 long, basket 0.46x0.32, crate 0.58x0.40x0.30.
 * brain.js visualCircles() mirrors these exact extents for collision. */
const _propCache={};
function _bag(){const m=new Map();return{
 add(matKey,geo){if(!m.has(matKey))m.set(matKey,[]);m.get(matKey).push(geo);},
 box(matKey,w,h,d,x,y,z,ry=0,rx=0,rz=0){const g=new THREE.BoxGeometry(w,h,d);
   const e=new THREE.Euler(rx,ry,rz),q=new THREE.Quaternion().setFromEuler(e);
   g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(1,1,1)));this.add(matKey,g);},
 bar(matKey,x1,y1,z1,x2,y2,z2,r=0.011){const a=new THREE.Vector3(x1,y1,z1),b=new THREE.Vector3(x2,y2,z2);
   const d=b.clone().sub(a),len=d.length();const g=new THREE.CylinderGeometry(r,r,len,6);
   const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
   g.applyMatrix4(new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5),q,new THREE.Vector3(1,1,1)));this.add(matKey,g);},
 ball(matKey,r,x,y,z,sy=0.92){const g=new THREE.SphereGeometry(r,10,8);g.scale(1,sy,1);g.translate(x,y,z);this.add(matKey,g);},
 cyl(matKey,r,h,x,y,z,rz=0,rx=0){const g=new THREE.CylinderGeometry(r,r,h,12);
   const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,rz));
   g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(1,1,1)));this.add(matKey,g);},
 build(mats){const g=new THREE.Group();for(const[k,geos]of m){
   const mesh=new THREE.Mesh(mergeGeometries(geos),mats[k]);
   mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.sharedGeo=true;g.add(mesh);}return g;}};}
const PROP_MATS={
 steel:new THREE.MeshStandardMaterial({color:0xc7d2dd,roughness:0.32,metalness:0.85}),
 blue:new THREE.MeshStandardMaterial({color:0x0b4ea2,roughness:0.5,metalness:0.1}),
 dark:new THREE.MeshStandardMaterial({color:0x23272e,roughness:0.85}),
 wood:new THREE.MeshStandardMaterial({color:0xa87c4f,roughness:0.92}),
 woodDark:new THREE.MeshStandardMaterial({color:0x7d5a36,roughness:0.95}),
 green:new THREE.MeshStandardMaterial({color:0x1e7a46,roughness:0.65}),
 red:new THREE.MeshStandardMaterial({color:0xd92b20,roughness:0.55}),
 orange:new THREE.MeshStandardMaterial({color:0xf07d18,roughness:0.6}),
 leaf:new THREE.MeshStandardMaterial({color:0x58a83c,roughness:0.8}),
 yellow:new THREE.MeshStandardMaterial({color:0xf6c90e,roughness:0.6}),
 white:new THREE.MeshStandardMaterial({color:0xf4f1e8,roughness:0.7}),
};
const CARGO_STYLE={produce:'leaf',bakery:'yellow',dairy:'white',meat:'red',frozen:'blue',drinks:'orange',promo:'red'};
const cargoBox=new THREE.BoxGeometry(1,1,1),cargoBottle=new THREE.CylinderGeometry(0.5,0.5,1,8);
const cargoMats=new Map();
function cargoMaterial(id,dept){
 const src=window.FFBasket?.image(id);if(!src)return PROP_MATS[CARGO_STYLE[dept]||'white'];
 if(cargoMats.has(id))return cargoMats.get(id);
 const tex=new THREE.TextureLoader().load(src+ASSET_V);tex.colorSpace=THREE.SRGBColorSpace;tex.userData.shared=true;
 const mat=new THREE.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.72});mat.userData.shared=true;cargoMats.set(id,mat);return mat;
}
function addCargoSlots(g,kind){
 const cart=kind==='cart',crate=kind==='crate';
 const cargo=new THREE.Group();cargo.name='cargo';
 for(let i=0;i<6;i++){
   const mesh=new THREE.Mesh(i%3===2?cargoBottle:cargoBox,PROP_MATS.white);
   mesh.position.set((i%3-1)*(cart?0.133:0.105),cart?0.66:crate?0.27:-0.33,
     (cart?0.42:0)+(i<3?-1:1)*(cart?0.13:0.065));
   mesh.scale.set(crate?0.102:0.084,cart?0.19:crate?0.18:0.14,crate?0.108:0.087);
   mesh.rotation.y=(i%3-1)*0.11;
   mesh.visible=false;mesh.userData.sharedGeo=true;mesh.userData.home=mesh.position.toArray();cargo.add(mesh);
 }
 g.add(cargo);
}
function cargoState(a){
 if(a.crate)return Array(a.refillVisualCount||0).fill(a.restockDept);
 const items=a.cargoItems||[];
 return a.state==='queue'?items.slice(a.scanned||0):items;
}
function syncCargo(a){
 const slots=a.prop.getObjectByName('cargo').children;
 const load=cargoState(a);
 const offset=!a.crate&&a.state!=='queue'?Math.max(0,load.length-slots.length):0;
 for(let i=0;i<slots.length;i++){
   slots[i].visible=i<load.length;
   const slot=slots[i];slot.position.fromArray(slot.userData.home);
   if(slot.visible){
     const idx=i+offset+(a.state==='queue'?(a.scanned||0):0);
     const dept=load[i+offset];
     const id=a.cargoImages?.[idx]||window.FFBasket?.itemId(dept,a.id,idx);
     slot.material=cargoMaterial(id,dept);
     // Accepted pick animates from shelf-facing reach to final cargo slot.
     // Slot is owned by cart/basket throughout; no free-floating object.
     if(!a.crate&&a.pickVisual?.index===idx&&a.state!=='queue'){
       const t=clamp((sim.t-a.pickVisual.at)/750,0,1);
       const e=t*t*(3-2*t);
       slot.position.z+=.52*(1-e);
       slot.position.x+=(a.basket?.36:-.18)*(1-e);
       slot.position.y+=.36*(1-e)+Math.sin(Math.PI*t)*.16;
       // Basket grip remains in the right hand; other hand follows the item.
       // Cart keeps its left-hand grip during the brief right-hand reach.
       if(t<.88&&!a.moving&&a.body.bones){
         const hand=a.basket?'Left':'Right';a.body.group.updateMatrixWorld(true);
         const target=slot.getWorldPosition(new THREE.Vector3());
         aimHandAt(a,hand,target);
       }
     }
   }
 }
}
function buildCart(){
 if(_propCache.cart)return _propCache.cart.clone(true);
 const b=_bag();
 // wire basket: trapezoid, wide/high at handle (z=0.06), narrow/low front (z=0.88)
 const top={z0:0.06,z1:0.88,w0:0.30,w1:0.25,y0:0.97,y1:0.86};
 const bot={z0:0.16,z1:0.78,w0:0.24,w1:0.20,y:0.56};
 const lerpN=(a,c,t)=>a+(c-a)*t;
 for(const sx of[-1,1]){
   b.bar('steel',sx*top.w0,top.y0,top.z0,sx*top.w1,top.y1,top.z1,0.016); // top side rail
   b.bar('steel',sx*bot.w0,bot.y,bot.z0,sx*bot.w1,bot.y,bot.z1,0.013);   // bottom side rail
   for(let i=0;i<=9;i++){const t=i/9; // vertical side wires following taper
     b.bar('steel',sx*lerpN(bot.w0,bot.w1,t),bot.y,lerpN(bot.z0,bot.z1,t),
       sx*lerpN(top.w0,top.w1,t),lerpN(top.y0,top.y1,t),lerpN(top.z0,top.z1,t),0.007);}
   for(const t of[0.33,0.66]) // horizontal side wires
     b.bar('steel',sx*lerpN(bot.w0,top.w0,t),lerpN(bot.y,top.y0,t),lerpN(bot.z0,top.z0,t),
       sx*lerpN(bot.w1,top.w1,t),lerpN(bot.y,top.y1,t),lerpN(bot.z1,top.z1,t),0.007);
   // chassis leg + caster fork + wheel
   b.bar('steel',sx*0.24,0.56,0.20,sx*0.26,0.14,0.14,0.015);
   b.bar('steel',sx*0.21,0.56,0.74,sx*0.25,0.14,0.82,0.015);
   b.cyl('dark',0.085,0.045,sx*0.26,0.085,0.14,Math.PI/2);
   b.cyl('dark',0.085,0.045,sx*0.25,0.085,0.82,Math.PI/2);
   b.cyl('steel',0.03,0.055,sx*0.26,0.085,0.14,Math.PI/2);
   b.cyl('steel',0.03,0.055,sx*0.25,0.085,0.82,Math.PI/2);
   // handle uprights from basket back corners to grip ends
   b.bar('steel',sx*0.30,0.97,0.06,sx*0.29,1.02,0.0,0.014);
   b.box('blue',0.07,0.09,0.07,sx*0.26,0.88,0.87); // front corner bumpers
 }
 // front + back wire faces
 for(let i=0;i<=7;i++){const t=i/7,x0=lerpN(-bot.w1,bot.w1,t),x1=lerpN(-top.w1,top.w1,t);
   b.bar('steel',x0,bot.y,bot.z1,x1,top.y1,top.z1,0.007);}
 for(let i=0;i<=7;i++){const t=i/7,x0=lerpN(-bot.w0,bot.w0,t),x1=lerpN(-top.w0,top.w0,t);
   b.bar('steel',x0,bot.y,bot.z0,x1,top.y0,top.z0,0.007);}
 b.bar('steel',-top.w1,top.y1,top.z1,top.w1,top.y1,top.z1,0.016);
 b.bar('steel',-top.w0,top.y0,top.z0,top.w0,top.y0,top.z0,0.016);
 b.bar('steel',-bot.w1,bot.y,bot.z1,bot.w1,bot.y,bot.z1,0.012);
 b.bar('steel',-bot.w0,bot.y,bot.z0,bot.w0,bot.y,bot.z0,0.012);
 for(let i=0;i<=6;i++){const z=lerpN(bot.z0,bot.z1,i/6),w=lerpN(bot.w0,bot.w1,i/6);
   b.bar('steel',-w,bot.y,z,w,bot.y,z,0.007);} // bottom grid
 b.bar('steel',-0.26,0.30,0.17,0.26,0.30,0.17,0.012); // lower rack rails
 b.bar('steel',-0.25,0.30,0.81,0.25,0.30,0.81,0.012);
 b.bar('steel',-0.26,0.30,0.17,-0.25,0.30,0.81,0.012);
 b.bar('steel',0.26,0.30,0.17,0.25,0.30,0.81,0.012);
 // THE GRIP: blue handle bar exactly at local origin height, hands land here
 b.cyl('blue',0.024,0.58,0,1.02,0,Math.PI/2);
 b.box('blue',0.34,0.30,0.03,0,0.82,0.10); // child-seat flap inside back face
 const g=b.build(PROP_MATS);g.userData.kind='cart';addCargoSlots(g,'cart');
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(0.78,1.15),
   new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));
 sh.rotation.x=-Math.PI/2;sh.position.set(0.05,0.015,0.48);sh.renderOrder=1;g.add(sh);
 _propCache.cart=g;return g.clone(true);
}
function buildBasket(){
 if(_propCache.basket)return _propCache.basket.clone(true);
 const b=_bag();
 // origin = grip centre in the right hand; body hangs below it
 const topY=-0.14,botY=-0.42,tw=0.23,bw=0.17,td=0.16,bd=0.12;
 for(const sx of[-1,1]){
   b.bar('green',sx*tw,topY,-td,sx*tw,topY,td,0.014);
   b.bar('green',sx*bw,botY,-bd,sx*bw,botY,bd,0.012);
   for(let i=0;i<=5;i++){const t=i/5;
     b.bar('green',sx*bw,botY,lerpN2(-bd,bd,t),sx*tw,topY,lerpN2(-td,td,t),0.008);}
   // handle arms rising from the long sides to the grip
   b.bar('dark',sx*tw,topY,0,sx*0.10,-0.02,0,0.011);
 }
 function lerpN2(a,c,t){return a+(c-a)*t;}
 for(const sz of[-1,1]){
   b.bar('green',-tw,topY,sz*td,tw,topY,sz*td,0.014);
   b.bar('green',-bw,botY,sz*bd,bw,botY,sz*bd,0.012);
   for(let i=0;i<=6;i++){const t=i/6;
     b.bar('green',lerpN2(-bw,bw,t),botY,sz*bd,lerpN2(-tw,tw,t),topY,sz*td,0.008);}
 }
 for(let i=0;i<=4;i++)b.bar('green',-bw,botY,lerpN2(-bd,bd,i/4),bw,botY,lerpN2(-bd,bd,i/4),0.008);
 b.cyl('dark',0.02,0.24,0,0,0,Math.PI/2); // grip in hand
 const g=b.build(PROP_MATS);g.userData.kind='basket';addCargoSlots(g,'basket');_propCache.basket=g;return g.clone(true);
}
function buildCrate(){
 if(_propCache.crate)return _propCache.crate.clone(true);
 const b=_bag();
 // origin = centre of crate bottom; carried against the belly, hands on sides
 const W=0.58,D=0.40,H=0.30;
 for(const sx of[-1,1])for(const sz of[-1,1])
   b.box('woodDark',0.045,H,0.045,sx*(W/2-0.022),H/2,sz*(D/2-0.022)); // corner posts
 for(const y of[0.05,0.15,0.25]){ // horizontal slats with gaps (real depth)
   b.box('wood',W,0.07,0.025,0,y,D/2-0.012);b.box('wood',W,0.07,0.025,0,y,-D/2+0.012);
   b.box('wood',0.025,0.07,D,W/2-0.012,y,0);b.box('wood',0.025,0.07,D,-W/2+0.012,y,0);}
 b.box('woodDark',W-0.04,0.03,D-0.04,0,0.025,0); // base
 b.box('woodDark',0.03,0.05,0.16,W/2+0.008,H-0.06,0); // hand-hold lips
 b.box('woodDark',0.03,0.05,0.16,-W/2-0.008,H-0.06,0);
 const g=b.build(PROP_MATS);g.userData.kind='crate';addCargoSlots(g,'crate');_propCache.crate=g;return g.clone(true);
}
// Owned props inherit the character transform and lifetime. Photo sprites
// have no hands to attach to; never show a detached foreground prop for them.
function ownProp(a,prop){
 a.prop=prop;a.prop.visible=false;
 a.prop.name='owned-'+prop.userData.kind;a.body.group.add(prop);
}
function placeProp(a){
 if(!a.prop)return;
 const b=a.body,bones=b.bones;
 a.prop.visible=!!(b.glb&&bones?.RightHand&&bones.RightArm&&
   (a.basket||(bones.LeftHand&&bones.LeftArm))&&(a.cart||a.basket||a.crate));
 if(!a.prop.visible)return;
 const wave=a.moving?Math.sin(a.stride):0;
 if(a.cart){
   // Keep the rear handle in reach in both the planted and moving poses.
   a.prop.position.set(0,0,0.27);
   // A taller carrier uses the high-handle cart variant. Origin remains at
   // floor level so the wheels stay grounded at every height.
   const shoulder=b.group.worldToLocal(bones.RightArm.getWorldPosition(_v1)).y;
   a.prop.scale.y=clamp((shoulder-0.31)/1.02,1,1.21);
 }
 else if(a.basket)a.prop.position.set(-0.33,0.81,0.12);
 else a.prop.position.set(0,0.82,0.29);
 a.prop.rotation.set(0,0,0);
 poseArmsForProp(a);
 if(a.basket){
   // Anchor at the actual posed wrist, not an estimated world coordinate.
   const grip=b.group.worldToLocal(bones.RightHand.getWorldPosition(_v1));
   a.prop.position.copy(grip);
   a.prop.rotation.set(wave*0.04,0,wave*0.045);
 }
 syncCargo(a);
}
/* Aim a GLB shoulder bone so the hand lands on its grip target.
 * Runs AFTER mixer.update each frame, blending the walk swing into a
 * carrying pose: both hands on cart handle / crate sides, right hand
 * on basket grip. Target is agent-local (right, up, forward). */
const _v1=new THREE.Vector3();
const _cur=new THREE.Vector3(),_des=new THREE.Vector3(),_bp=new THREE.Vector3(),_goal=new THREE.Vector3();
const _shoulder=new THREE.Vector3(),_elbow=new THREE.Vector3(),_wrist=new THREE.Vector3();
const _ray=new THREE.Vector3(),_pole=new THREE.Vector3();
const _rot=new THREE.Quaternion(),_parentRot=new THREE.Quaternion(),_invRot=new THREE.Quaternion();
function aimBoneToward(bone,joint,target){
 const bp=bone.getWorldPosition(_bp);
 const cur=joint.getWorldPosition(_cur).sub(bp),des=_des.copy(target).sub(bp);
 if(cur.lengthSq()<1e-8||des.lengthSq()<1e-8)return;
 const q=_rot.setFromUnitVectors(cur.normalize(),des.normalize());
 const pq=bone.parent.getWorldQuaternion(_parentRot);
 bone.quaternion.premultiply(_invRot.copy(pq).invert().multiply(q).multiply(pq));
}
function aimHand(a,side,lx,ly,lz){
 const target=a.prop.localToWorld(_goal.set(lx,ly,lz));
 aimHandAt(a,side,target);
}
function aimHandAt(a,side,target){
 const bones=a.body.bones,sh=bones[side+'Arm'],fore=bones[side+'ForeArm'],hand=bones[side+'Hand'];
 if(!sh||!hand)return;
 if(!fore){aimBoneToward(sh,hand,target);return;}
 const start=sh.getWorldPosition(_shoulder),elbow=fore.getWorldPosition(_elbow),wrist=hand.getWorldPosition(_wrist);
 const upper=start.distanceTo(elbow),lower=elbow.distanceTo(wrist);
 const ray=_ray.copy(target).sub(start);
 if(!upper||!lower||ray.lengthSq()<1e-8)return;
 const d=clamp(ray.length(),Math.abs(upper-lower)+1e-4,upper+lower-1e-4);
 ray.normalize();
 // Elbows bend down and outward, without crossing the torso. Solve a
 // two-link triangle at the actual model's arm lengths after animation.
 const pole=_pole.set(side==='Left'?0.45:-0.45,-1,-0.27)
   .transformDirection(a.body.group.matrixWorld);
 pole.addScaledVector(ray,-pole.dot(ray)).normalize();
 if(pole.lengthSq()<1e-8)pole.set(ray.z,0,-ray.x).normalize();
 const reach=(upper*upper-lower*lower+d*d)/(2*d);
 elbow.copy(start).addScaledVector(ray,reach).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-reach*reach)));
 aimBoneToward(sh,fore,elbow);
 aimBoneToward(fore,hand,target);
}
function poseArmsForProp(a){
 if(a.cart){aimHand(a,'Left',0.23,1.02,0);aimHand(a,'Right',-0.23,1.02,0);}
 else if(a.basket){aimHand(a,'Right',0,0,0);}
 else{aimHand(a,'Left',0.30,0.24,0);aimHand(a,'Right',-0.30,0.24,0);}
}
// A short handheld scan gesture, constrained to the clerk's own reach.
function poseCashierScan(c,customer){
 const b=c.body,upper=b.bones.RightArm,fore=b.bones.RightForeArm;
 if(!upper||!fore||!b.bones.RightHand)return;
 if(!b.scanArmRest)b.scanArmRest=[upper.quaternion.clone(),fore.quaternion.clone()];
 else {b.scanArmRest[0].copy(upper.quaternion);b.scanArmRest[1].copy(fore.quaternion);}
 b.scanArmOverride=true;
 const phase=clamp(customer.scanT/scanIntervalSec(c.params),0,1);
 const stroke=(1-Math.cos(phase*Math.PI*2))/2;
 b.group.localToWorld(_goal.set(lerp(-0.43,-0.23,stroke),lerp(1.05,1.16,stroke),lerp(0.31,0.51,stroke)));
 aimHandAt(c,'Right',_goal);
}
function restoreCashierArm(b){
 if(!b.scanArmOverride)return;
 b.bones.RightArm.quaternion.copy(b.scanArmRest[0]);
 b.bones.RightForeArm.quaternion.copy(b.scanArmRest[1]);
 b.scanArmOverride=false;
}
const saleCurrency=value=>window.FFL10n?.currency(value,'EUR',2)??('€'+Number(value).toFixed(2));
function releaseRestock(a){
 a.phase=null;a.crate=false;a.refillVisualCount=0;
 if(a.prop)a.prop.visible=false;
}


/* ---------- agents & simulation ---------- */
let nextId=1;
function spawnAgent(kind,role,idx,x,z){
  const staff=kind==='staff';
  const body=buildPhotoPerson(staff);
  body.group.position.set(x,0,z);scene.add(body.group);
  const params=staff?staffParams(rng,role||'staff'):customerParams(rng);
  const a={id:nextId++,staff,role:role||'customer',tillIdx:idx,restIdx:idx,params,
    x,z,vx:0,vz:0,heading:rng()*6.28,path:[],state:'enter',wait:rng()*0.8,
    speed:staff?1.15+rng()*0.3:params.speed,stride:rng()*6.28,body,visits:0,pickedItems:0,
    cart:false,basket:false,prop:null,cargoItems:[],till:-1,slot:-1,faceTarget:null,phase:rng()*6.28,
    radius:AGENT_RADIUS.staff,fixed:false,visualHalfWidth:body.visualHalfWidth,spent:0,checkoutPrices:[],queueWaited:0,talkWith:null,bubble:null,bubbleUntil:0,
    mode:staff?(role==='cashier'?'till':'work'):'shop',idleAt:0,fatigue:params.fatigue||0};
  if(!staff){a.cart=params.basketTarget>=8?rng()<0.75:rng()<0.35;if(!a.cart)rng();a.basket=!a.cart;
    a.radius=a.cart?AGENT_RADIUS.cart:(a.basket?AGENT_RADIUS.basket:AGENT_RADIUS.customer);
    if(a.cart)ownProp(a,buildCart());
    else if(a.basket)ownProp(a,buildBasket());}
  if(role==='restocker'){a.radius=AGENT_RADIUS.crate;ownProp(a,buildCrate());}
  agents.push(a);sim.agents=agents;attachGLB(a);return a;
}
function goTo(a,x,z,face){a.path=findPath(a.x,a.z,x,z);a.tx=x;a.tz=z;a.faceTarget=face??null;a.stuck=0;}
function queueSlot(till,slot){return brainQueueSlot(till,slot);} // tail up aisle centre, never into gondola
function expectedWaits(){
  const waits=[0,0,0,0];
  agents.forEach(o=>{if(o.state==='queue'&&o.till>=0){
    const cashier=agents.find(c=>c.staff&&c.role==='cashier'&&c.tillIdx===o.till);
    const per=cashier?scanIntervalSec(cashier.params):0.46;
    waits[o.till]+=Math.max(1,(o.items||6)-(o.scanned||0))*per+4;}});
  // cashier away restocking adds return time
  for(let t=0;t<4;t++){const c=agents.find(c=>c.staff&&c.role==='cashier'&&c.tillIdx===t);
    if(c&&c.mode!=='till')waits[t]+=9;}
  return waits;
}
function sendUnserved(a){
  econ().abandoned++;decideCount('queue-full');satisfy(a,-0.22);
  sim.lostSales+=a.pickedItems;
  a.till=-1;a.slot=-1;a.state='exit';window.FFBasket.clear(a);
  a.checkoutPrices=[];a.wait=0;goTo(a,17+rng()*2-1,14.6);
}
function joinQueue(a,transfer=false){
  const waits=expectedWaits(),counts=[0,0,0,0];
  agents.forEach(o=>{if(o!==a&&o.state==='queue'&&o.till>=0)counts[o.till]++;});
  let till=-1;
  for(let t=0;t<hooks.openTills();t++){
    if(counts[t]<QUEUE_CAPACITY&&(till<0||waits[t]<waits[till]))till=t;
  }
  if(till<0){sendUnserved(a);return;}
  a.till=till;a.slot=counts[till];a.state='queue';a.checkoutPhase='waiting';a.scanned=0;a.scanT=0;a.paymentT=0;a.scanTotal=0;
  if(!transfer)a.queueWaited=0;
  a.expectedWait=waits[till];a.wait=0;
  a.items=a.pickedItems;
  // Charge the recorded picks, even when a small basket costs under €1.50.
  a.basketEur=a.spent;
  decideCount(transfer?'queue-transfer':'queue-choice');
  const p=queueSlot(till,a.slot);goTo(a,p.x,p.z,0);
}
function shopTarget(a,forceDept){
  const p=hooks.params();
  let dept=forceDept||pickDept(rng,deptWeights(a.params,p.price,p.promo,sim.stock));
  a.currentDept=dept;a.state='shop';a.compared=false;a.browsed=false;a.justTalked=false;
  // reserve a shelf spot with clearance from other shoppers + their
  // destinations, instead of a blind random point people shove over
  let s=null;
  for(let attempt=0;attempt<3;attempt++){
    const cands=[];
    for(let i=0;i<9;i++)cands.push(dept==='promo'
      ?{x:9.3+rng()*3.4,z:5.35,face:Math.PI/2}:deptById(dept).spot());
    s=chooseBrowseSpot(cands,agents,a);
    if(forceDept||(s.clearance??9)>=1.15||attempt===2)break;
    dept=pickDept(rng,deptWeights(a.params,p.price,p.promo,sim.stock));
    a.currentDept=dept;congestion.deptReroutes=(congestion.deptReroutes||0)+1;
  }
  goTo(a,s.x,s.z,s.face);
}
function pick(a){
  if(a.staff)return true;
  const p=hooks.params(),dept=a.currentDept||'produce',e=econ();
  // compare step: price vs willingness (segment sensitivity, loyalty)
  e.compares++;decideCount('compare');
  const dec=buyDecision(rng,a.params,dept,p.price,p.promo);
  if(!dec.buy){e.rejects++;decideCount('price-reject');satisfy(a,-0.03);
    if(sim.t-(sim._eventAt.reject||-99999)>30000){sim._eventAt.reject=sim.t;
      hooks.event('Price rejected','A '+a.params.segment+' customer put the '+(dept==='promo'?'promo':deptById(dept).name)+' item back at '+(p.price>0?'+':'')+p.price+'% prices.','#d97706','€');}
    return false;}
  if(sim.stock[dept]>2){
    sim.stock[dept]=Math.max(0,sim.stock[dept]-(dept==='promo'?3.2:1.6));
    window.FFBasket.record(a,dept,dec.shelfPrice);a.pickVisual={index:a.cargoItems.length-1,at:sim.t};sim.picked++;
    if(dept==='promo')e.promoItems++;
    satisfy(a,dept==='promo'?0.03:0.012);decideCount('pick');
    if(sim.stock[dept]<22&&sim.t-(sim._eventAt[dept]||-99999)>20000){sim._eventAt[dept]=sim.t;
      hooks.event((dept==='promo'?'Promo':deptById(dept).name)+' stock low',
        'Shelf at '+Math.round(sim.stock[dept])+'% — restockers '+(p.restockers?'are on it.':'are OFF: sales will be lost.'),'#b4232a','!');}
    return true;}
  // stockout: substitute or lost sale
  e.stockouts++;decideCount('stockout');satisfy(a,-0.09);
  const sub=SUBSTITUTE[dept];
  if(sub&&sim.stock[sub]>15&&rng()<0.55){e.substitutions++;decideCount('substitute');
    if(sim.t-(sim._eventAt.sub||-99999)>25000){sim._eventAt.sub=sim.t;
      hooks.event('Substitution','Empty '+(dept==='promo'?'promo island':deptById(dept).name)+' — customer switches to '+deptById(sub).name+'.','#d97706','⇄');}
    shopTarget(a,sub);a.wait=0.5+rng();return 'sub';}
  sim.lostSales++;decideCount('lost-sale');
  if(sim.t-(sim._eventAt.lost||-99999)>15000){sim._eventAt.lost=sim.t;
    hooks.event('Lost sale','Empty '+(dept==='promo'?'promo island':deptById(dept).name)+' shelf — customer leaves without that item.','#b4232a','✕');}
  return false;
}
function advanceQueues(){
  const open=hooks.openTills(), transfers=[];
  for(let t=0;t<4;t++){
    const line=agents.filter(o=>o.state==='queue'&&o.till===t).sort((a,b)=>a.slot-b.slot);
    if(t>=open){
      for(const o of line)if(!inFlightCheckout(o))transfers.push(o);
    }else{
      line.forEach((o,idx)=>{if(o.slot!==idx){o.slot=idx;const p=queueSlot(t,idx);goTo(o,p.x,p.z,0);}});
    }
  }
  // Existing open-lane customers keep their places. Do not send new customers
  // to a lane draining a final staffed basket.
  for(const a of transfers)joinQueue(a,true);
}
function say(a,text,secs=3){a.bubble=text;a.bubbleUntil=sim.t+secs*1000;}
function tryTalk(a){
  if(a.params.social<0.45||a.talkWith)return false;
  if(inGondolaAisle(a.x,a.z)||localDensity(a,agents,2.6)>3)return false; // no chat blockade in aisle
  const near=agents.find(o=>o!==a&&!o.staff&&!o.talkWith&&
    (o.state==='shop'||o.state==='enter')&&Math.hypot(o.x-a.x,o.z-a.z)<2.6);
  if(!near||rng()>a.params.social*0.5)return false;
  a.talkWith=near;near.talkWith=a;
  a.prevState=a.state;near.prevState=near.state;
  a.state='talk';near.state='talk';
  a.wait=near.wait=2.2+rng()*2.4;
  a.faceTarget=Math.atan2(near.x-a.x,near.z-a.z);
  near.faceTarget=Math.atan2(a.x-near.x,a.z-near.z);
  a.path=[];near.path=[];
  say(a,TALK_LINES[(rng()*TALK_LINES.length)|0],a.wait);
  if(rng()<0.7)say(near,TALK_LINES[(rng()*TALK_LINES.length)|0],near.wait);
  econ().talks++;decideCount('talk');satisfy(a,0.02);satisfy(near,0.02);
  return true;
}
// Checkout work and payment progress pause if the till is not staffed.
const PAYMENT_SECONDS=1;
function inFlightCheckout(a){
  return a.state==='queue'&&a.slot===0&&(a.checkoutPhase==='scanning'||a.checkoutPhase==='payment');
}
function cashierAtTill(c,till){
  return c.staff&&c.role==='cashier'&&c.tillIdx===till&&c.mode==='till'&&
    Math.hypot(c.x-(TILLS[till]+1.78),c.z-11.2)<0.6;
}
function decide(a,dt){
  const p=hooks.params(),arrived=!a.path||a.path.length===0,e=econ();
  if(a.sidestep){if(arrived){a.sidestep=false;const r=a.resumeTarget;
      if(r)goTo(a,r.x,r.z,r.face);}return;}
  /* ---------- staff brain ---------- */
  if(a.staff){
    a.fatigue=clamp(a.fatigue+(a.mode==='break'?-dt*0.03:dt*0.0016),0,1);
    a.params.fatigue=a.fatigue;
    if(a.role==='cashier'){
      const active=a.tillIdx<hooks.openTills()||agents.some(o=>o.till===a.tillIdx&&inFlightCheckout(o));
      const myQueue=agents.filter(o=>o.state==='queue'&&o.till===a.tillIdx).length;
      const anyQueue=agents.filter(o=>o.state==='queue').length;
      // hysteresis: leave till only after 6s empty; return instantly on queue
      if(active&&myQueue===0&&a.mode==='till'){a.idleAt+=dt;
        if(a.idleAt>6&&hooks.openTills()>1){a.mode='restock';a.phase=null;decideCount('cashier-restock');}}
      else a.idleAt=0;
      if(active&&myQueue>0&&a.mode!=='till'){a.mode='till';a.phase=null;decideCount('cashier-return');
        releaseRestock(a);a.path=[];a.wait=0;}
      if(!active&&a.mode==='till')a.mode='restock';
      if(a.mode!=='till')a.scanning=false;
      if(a.fatigue>0.92&&myQueue===0)a.mode='break';
      if(a.mode==='break'){
        if(a.phase==='fetch'||a.phase==='refill'){releaseRestock(a);a.path=[];a.wait=0;}
        if(Math.hypot(a.x+20.5,a.z-6.5)>0.4&&arrived)goTo(a,-20.5+a.tillIdx,-6.5);
        if(a.fatigue<0.35)a.mode=active?'till':'restock';
        a.scanning=false;return;}
      if(a.mode==='till'){
        const tx=TILLS[a.tillIdx]+1.78,tz=11.2;
        if(Math.hypot(tx-a.x,tz-a.z)>0.22&&arrived)goTo(a,tx,tz,-Math.PI/2);
        a.fixed=Math.hypot(tx-a.x,tz-a.z)<=0.3;
        a.scanning=cashierAtTill(a,a.tillIdx)&&agents.some(o=>o.state==='queue'&&o.till===a.tillIdx&&o.slot===0&&o.checkoutPhase==='scanning');
        if(a.scanning)a.fatigue=clamp(a.fatigue+dt*0.004,0,1);
        return;}
      a.fixed=false;
      // restock / face shelves while till is empty (not static!)
      restockBrain(a,dt,arrived);
      return;
    }
    if(a.role==='manager'){
      const queue=agents.filter(o=>o.state==='queue').length;
      if(queue>=5){ // coordinate: go to longest queue, calm customers
        if(arrived){goTo(a,-7.5+rng()*3,6.4);a.wait=2;
          agents.filter(o=>o.state==='queue').forEach(o=>satisfy(o,0.01));
          if(sim.t-(sim._eventAt.mgr||-99999)>30000){sim._eventAt.mgr=sim.t;
            hooks.event('Manager on the floor','Queue of '+queue+' — manager calming customers, patience +','#0b4ea2','★');}
          decideCount('manager-coordinate');}
        return;}
      if(a.wait>0){a.wait-=dt;return;}
      if(arrived){const spots=[[-9,5.8],[2,5.8],[12,4.5],[-16,5.5],[8,-11]];
        const sp=spots[(rng()*spots.length)|0];goTo(a,sp[0],sp[1]);a.wait=1+rng()*2;}
      return;
    }
    if(a.role==='restocker'){
      if(a.restIdx>=p.restockers){
        const wasWorking=a.mode!=='off';a.mode='off';releaseRestock(a);
        const parkX=-20.5+a.restIdx*1.2;
        if(wasWorking){a.path=[];a.wait=0;}
        if(Math.hypot(a.x-parkX,a.z+10.5)>0.5&&(wasWorking||arrived))goTo(a,parkX,-10.5);
        return;}
      a.mode='work';
      if(a.fatigue>0.92&&a.phase!=='refill'){a.mode='break';releaseRestock(a);
        if(Math.hypot(a.x+20.5,a.z-6.5)>0.4&&arrived)goTo(a,-20.5+a.restIdx,-6.5);
        if(a.fatigue<0.35)a.mode='work';
        return;}
      restockBrain(a,dt,arrived);
      return;
    }
    return;
  }
  /* ---------- customer brain ---------- */
  if(a.state==='talk'){
    a.wait-=dt;
    if(a.wait<=0){const other=a.talkWith;a.talkWith=null;
      if(other&&other.talkWith===a){other.talkWith=null;other.state=other.prevState||'shop';other.wait=0.3;}
      a.state=a.prevState||'shop';a.wait=0.25;a.justTalked=true;}
    return;
  }
  if(a.state==='queue'){
    a.queueWaited+=dt;
    const patience=a.params.patience*(p.patience||1);
    if(a.slot>0&&a.queueWaited>8){
      const chance=abandonChance(a.queueWaited,patience,a.params.satisfaction);
      if(rng()<chance*dt*0.25){ // abandon: lost basket, reputation hit
        e.abandoned++;decideCount('abandon');satisfy(a,-0.22);
        sim.lostSales+=Math.max(1,a.pickedItems);
        if(sim.t-(sim._eventAt.abandon||-99999)>20000){sim._eventAt.abandon=sim.t;
          hooks.event('Queue abandoned','A '+a.params.segment+' customer left after '+Math.round(a.queueWaited)+'s wait with €'+a.spent.toFixed(0)+' basket.','#b4232a','↩');}
        a.till=-1;a.slot=-1;a.state='exit';window.FFBasket.clear(a);a.checkoutPrices=[];
        goTo(a,17+rng()*2-1,14.6);return;}}
  }
  if(a.wait>0){a.wait-=dt;return;}
  if(!arrived)return;
  if(a.state==='enter'||a.state==='shop'){
    if(a.state==='shop'&&!a.browsed&&!a.justTalked){
      a.browsed=true;a.wait=0.7+rng()*1.6*(1.2-a.params.timePressure*0.5);
      a.faceTarget=a.faceTarget;return;}
    if(a.pickPending){
      a.pickPending=false;
      if(tryTalk(a))return;
    }else if(a.state==='shop'&&!a.justTalked){
      const res=pick(a);
      if(res==='sub')return; // heading to substitute department
      // Even the final accepted purchase gets a complete placement pose
      // before selecting the next shelf or joining the checkout.
      if(res===true){a.pickPending=true;a.wait=.78;return;}
      if(tryTalk(a))return;
    }
    a.visits++;
    const wantsMore=a.pickedItems<a.params.basketTarget&&a.spent<a.params.budget&&a.visits<7;
    const timeUp=a.visits>3&&rng()<a.params.timePressure*0.35;
    if(wantsMore&&!timeUp){shopTarget(a);a.wait=0.5+rng()*1.4*(1.2-a.params.timePressure*0.5);}
    else if(a.pickedItems>0)joinQueue(a);
    else{decideCount('leave-empty');satisfy(a,-0.05);a.state='exit';goTo(a,17+rng()*2-1,14.6);}
    return;
  }
  if(a.state==='queue'){
    if(a.slot>0){a.wait=0.6+rng();return;}
    if(a.checkoutPhase==='complete')return;
    if(a.till<0||(a.till>=hooks.openTills()&&!inFlightCheckout(a)))return;
    const cashier=agents.find(c=>cashierAtTill(c,a.till));
    if(!cashier)return;
    if(a.scanned<a.items){
      a.checkoutPhase='scanning';
      a.scanT+=dt;
      const interval=scanIntervalSec(cashier.params);
      while(a.scanned<a.items&&a.scanT>=interval){
        a.scanT-=interval;a.scanned++;
        const price=a.checkoutPrices?.[a.scanned-1]??(a.basketEur/Math.max(1,a.items));
        a.scanTotal=(a.scanTotal||0)+price;
        scanFx[a.till]={at:performance.now(),price,total:a.scanTotal,scanned:a.scanned,items:a.items};
      }
      if(a.scanned>=a.items){a.checkoutPhase='payment';a.scanT=0;}
      return;
    }
    a.checkoutPhase='payment';
    a.paymentT+=dt;
    if(a.paymentT<PAYMENT_SECONDS)return;
    // Complete once, only after all item scans and the staffed payment delay.
    a.checkoutPhase='complete';
    if(sim.sandbox){sim.salesEur+=a.basketEur||0;sim.served++;
      const promoShare=e.promoItems/Math.max(1,sim.picked);
      e.marginEur+=(a.basketEur||0)*marginRate(p.price,promoShare);
      e.basketSum+=a.basketEur||0;e.basketN++;}
    satisfy(a,a.queueWaited<a.params.patience*0.4?0.06:-0.04);
    decideCount('checkout');
    delete scanFx[a.till];
    window.FFBasket.clear(a);a.checkoutPrices=[];a.till=-1;a.slot=-1;a.state='pack';a.wait=0.9;
    return;
  }
  if(a.state==='pack'){a.state='exit';goTo(a,17+rng()*2-1,14.6);return;}
  if(a.state==='exit'){
    const customers=agents.filter(o=>!o.staff).length;
    const target=sim.sandbox?Math.round(hooks.targetCustomers()*(0.72+e.reputation*0.42)):16;
    if(sim.sandbox&&customers>target){a.dead=true;return;}
    // spawn throttle: only recycle through a clear entrance slot
    const slot=[15.2,16.4,17.6,18.7].find(x=>spawnClear(x,14.7,agents.filter(o=>o!==a)));
    if(slot==null){congestion.spawnHeld++;a.wait=0.9;return;}
    // recycle as a fresh customer with fresh parameters (new person)
    a.params=customerParams(rng);a.speed=a.params.speed;
    a.x=slot;a.z=14.7;a.vx=a.vz=0;a.state='enter';a.visits=0;
    window.FFBasket.clear(a);a.checkoutPrices=[];resolvePolygons(a);
    if(sim.sandbox)sim.entered++;
    shopTarget(a);a.state='enter';a.wait=rng()*0.7;
  }
}
function restockBrain(a,dt,arrived){
  const p=hooks.params();
  if(a.wait>0){a.wait-=dt;return;}
  if(!arrived)return;
  if(a.phase==='refill'){
    const rate=7*a.params.skill*(1-a.fatigue*0.4);
    if(sim.stock[a.restockDept]<97){
      sim.stock[a.restockDept]=Math.min(100,sim.stock[a.restockDept]+rate*0.5);
      a.refillVisualCount=Math.max(1,Math.ceil(6*(97-sim.stock[a.restockDept])/a.refillVisualNeed));
      a.wait=0.55;return;}
    if(sim.t-(sim._eventAt['refill'+a.restockDept]||-99999)>25000){
      sim._eventAt['refill'+a.restockDept]=sim.t;
      hooks.event('Restocked '+(a.restockDept==='promo'?'promo island':deptById(a.restockDept).name),
        'Shelf back to '+Math.round(sim.stock[a.restockDept])+'% by '+(a.role==='cashier'?'cashier helping out':'restocker')+'.','#0b7a55','▣');}
    decideCount('restock');
    releaseRestock(a);a.wait=0.5;return;}
  if(a.phase==='fetch'){a.phase='refill';
    const d=a.restockDept;
    if(d==='promo')goTo(a,9.6+(a.restIdx||a.tillIdx)*1.2,5.35,0);
    else{const cs=[];for(let i=0;i<7;i++)cs.push(deptById(d).spot());
      const s=chooseBrowseSpot(cs,agents,a);goTo(a,s.x,s.z,s.face);}
    if(!a.prop)ownProp(a,buildCrate());
    a.crate=true;a.refillVisualCount=6;a.refillVisualNeed=Math.max(1,97-sim.stock[d]);
    return;}
  a.restockDept=restockPriority(sim.stock,p.promo);
  if(sim.stock[a.restockDept]>88){ // shelves full: face shelves / patrol aisle
    const spots=[[-9,5.6],[-3,5.6],[3,5.6],[9,3.5],[-16,6],[13,-10.5]];
    const sp=spots[(rng()*spots.length)|0];goTo(a,sp[0],sp[1]);a.wait=1.4;return;}
  a.phase='fetch';goTo(a,-19.6+(a.restIdx||a.tillIdx)*0.9,-11.4);a.wait=0.3;
}
function stepAgents(dt){
  advanceQueues();
  // footfall spawning
  if(sim.t-(sim._spawnAt||0)>900){sim._spawnAt=sim.t;
    const customers=agents.filter(a=>!a.staff).length;
    const target=sim.sandbox?Math.round(hooks.targetCustomers()*(0.72+econ().reputation*0.42)):16;
    if(customers<target){const slot=[15.2,16.4,17.6,18.7].find(x=>spawnClear(x,14.7,agents));
      if(slot==null)congestion.spawnHeld++;
      else{const a=spawnAgent('customer',null,0,slot,14.7);resolvePolygons(a);
        shopTarget(a);a.state='enter';if(sim.sandbox)sim.entered++;}}
    const queue=agents.filter(a=>a.state==='queue').length;
    if(sim.sandbox&&queue>6&&sim.t-(sim._eventAt.queue||-99999)>20000){sim._eventAt.queue=sim.t;
      hooks.event('Queue building',queue+' waiting at '+hooks.openTills()+' till(s) — add a cashier to drain it.','#d97706','≡');}}
  if(sim.sandbox&&sim.t-(sim._histAt||0)>2000){sim._histAt=sim.t;
    sim.history.push({sales:sim.salesEur,
      customers:agents.filter(a=>!a.staff).length,
      queue:agents.filter(a=>a.state==='queue').length});
    if(sim.history.length>40)sim.history.shift();}
  agents.forEach(a=>decide(a,dt));
  for(const a of agents){a.px=a.x;a.pz=a.z;}
  if(sim.t-crowdAt>500){crowdAt=sim.t;refreshCrowd();}
  // steering: desired velocity, then SWEPT polygon collision (no tunneling
  // at 4x), then hard agent separation alternating with polygon resolution
  for(const a of agents){
    let dx=0,dz=0,moving=false;
    if(a.yieldWait>0)a.yieldWait-=dt;
    if(a.path&&a.path.length&&a.wait<=0&&!(a.yieldWait>0)&&a.state!=='talk'){
      const wp=a.path[0],d=Math.hypot(wp.x-a.x,wp.z-a.z);
      const last=a.path.length===1;
      if(d<(last?0.5:0.42)||(d<0.75&&(a.stuck||0)>1.1))a.path.shift();
      else{dx=(wp.x-a.x)/d;dz=(wp.z-a.z)/d;moving=true;a.wpDist=d;}
    }
    // predictive avoidance (velocity-obstacle + right-hand lane + follow
    // slowing); hard separation below enforces the visual footprint
    let speedFactor=1;
    if(moving){const lane=laneSteer(a,dx,dz,a.wpDist??99,agents);dx+=lane.sx;dz+=lane.sz;
      const av=avoidance(a,agents,dx,dz);dx+=av.sx;dz+=av.sz;speedFactor=av.speedFactor;
      if(av.yielding)a.yielding=true;else a.yielding=false;}
    const dl=Math.hypot(dx,dz);if(dl>0.01){dx/=dl;dz/=dl;}
    const desired=moving?a.speed*(a.state==='queue'?0.55:1)*speedFactor:0;
    a.vx=lerp(a.vx,dx*desired,1-Math.exp(-dt*5));
    a.vz=lerp(a.vz,dz*desired,1-Math.exp(-dt*5));
    a.fixed=(a.state==='queue'&&a.slot===0&&!a.path.length)||
      a.state==='talk'||
      (a.state==='shop'&&!a.path.length&&a.wait>0)||
      (a.staff&&a.role==='cashier'&&a.mode==='till'&&!a.path.length);
    const worst=sweptMove(a,dt);
    if(worst>0.035){penetrationEvents++;if(worst>maxPenDepth)maxPenDepth=worst;}
    a.moving=Math.hypot(a.vx,a.vz)>0.14;
  }
  const sep=separateAgents(agents);
  overlapPairs=sep.pairs;
  worstOverlap=Math.max(worstOverlap,sep.pairs);
  sim.worstOverlaps=sep.pairs;sim.minAgentDist=sep.minDist;
  // invariant audit: nobody inside a fixture polygon, ever
  let penNow=0;
  for(const a of agents){const mp=maxPenetration(a.x,a.z,a.radius);
    if(mp.depth>0.02){penNow++;resolvePolygons(a);}}
  violations=penNow;
  /* Neon displacement-driven gait: stride/row follow ACTUAL movement after
     swept collision + separation pushes, not desired velocity. Cap excludes
     trapped-agent relocates. This removes sideways slide/moonwalk in crowds. */
  for(const a of agents){const dx=a.x-(a.px??a.x),dz=a.z-(a.pz??a.z),dist=Math.hypot(dx,dz);
    a.dispSpeed=dt>0?dist/dt:0;
    // A relocation is not a step; cadence follows only actual short movement.
    a.gaitSpeed=dist<0.5?a.dispSpeed:0;
    if(dist>0.001&&dist<0.5){a.stride+=dist*3.4;
      if(a.dispSpeed>0.14){const vh=Math.atan2(dx,dz);
        if(a.viewHeading==null)a.viewHeading=vh;
        let d=vh-a.viewHeading;while(d>Math.PI)d-=6.283;while(d<-Math.PI)d+=6.283;
        a.viewHeading+=d*(1-Math.exp(-dt*10));}}
    a.moving=a.dispSpeed>0.14||Math.hypot(a.vx,a.vz)>0.35;}
  /* Deadlock detection/resolution: wanting to move but barely
   * displaced for >2.4s => sidestep aside (lower priority / staggered
   * yield), then replan around the crowd; repeat offenders replan
   * with a fresh crowd grid. Queue slot 0 / talkers are exempt. */
  congestion.stuckNow=0;
  for(const a of agents){
    const wants=a.path&&a.path.length&&a.wait<=0&&!(a.yieldWait>0)&&a.state!=='talk'&&
      !(a.state==='queue'&&a.slot===0)&&!a.sidestep;
    if(wants&&a.dispSpeed<0.09){a.stuck=(a.stuck||0)+dt;congestion.stuckNow++;}
    else a.stuck=Math.max(0,(a.stuck||0)-dt*2);
    if(wants&&a.stuck>2.4&&sim.t-(a.deadlockAt||-99999)>3500){
      a.deadlockAt=sim.t;a.stuck=0;a.deadlockN=(a.deadlockN||0)+1;
      congestion.deadlocks++;refreshCrowd();crowdAt=sim.t;
      const act=deadlockAction(a,agents,a.deadlockN);
      if(a.deadlockN%3===0||act.type==='yield'){
        congestion.yields++;congestion.replans++;
        a.yieldWait=act.wait;                  // staggered yield, then replan
        const tx=a.tx,tz=a.tz,face=a.faceTarget;
        if(tx!=null){a.path=findPath(a.x,a.z,tx,tz);a.tx=tx;a.tz=tz;a.faceTarget=face;}
      }else{
        congestion.sidesteps++;
        a.resumeTarget={x:a.tx,z:a.tz,face:a.faceTarget};
        a.sidestep=true;goTo(a,act.x,act.z,a.faceTarget);
        a.yieldWait=act.wait*0.4;
      }
      decideCount('deadlock-resolve');
    }
  }
  sim.congestion=congestion;
  sim.penetrationEvents=penetrationEvents;sim.maxPenDepth=maxPenDepth;
  sim.overlapPairs=sep.pairs;
  if(agents.some(a=>a.dead)){agents.filter(a=>a.dead).forEach(a=>{
      scene.remove(a.body.group);});
    agents=agents.filter(a=>!a.dead);sim.agents=agents;}
  // Register visuals come from the same head-of-queue state as the ledger.
  const checkoutHeads=[null,null,null,null];
  for(const a of agents)if(inFlightCheckout(a)&&a.till>=0)checkoutHeads[a.till]=a;
  // animate bodies
  const now=performance.now()/1000;
  for(const a of agents){
    if(a.moving){const target=a.viewHeading??Math.atan2(a.vx,a.vz);
      let diff=target-a.heading;while(diff>Math.PI)diff-=6.283;while(diff<-Math.PI)diff+=6.283;
      a.heading+=diff*(1-Math.exp(-dt*12));}
    else if(a.faceTarget!=null){let diff=a.faceTarget-a.heading;
      while(diff>Math.PI)diff-=6.283;while(diff<-Math.PI)diff+=6.283;
      a.heading+=diff*Math.min(1,dt*5);}
    const b=a.body,sw=a.moving?Math.sin(a.stride)*0.62:0;
    if(b.glb){b.group.position.set(a.x,0,a.z);b.group.rotation.y=a.heading;
      restoreCashierArm(b);
      if(b.action){
        const speed=a.gaitSpeed||0;
        const weight=clamp((speed-0.08)/0.28,0,1);
        b.walkWeight=lerp(b.walkWeight,weight,1-Math.exp(-dt*12));
        if(b.walkWeight<0.001)b.walkWeight=0;
        b.action.setEffectiveWeight(b.walkWeight);
        b.action.setEffectiveTimeScale(clamp(speed/(1.25*b.glbScale),0,1.8));
        b.mixer.update(dt);
      }
      // The character origin remains grounded. Whole-rig idle bob and sway
      // lifted or tilted both feet and fought the carrier's floor reference.
      placeProp(a);
      const customer=a.role==='cashier'?checkoutHeads[a.tillIdx]:null;
      if(customer?.checkoutPhase==='scanning'&&cashierAtTill(a,a.tillIdx)&&!a.moving&&!a.prop?.visible){
        poseCashierScan(a,customer);
      }
      continue;}
    if(b.plane){updatePhotoPerson(a,dt,now);
      placeProp(a);
      continue;}
    b.legL.rotation.x=sw;b.legR.rotation.x=-sw;
    const browsing=!a.moving&&a.state==='shop'&&a.wait>0;
    const scanning=a.staff&&a.role==='cashier'&&a.scanning;
    const packing=!a.moving&&a.state==='queue'&&a.slot===0&&(a.checkoutPhase==='scanning'||a.checkoutPhase==='payment');
    if(a.cart&&a.moving){b.armL.rotation.x=-0.85+Math.sin(a.stride)*0.05;b.armR.rotation.x=-0.85-Math.sin(a.stride)*0.05;}
    else if(browsing){b.armR.rotation.x=-1.25+Math.sin(now*2.2+a.phase)*0.22;b.armL.rotation.x=0.12;}
    else if(scanning||packing){b.armR.rotation.x=-0.9+Math.sin(now*7+a.phase)*0.38;
      b.armL.rotation.x=-0.65+Math.cos(now*7+a.phase)*0.3;}
    else if(a.prop&&a.prop.visible&&a.role==='restocker'){b.armL.rotation.x=-0.95;b.armR.rotation.x=-0.95;}
    else{b.armL.rotation.x=a.moving?-sw*0.75:Math.sin(now*1.4+a.phase)*0.05;
      b.armR.rotation.x=a.moving?sw*0.75:-Math.sin(now*1.4+a.phase)*0.05;}
    const bob=a.moving?Math.abs(Math.sin(a.stride))*0.055:Math.sin(now*1.6+a.phase)*0.012;
    b.group.position.set(a.x,bob,a.z);b.group.rotation.y=a.heading;
    b.torso.rotation.x=a.moving?0.07:(browsing?0.16:0.02);
    b.headG.rotation.y=a.moving?0:Math.sin(now*0.7+a.phase)*0.28;
    placeProp(a);
  }
  // stock visuals
  if(promoStack)promoStack.count=hooks.params().promo?Math.round(36*clamp(sim.stock.promo,0,100)/100):0;
  const burst=scene.getObjectByName('burst');
  if(burst){burst.visible=!!hooks.params().promo;
    const s=2.3+Math.sin(now*3)*0.12;burst.scale.set(s,s,1);}
  if(deptStockMesh.produce)deptStockMesh.produce.count=Math.round(420*clamp(sim.stock.produce,0,100)/100);
  if(deptStockMesh.frozen)deptStockMesh.frozen.count=Math.round(90*clamp(sim.stock.frozen,0,100)/100);
  if(deptStockMesh.bakery)deptStockMesh.bakery.count=Math.round(60*clamp(sim.stock.bakery,0,100)/100);
  if(deptStockMesh.drinks)deptStockMesh.drinks.count=Math.round(72*clamp(sim.stock.drinks,0,100)/100);
  try{if(shelf3d){if(shelf3d.setAllStock)shelf3d.setAllStock(sim.stock);
    if(shelf3d.update)shelf3d.update(dt,camera);}}catch(e){}
  try{if(checkoutSet&&checkoutSet.update)checkoutSet.update(dt,{scanFx,heads:checkoutHeads,openTills:hooks.openTills(),locale:window.FFL10n?.locale||'en'});}catch(e){}
}


/* ---------- cinematic post: bloom approx + grade + vignette + grain + CA ---------- */
let postRT=null,postScene=null,postCam=null,postMat=null,postOn=true;
function initPost(w,h){
  postRT=new THREE.WebGLRenderTarget(w,h,{samples:0});
  postScene=new THREE.Scene();
  postCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  postMat=new THREE.ShaderMaterial({
    uniforms:{tD:{value:postRT.texture},uTime:{value:0},uRes:{value:new THREE.Vector2(w,h)}},
    depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:[
    'uniform sampler2D tD;uniform float uTime;uniform vec2 uRes;varying vec2 vUv;',
    'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'void main(){',
    ' vec2 uv=vUv; vec2 c=uv-0.5; float r2=dot(c,c);',
    ' vec2 ca=c*0.0035;',
    ' vec3 col;',
    ' col.r=texture2D(tD,uv+ca).r;',
    ' col.g=texture2D(tD,uv).g;',
    ' col.b=texture2D(tD,uv-ca).b;',
    // bloom: bright taps blur
    ' vec3 bloom=vec3(0.); float tw=0.;',
    ' for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){',
    '   vec2 o=vec2(float(i),float(j))*3.0/uRes;',
    '   vec3 s=texture2D(tD,uv+o).rgb;',
    '   float l=max(s.r,max(s.g,s.b));',
    '   float wgt=exp(-float(i*i+j*j)*0.55);',
    '   bloom+=s*smoothstep(0.78,1.1,l)*wgt; tw+=wgt;}',
    ' col+=bloom/tw*0.30;',
    // warm cinematic grade: teal shadows, golden highlights, saturation+contrast
    ' float lum=dot(col,vec3(0.299,0.587,0.114));',
    ' col=mix(vec3(lum),col,1.20);',
    ' col=(col-0.5)*1.09+0.5;',
    ' col+=vec3(-0.012,0.008,0.03)*(1.0-smoothstep(0.0,0.55,lum));',
    ' col+=vec3(0.045,0.018,-0.03)*smoothstep(0.45,1.0,lum);',
    ' col*=vec3(1.015,1.0,0.98);',
    // vignette + grain
    ' col*=1.0-0.42*smoothstep(0.18,0.85,r2*1.9);',
    ' col+=(hash(uv*uRes+fract(uTime)*371.0)-0.5)*0.028;',
    ' gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);',
    '}'].join('\n')});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMat);
  quad.frustumCulled=false;postScene.add(quad);
}

/* ---------- collision debug overlay ---------- */
function buildDebug(){
  if(debugGroup){scene.remove(debugGroup);debugGroup=null;}
  if(!debugOn)return;
  debugGroup=new THREE.Group();
  OBSTACLES.forEach(o=>{
    const pts=o.poly.map(c=>new THREE.Vector3(c.x,0.06,c.z));
    pts.push(pts[0].clone());
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({color:o.kind==='wall'?0xff8800:0xff2244}));
    line.renderOrder=9;debugGroup.add(line);
    const fill=new THREE.Mesh(new THREE.PlaneGeometry(o.w,o.d),
      new THREE.MeshBasicMaterial({color:0xff2244,transparent:true,opacity:0.13,depthWrite:false}));
    fill.rotation.x=-Math.PI/2;fill.position.set(o.x,0.05,o.z);fill.renderOrder=8;
    debugGroup.add(fill);});
  scene.add(debugGroup);
}
function toggleDebug(){debugOn=!debugOn;buildDebug();return debugOn;}

/* ---------- camera, labels, main loop ---------- */
const PRESETS=[ // closer: the store fills the stage, parking stays a strip
 {name:'Overview',pos:[16,11,22],target:[0,0,1]},
 {name:'Entrance',pos:[19,6.5,20],target:[0,0.6,0]},
 {name:'Checkouts',pos:[-2,6.5,20],target:[-8,0.6,9.5]},
 {name:'Back / Bakery',pos:[-8,13.5,-28],target:[2,0,-1]},
 {name:'Top-down',pos:[0.1,46,6],target:[0,0,0]},
];
let presetIdx=0;
function preset(i){
  presetIdx=((i%PRESETS.length)+PRESETS.length)%PRESETS.length;
  const p=PRESETS[presetIdx];
  camTween={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(...p.pos),toT:new THREE.Vector3(...p.target),dur:1400};
  zoomTarget.dist=camTween.toP.distanceTo(camTween.toT);
  zoomTarget.focus=camTween.toT.clone();
  return p.name;
}
function makeLabels(stage){
  const wrap=document.createElement('div');wrap.className='ff3d-labels';stage.appendChild(wrap);
  labelEls=DEPTS.map(d=>{const el=document.createElement('div');el.className='ff3d-label';
    el.innerHTML='<b>'+d.name+'</b><span><i></i></span>';wrap.appendChild(el);
    return{el,d};});
  labelEls.push({el:(()=>{const el=document.createElement('div');el.className='ff3d-label promo';
    el.innerHTML='<b>AKCIÓ −30%</b><span><i></i></span>';wrap.appendChild(el);return el;})(),
    d:{id:'promo',x:11,z:7.2}});
  popPool=[];for(let i=0;i<4;i++){const el=document.createElement('div');
    el.className='ff3d-pop';wrap.appendChild(el);popPool.push(el);}
  bubblePool=[];for(let i=0;i<8;i++){const el=document.createElement('div');
    el.className='ff3d-bubble';el.style.display='none';wrap.appendChild(el);bubblePool.push(el);}
  compassEl=document.createElement('button');compassEl.type='button';
  compassEl.className='ff3d-compass';compassEl.title='Compass — click to reset north (full 360° orbit)';
  compassEl.setAttribute('aria-label','Compass, click to reset north');
  compassEl.innerHTML='<span class="ff3d-needle">▲</span><b>N</b><small>0°</small>';
  compassNeedle=compassEl.querySelector('.ff3d-needle');
  compassText=compassEl.querySelector('small');
  compassEl.addEventListener('click',()=>resetNorth());
  stage.appendChild(compassEl);
  return wrap;
}
const _v=new THREE.Vector3();
function azimuthDeg(){if(!camera||!controls)return 0;
  const o=camera.position.clone().sub(controls.target);
  return ((Math.atan2(o.x,o.z)*180/Math.PI)+360)%360;}
function setAzimuth(deg,dist,polar){
  const t=controls.target.clone();
  const off=camera.position.clone().sub(t);
  const d=dist||off.length();
  const phi=polar!=null?polar:Math.acos(clamp(off.y/Math.max(0.001,off.length()),-1,1));
  const th=deg*Math.PI/180;
  camera.position.set(t.x+d*Math.sin(phi)*Math.sin(th),
    t.y+d*Math.cos(phi),t.z+d*Math.sin(phi)*Math.cos(th));
  camTween=null;controls.update();return azimuthDeg();}
function resetNorth(){
  const off=camera.position.clone().sub(controls.target);
  const d=off.length(),phi=Math.acos(clamp(off.y/Math.max(0.001,d),-1,1));
  const t=controls.target.clone();
  camTween={t:0,fromP:camera.position.clone(),fromT:t.clone(),
    toP:new THREE.Vector3(t.x,t.y+d*Math.cos(phi),t.z+d*Math.sin(phi)),toT:t,dur:900};
  return 0;}

function camDistance(){return camera&&controls?camera.position.distanceTo(controls.target):0;}
function clampFocus(v){v.x=clamp(v.x,-24,24);v.z=clamp(v.z,-18,20);v.y=clamp(v.y,0,4);return v;}
function cursorGroundPoint(clientX,clientY,canvas){
  if(!camera||!controls||clientX==null)return null;
  const r=canvas.getBoundingClientRect();
  const nx=((clientX-r.left)/Math.max(1,r.width))*2-1;
  const ny=-(((clientY-r.top)/Math.max(1,r.height))*2-1);
  const dir=new THREE.Vector3(nx,ny,0.5).unproject(camera).sub(camera.position).normalize();
  if(Math.abs(dir.y)<1e-4)return null;
  const t=(0.8-camera.position.y)/dir.y; // focus plane at shelf/person height
  if(t<=0||t>160)return null;
  return clampFocus(camera.position.clone().addScaledVector(dir,t));
}
function setZoomTarget(dist,focusPoint){
  if(!camera||!controls)return camDistance();
  const cur=zoomTarget.dist!=null?zoomTarget.dist:camDistance();
  const next=clamp(dist,ZOOM_MIN,ZOOM_MAX);
  zoomTarget.dist=next;
  if(focusPoint){
    const base=(zoomTarget.focus||controls.target).clone();
    // Zooming in pulls the focus toward the cursor point in proportion to
    // how much closer we get (Google-Earth style); zooming out keeps focus.
    const k=next<cur?clamp(1-next/Math.max(0.001,cur),0,0.85):0;
    zoomTarget.focus=clampFocus(base.lerp(focusPoint,k));
  }else if(!zoomTarget.focus)zoomTarget.focus=controls.target.clone();
  camTween=null;
  return next;
}
function zoomBy(factor,clientX,clientY,canvas){
  const cur=zoomTarget.dist!=null?zoomTarget.dist:camDistance();
  const fp=(clientX!=null&&canvas)?cursorGroundPoint(clientX,clientY,canvas):null;
  return setZoomTarget(cur*factor,fp);
}
function applySmoothZoom(dt){
  if(!camera||!controls||camTween)return;
  if(zoomTarget.dist==null){zoomTarget.dist=camDistance();zoomTarget.focus=controls.target.clone();return;}
  const off=camera.position.clone().sub(controls.target);
  const cur=off.length();if(cur<1e-4)return;
  const k=1-Math.exp(-Math.max(0,dt)*6.2); // frame-rate independent damping
  const nextDist=cur+(zoomTarget.dist-cur)*k;
  if(zoomTarget.focus)controls.target.lerp(zoomTarget.focus,k);
  clampFocus(controls.target);
  camera.position.copy(controls.target).addScaledVector(off.normalize(),nextDist);
  // Distance-aware near/far + fog: no clipping pop at aisle distance,
  // no depth-precision shimmer at overview distance.
  const near=clamp(nextDist/90,0.04,0.6),far=150+nextDist*2.2;
  if(Math.abs(camera.near-near)>0.01||Math.abs(camera.far-far)>2){
    camera.near=near;camera.far=far;camera.updateProjectionMatrix();}
  if(scene&&scene.fog){scene.fog.near=55+nextDist*0.9;scene.fog.far=130+nextDist*2.4;}
}
function installZoomHandlers(canvas){
  const onWheel=e=>{
    e.preventDefault();
    const unit=e.deltaMode===1?16:(e.deltaMode===2?canvas.clientHeight:1);
    const delta=clamp(e.deltaY*unit,-260,260);
    if(delta)zoomBy(Math.exp(delta*0.0016),e.clientX,e.clientY,canvas);
  };
  canvas.addEventListener('wheel',onWheel,{passive:false});
  // Pinch: track two pointers ourselves (OrbitControls zoom is off);
  // ratio of finger distance drives the same smooth target.
  const pts=new Map();let pinchDist=0;
  const rebase=()=>{
    if(pts.size!==2){pinchDist=0;return;}
    const [a,b]=pts.values();
    pinchDist=Math.hypot(a.x-b.x,a.y-b.y);
  };
  const clear=()=>{pts.clear();pinchDist=0;};
  const hide=()=>{if(document.hidden)clear();};
  const onDown=e=>{
    if(e.button===2||e.button===1)zoomTarget.focus=null; // manual pan wins
    if(e.pointerType!=='touch')return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});rebase();
  };
  const onMove=e=>{
    if(!pts.has(e.pointerId))return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size!==2)return;
    const [a,b]=pts.values(),d=Math.hypot(a.x-b.x,a.y-b.y);
    if(d>0&&pinchDist>0)zoomBy(pinchDist/d,(a.x+b.x)/2,(a.y+b.y)/2,canvas);
    pinchDist=d;
  };
  const onUp=e=>{if(pts.delete(e.pointerId))rebase();};
  canvas.addEventListener('pointerdown',onDown);
  canvas.addEventListener('pointermove',onMove);
  const endEvents=['pointerup','pointercancel','lostpointercapture'];
  endEvents.forEach(type=>canvas.addEventListener(type,onUp));
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',hide);
  zoomCleanup=()=>{clear();canvas.removeEventListener('wheel',onWheel);
    canvas.removeEventListener('pointerdown',onDown);
    canvas.removeEventListener('pointermove',onMove);
    endEvents.forEach(type=>canvas.removeEventListener(type,onUp));
    window.removeEventListener('blur',clear);
    document.removeEventListener('visibilitychange',hide);
  };
}
function updateWallFade(dt){
  if(!camera||!controls)return;
  const dir=camera.position.clone().sub(new THREE.Vector3(0,0,0));dir.y=0;
  if(dir.lengthSq()<0.01)dir.set(0,0,1);dir.normalize();
  const k=1-Math.exp(-dt*7);
  wallSegments.forEach(seg=>{
    const dot=dir.dot(seg.normal);
    // wall facing camera (dot>0) would block interior -> fade; far wall solid
    const target=dot>0.12?0.13:(dot<-0.12?1:lerp(1,0.13,(dot+0.12)/0.24));
    seg.opacity=lerp(seg.opacity,target,k);
    seg.items.forEach(({mesh,mat,base})=>{
      mat.opacity=base*seg.opacity;
      mat.depthWrite=seg.opacity>0.92&&base>0.9;
      mesh.visible=mat.opacity>0.02;});
  });
  // ceiling fades when camera is high above (top-down / looking through roof)
  const off=camera.position.clone().sub(controls.target);
  const phi=Math.acos(clamp(off.y/Math.max(0.001,off.length()),-1,1));
  const ceilTarget=clamp((phi-1.18)/0.22,0.04,1); // roof only solid at low exterior angles
  ceilingMats.forEach(m=>{m.opacity=lerp(m.opacity,ceilTarget,k);
    m.depthWrite=m.opacity>0.92;});
  if(ceilingGroup)ceilingGroup.visible=ceilingMats.length===0||ceilingMats[0].opacity>0.02;
  if(compassNeedle){const deg=azimuthDeg();
    compassNeedle.style.transform='rotate('+(-deg)+'deg)';
    if(compassText)compassText.textContent=Math.round(deg)+'°';}
}
function projectBasketLabels(stage,r){
 const alive=new Set();
 for(const a of agents){
   const value=window.FFBasket.value(a);if(!value||!labelsOn)continue;
   alive.add(a.id);let el=basketLabels.get(a.id);
   if(!el){el=document.createElement('span');el.className='ff3d-basket-value';el.dataset.basketOwner=a.id;labelWrap.appendChild(el);basketLabels.set(a.id,el);}
   _v.set(a.x,1.9,a.z).project(camera);
   el.style.display=_v.z>1||Math.abs(_v.x)>1||Math.abs(_v.y)>1?'none':'block';
   el.style.left=((_v.x*.5+.5)*r.width)+'px';el.style.top=((-_v.y*.5+.5)*r.height)+'px';
   el.textContent='🛒 '+a.pickedItems+' · '+saleCurrency(value);
 }
 for(const [id,el] of basketLabels)if(!alive.has(id)){el.remove();basketLabels.delete(id);}
}
function projectLabels(stage){
  const r=stage.getBoundingClientRect();
  projectBasketLabels(stage,r);
  const dist=camDistance();
  // Labels scale/fade continuously with distance: full at overview,
  // shrinking and fading as you dolly into an aisle (no pop in/out).
  const labelScale=clamp(30/Math.max(4,dist),0.62,1.12);
  const labelOpacity=clamp((dist-5)/9,0.18,1)*clamp((66-dist)/14,0.55,1);
  const bubbleOpacity=clamp((42-dist)/16,0,1);
  labelEls.forEach(({el,d})=>{
    if(!labelsOn||(d.id==='promo'&&!hooks.params().promo)){el.style.display='none';return;}
    _v.set(d.x,4.9,d.z).project(camera);
    if(_v.z>1||_v.x<-1.05||_v.x>1.05||_v.y<-1.05||_v.y>1.05){el.style.display='none';return;}
    el.style.display='flex';
    el.style.left=((_v.x*0.5+0.5)*r.width)+'px';
    el.style.top=((-_v.y*0.5+0.5)*r.height)+'px';
    el.style.opacity=labelOpacity.toFixed(3);
    el.style.transform='translate(-50%,-100%) scale('+labelScale.toFixed(3)+')';
    const bar=el.querySelector('i'),val=clamp(sim.stock[d.id]??80,0,100);
    bar.style.width=val+'%';bar.style.background=val>=55?'#0b7a55':val>=28?'#d97706':'#b4232a';
  });
  TILLS.forEach((tx,ti)=>{const el=popPool[ti],fx=scanFx[ti];
    if(!fx||performance.now()-fx.at>1500){el.style.display='none';return;}
    _v.set(tx-0.55,2.3,11.7).project(camera);
    if(_v.z>1){el.style.display='none';return;}
    el.style.display='block';el.style.opacity=bubbleOpacity.toFixed(3);
    el.style.left=((_v.x*0.5+0.5)*r.width)+'px';
    el.style.top=((-_v.y*0.5+0.5)*r.height-(performance.now()-fx.at)/28)+'px';
    el.textContent=saleCurrency(fx.price)+' · '+fx.scanned+'/'+fx.items;});
  const talking=agents.filter(a=>a.bubble&&sim.t<a.bubbleUntil);
  bubblePool.forEach((el,i)=>{
    const a=talking[i];
    if(!a){el.style.display='none';return;}
    _v.set(a.x,2.25,a.z).project(camera);
    if(_v.z>1){el.style.display='none';return;}
    if(bubbleOpacity<=0.02){el.style.display='none';return;}
    el.style.display='block';el.style.opacity=bubbleOpacity.toFixed(3);
    el.style.left=((_v.x*0.5+0.5)*r.width)+'px';
    el.style.top=((-_v.y*0.5+0.5)*r.height)+'px';
    if(el.textContent!==a.bubble)el.textContent='💬 '+a.bubble;});
}
let keyboardCleanup=null,resizeObs=null,labelWrap=null;const basketLabels=new Map();
const CAMERA_KEYS=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','q','e','r','f']);
function start(canvas,simObj,hooksObj){
  stop();
  sim=simObj;hooks=hooksObj;rng=mulberry(hooks.seed||12345);
  agents=[];violations=0;worstOverlap=0;scanFx={};nextId=1;qualityDropped=false;
  // Run-local state must not survive navigation; GLB templates remain cached.
  congestion=newCongestion();sim.congestion=congestion;crowdGrid.fill(0);crowdAt=0;
  camTween=null;presetIdx=0;debugOn=false;labelsOn=true;clock={last:0,fps:60,frames:0,fpsAt:0};
  penetrationEvents=0;maxPenDepth=0;overlapPairs=0;debugGroup=null;sim.econ=null;econ();
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  try{const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
    const gpu=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'';
    if(/swiftshader|software|llvmpipe/i.test(gpu))qualityDropped=true;}catch(e){}
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.24;postOn=true;initPost(960,540);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  buildStore();buildDebug();
  camera=new THREE.PerspectiveCamera(42,16/9,0.1,220);
  camera.position.set(...PRESETS[0].pos);
  controls=new OrbitControls(camera,canvas);
  controls.target.set(...PRESETS[0].target);
  controls.enableDamping=true;controls.dampingFactor=0.07;
  controls.maxPolarAngle=1.45;controls.minPolarAngle=0.05;
  controls.minAzimuthAngle=-Infinity;controls.maxAzimuthAngle=Infinity; // FULL 360°
  controls.minDistance=ZOOM_MIN;controls.maxDistance=ZOOM_MAX;
  controls.enableZoom=false; // smooth zoom engine below owns dolly
  controls.zoomSpeed=0.55;controls.rotateSpeed=0.72;controls.panSpeed=0.85;
  controls.screenSpacePanning=false;controls.enablePan=true;
  zoomTarget={dist:camDistance(),focus:controls.target.clone()};
  installZoomHandlers(canvas);
  canvas.style.touchAction='none';canvas.tabIndex=0;
  canvas.setAttribute('aria-label','LÉDA 3D live store, full 360 degree orbit. Drag to orbit, scroll to zoom, WASD pan, Q E rotate.');
  const stage=canvas.parentElement;
  labelWrap=makeLabels(stage);
  const resize=()=>{const r=stage.getBoundingClientRect();
    const dpr=Math.min(qualityDropped?1:(window.innerWidth<700?1.25:1.35),window.devicePixelRatio||1);
    renderer.setPixelRatio(dpr);renderer.setSize(Math.max(300,r.width),Math.max(240,r.height),false);
    if(postRT){const sz=new THREE.Vector2();renderer.getDrawingBufferSize(sz);postRT.setSize(Math.max(320,sz.x*0.75|0),Math.max(200,sz.y*0.75|0));postMat.uniforms.uRes.value.set(sz.x*0.75,sz.y*0.75);}
    camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();};
  resize();resizeObs=new ResizeObserver(resize);resizeObs.observe(stage);
  // keyboard: WASD/arrows pan, Q/E rotate, R/F zoom
  const keys=new Set();
  const clearKeys=()=>keys.clear();
  const hideKeys=()=>{if(document.hidden)clearKeys();};
  const keyHandler=e=>{
    const key=e.key.toLowerCase();
    if(!CAMERA_KEYS.has(key))return;
    if(e.type==='keyup'){keys.delete(key);return;}
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
    e.preventDefault();keys.add(key);
  };
  const focusCanvas=()=>canvas.focus({preventScroll:true});
  canvas.addEventListener('keydown',keyHandler);
  window.addEventListener('keyup',keyHandler);
  canvas.addEventListener('blur',clearKeys);
  window.addEventListener('blur',clearKeys);
  document.addEventListener('visibilitychange',hideKeys);
  canvas.addEventListener('pointerdown',focusCanvas);
  keyboardCleanup=()=>{
    clearKeys();
    canvas.removeEventListener('keydown',keyHandler);
    window.removeEventListener('keyup',keyHandler);
    canvas.removeEventListener('blur',clearKeys);
    window.removeEventListener('blur',clearKeys);
    document.removeEventListener('visibilitychange',hideKeys);
    canvas.removeEventListener('pointerdown',focusCanvas);
  };
  // staff + initial customers
  for(let i=0;i<4;i++){const a=spawnAgent('staff','cashier',i,TILLS[i]+1.78,11.2);a.state='staff';}
  for(let i=0;i<3;i++){const a=spawnAgent('staff','restocker',i,-20.5+i*1.2,-10.5);a.state='staff';}
  {const a=spawnAgent('staff','manager',0,0,6.2);a.state='staff';}
  const initial=window.innerWidth<640?12:16;
  for(let i=0;i<initial;i++){
    const d=DEPTS[i%DEPTS.length],s=d.spot();
    const a=spawnAgent('customer',null,0,s.x+(rng()-0.5)*1.2,s.z+(rng()-0.5)*1.2);
    resolvePolygons(a);
    a.currentDept=d.id;a.state='shop';a.wait=rng()*2.4;}
  sim.entered=initial;sim.agents=agents;
  clock.last=performance.now();clock.startReal=clock.last;clock.frames=0;clock.fpsAt=clock.last;
  let acc=0;
  const activeRenderer=renderer;
  const isCurrentRun=()=>renderer===activeRenderer&&sim===simObj;
  const frame=now=>{
    if(!isCurrentRun())return;
    raf=requestAnimationFrame(frame);
    const realDt=clamp(now-clock.last,0,1000);const rawDt=clamp(realDt,0,100);clock.last=now;
    clock.frames++;
    if(now-clock.fpsAt>600){clock.fps=Math.round(clock.frames*1000/(now-clock.fpsAt));
      if(now-(clock.startReal||now)>3500&&clock.fps<26&&postOn){postOn=false;clock.postDropped=true;}
      if(!qualityDropped&&now-(clock.startReal||now)>6000&&clock.fps<16){qualityDropped=true;
        if(sunLight)sunLight.castShadow=false;
        renderer.shadowMap.enabled=false;renderer.setPixelRatio(1);postOn=false;
        scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});}
      clock.frames=0;clock.fpsAt=now;
      const chip=document.getElementById('fpsChip');
      if(chip)chip.textContent='FPS '+clock.fps+' · 360° az '+Math.round(azimuthDeg())+'° · zoom '+camDistance().toFixed(1)+'m · viol '+violations+' · pen '+penetrationEvents+' · overlap '+overlapPairs+' · WASD/QE';}
    // keyboard camera
    const panSpeed=rawDt*0.02,fwd=new THREE.Vector3();
    camera.getWorldDirection(fwd);fwd.y=0;fwd.normalize();
    const right=new THREE.Vector3().crossVectors(fwd,new THREE.Vector3(0,1,0));
    const move=new THREE.Vector3();
    if(keys.has('w')||keys.has('arrowup'))move.add(fwd);
    if(keys.has('s')||keys.has('arrowdown'))move.sub(fwd);
    if(keys.has('d')||keys.has('arrowright'))move.add(right);
    if(keys.has('a')||keys.has('arrowleft'))move.sub(right);
    if(move.lengthSq()){move.normalize().multiplyScalar(panSpeed*(0.35+camDistance()/28));
      zoomTarget.focus=null;
      controls.target.add(move);camera.position.add(move);
      controls.target.x=clamp(controls.target.x,-24,24);
      controls.target.z=clamp(controls.target.z,-17,17);}
    if(keys.has('q')||keys.has('e')){const ang=(keys.has('q')?1:-1)*rawDt*0.0011;
      const off=camera.position.clone().sub(controls.target);
      off.applyAxisAngle(new THREE.Vector3(0,1,0),ang);
      camera.position.copy(controls.target).add(off);}
    if(keys.has('r')||keys.has('f')){
      const cur=zoomTarget.dist!=null?zoomTarget.dist:camDistance();
      setZoomTarget(cur*Math.exp((keys.has('r')?-1:1)*(rawDt/1000)*1.15),null);}
    if(camTween){camTween.t+=realDt/(camTween.dur||900);const t=clamp(camTween.t,0,1),
        e=t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
      camera.position.lerpVectors(camTween.fromP,camTween.toP,e);
      controls.target.lerpVectors(camTween.fromT,camTween.toT,e);
      if(t>=1){camTween=null;zoomTarget.dist=camDistance();zoomTarget.focus=controls.target.clone();}}
    applySmoothZoom(realDt/1000);
    controls.target.x=clamp(controls.target.x,-24,24);
    controls.target.z=clamp(controls.target.z,-18,20);
    controls.target.y=clamp(controls.target.y,0,4);
    controls.update();
    updateWallFade(realDt/1000);
    if(sim.speed>0&&!sim.finished){
      sim.t+=rawDt*sim.speed;acc+=rawDt*sim.speed;
      const step=1000/60;let guard=0;
      while(acc>=step&&guard++<8){stepAgents(step/1000);acc-=step;}
      if(guard>=8)acc=0;
      hooks.onTick(rawDt);
      // A completed pilot day navigates to results synchronously and disposes
      // this renderer. Do not draw the retired scene (or another run).
      if(!isCurrentRun())return;
    }
    if(postOn&&postRT){postMat.uniforms.uTime.value=now/1000;
      renderer.setRenderTarget(postRT);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(postScene,postCam);}
    else renderer.render(scene,camera);
    projectLabels(stage);
  };
  raf=requestAnimationFrame(frame);
  try{const q=new URLSearchParams(location.search);
    if(q.has('preset'))preset(Number(q.get('preset'))||0);
    if(q.has('az'))setAzimuth(Number(q.get('az'))||0,
      q.has('dist')?Number(q.get('dist')):42,
      q.has('polar')?Number(q.get('polar')):0.85);
  }catch(e){}
  return true;
}
function disposeScene(){
  if(shelf3d&&shelf3d.dispose)try{shelf3d.dispose();}catch(e){}
  shelf3d=null;checkoutSet=null;deptStockMesh={};promoStack=null;
  if(!scene)return;
  const seenGeo=new Set(),seenMat=new Set(),seenTex=new Set();
  scene.traverse(o=>{
    if(o.geometry&&!o.userData.sharedGeo&&!seenGeo.has(o.geometry)){
      seenGeo.add(o.geometry);o.geometry.dispose();}
    const mats=Array.isArray(o.material)?o.material:(o.material?[o.material]:[]);
    for(const m of mats){
      if(m.userData&&m.userData.shared)continue;
      if(seenMat.has(m))continue;seenMat.add(m);
      for(const k in m){const v=m[k];
        if(v&&v.isTexture&&!(v.userData&&v.userData.shared)&&!seenTex.has(v)){
          seenTex.add(v);v.dispose();}}
      m.dispose();}
  });
  // GLB templates + shelf/people textures stay cached for the next visit;
  // everything scene-local (geometries, canvas textures, agent texture
  // clones, instanced shelf atlas) is released here. This was the leak:
  // every Live Store visit rebuilt the whole scene and kept the old GPU
  // buffers alive until the tab stalled.
  if(postRT){postRT.dispose();postRT=null;}
  if(postMat){postMat.dispose();postMat=null;}
  postScene=null;wallSegments=[];ceilingGroup=null;ceilingMats=[];
  bubblePool=[];labelEls=[];popPool=[];debugGroup=null;
}
function stop(){
  if(raf)cancelAnimationFrame(raf);raf=null;
  if(resizeObs)resizeObs.disconnect();resizeObs=null;
  if(labelWrap)labelWrap.remove();labelWrap=null;basketLabels.clear();
  if(compassEl)compassEl.remove();compassEl=null;compassNeedle=null;compassText=null;
  if(keyboardCleanup)keyboardCleanup();keyboardCleanup=null;
  if(zoomCleanup)zoomCleanup();zoomCleanup=null;zoomTarget={dist:null,focus:null};
  if(controls)controls.dispose();controls=null;
  disposeScene();
  if(renderer){renderer.dispose();renderer=null;}
  scene=null;agents=[];
}
window.FF3D={start,stop,preset,zoomBy:(f)=>zoomBy(f),zoomTo:(d)=>setZoomTarget(d,null),zoomDistance:()=>Math.round(camDistance()*100)/100,zoomTargetDistance:()=>zoomTarget.dist!=null?Math.round(zoomTarget.dist*100)/100:null,zoomRange:()=>[ZOOM_MIN,ZOOM_MAX],
  fastForward:(seconds)=>{const steps=Math.min(36000,Math.round(seconds*60));
    for(let i=0;i<steps;i++){sim.t+=1000/60;stepAgents(1/60);}return steps;},azimuth:azimuthDeg,setAzimuth,resetNorth,toggleDebug,debugOn:()=>debugOn,presetCount:()=>PRESETS.length,
  presetName:()=>PRESETS[presetIdx].name,
  toggleLabels:()=>{labelsOn=!labelsOn;return labelsOn;},
  metrics:()=>({fps:clock.fps,agents:agents.length,
    customers:agents.filter(a=>!a.staff).length,
    queue:agents.filter(a=>a.state==='queue').length,
    violations,worstOverlap,azimuth:Math.round(azimuthDeg()),wallOpacity:wallSegments.map(s=>Math.round(s.opacity*100)/100),
    inObstacleNow:agents.filter(a=>inObstacle(a.x,a.z,0.3)).length,
    post:postOn,heroCars:scene?heroCarSpots.filter((s,i)=>scene.getObjectByName('heroCar'+i)).length:0,zoom:Math.round(camDistance()*100)/100,zoomTarget:zoomTarget.dist!=null?Math.round(zoomTarget.dist*100)/100:null,mem:renderer?{geo:renderer.info.memory.geometries,tex:renderer.info.memory.textures,prog:renderer.info.programs?renderer.info.programs.length:0}:null,calls:renderer?renderer.info.render.calls:0,tris:renderer?renderer.info.render.triangles:0,variants:new Set(agents.map(a=>a.body.variant+'/'+a.body.hgt.toFixed(2))).size,
    penetrationEvents,maxPenDepth:Math.round(maxPenDepth*1000)/1000,overlapPairs,congestion:{...congestion},
    visualOverlap:visualOverlapPairs(agents),
    talking:agents.filter(a=>a.state==='talk').length,
    cashierModes:agents.filter(a=>a.role==='cashier').map(a=>a.mode),
    checkoutVisuals:checkoutSet?.tills.map(t=>t.visualState?.())??[],
    econ:sim&&sim.econ?{reputation:Math.round(sim.econ.reputation*100)/100,
      satisfaction:Math.round(sim.econ.satisfaction*100)/100,
      abandoned:sim.econ.abandoned,talks:sim.econ.talks,compares:sim.econ.compares,
      rejects:sim.econ.rejects,substitutions:sim.econ.substitutions,
      stockouts:sim.econ.stockouts,marginEur:Math.round(sim.econ.marginEur),
      avgBasket:sim.econ.basketN?Math.round(sim.econ.basketSum/sim.econ.basketN*100)/100:0,
      decisions:sim.econ.decisions}:null})};
