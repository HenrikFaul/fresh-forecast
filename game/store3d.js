/* Fresh Forecast Live Store — true 3D (Diablo-style architecture)
 * Three.js scene graph + OrbitControls camera + grid navmesh/A* agents.
 * Procedural store + instancing; varied articulated low-poly people.
 * Exposes window.FF3D { start(canvas, sim, hooks), stop(), preset(i),
 * toggleLabels(), metrics() }. Sim object fields (agents/stock/salesEur/
 * served/entered/lostSales/picked/history/worstOverlaps/t) are maintained
 * for the existing HUD in app.js. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function mulberry(seed){let s=seed>>>0||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
const DEPTS=[
 {id:'produce',name:'Fresh',x:17.5,z:0,color:0x2e9e4f,spot:()=>({x:14.1,z:-3.6+rng()*7.2,face:Math.PI/2})},
 {id:'bakery',name:'Bakery',x:16.5,z:-12.2,color:0xd97706,spot:()=>({x:13.2+rng()*6.6,z:-9.7,face:Math.PI})},
 {id:'dairy',name:'Dairy',x:-14,z:-14.2,color:0x3b82c4,spot:()=>({x:-19.5+rng()*11,z:-12.3,face:Math.PI})},
 {id:'meat',name:'Meat',x:2.5,z:-14.2,color:0xc0392b,spot:()=>({x:-2.5+rng()*10,z:-12.3,face:Math.PI})},
 {id:'frozen',name:'Frozen',x:-19,z:1,color:0x5bc0de,spot:()=>({x:-16.6,z:-2.6+rng()*7.2,face:-Math.PI/2})},
 {id:'drinks',name:'Drinks',x:6,z:-3,color:0x7c4dbd,spot:()=>({x:4.35,z:-8+rng()*10,face:Math.PI/2})},
];
const deptById=id=>DEPTS.find(d=>d.id===id);
const TILLS=[-15,-10,-5,0];
const OBSTACLES=[]; // {x,z,w,d} centre + size
function obstacle(x,z,w,d){OBSTACLES.push({x,z,w,d});}
[-12,-6,0,6].forEach(x=>obstacle(x,-3,2.3,13));           // gondolas
obstacle(17.5,0,5,9.5); obstacle(16.5,-12.4,9.5,3);      // produce, bakery
obstacle(-14,-14.4,14.5,2.2); obstacle(2.5,-14.4,12.5,2.2); // fridge walls
obstacle(-19,1,3.2,9.5);                                  // freezer island
obstacle(11,7.2,3.4,2.2);                                 // promo pallet
TILLS.forEach(x=>obstacle(x,11,2.7,3.4));                 // tills
[6,8.6,11.2].forEach(x=>obstacle(x,11.4,1.5,1.6));        // self checkout
obstacle(20.6,11.5,3.6,6.5);                              // cart corral
obstacle(-20.5,-13.8,3.6,3);                              // backroom crates
const inObstacle=(x,z,pad=0.3)=>OBSTACLES.some(o=>Math.abs(x-o.x)<o.w/2+pad&&Math.abs(z-o.z)<o.d/2+pad);

/* ---------- navmesh: 0.5m grid + A* ---------- */
const CELL=0.5,GX0=-22.5,GZ0=-15.5,GW=91,GD=63;
const blocked=new Uint8Array(GW*GD);
for(let j=0;j<GD;j++)for(let i=0;i<GW;i++)
  blocked[j*GW+i]=inObstacle(GX0+i*CELL,GZ0+j*CELL,0.34)?1:0;
const cellOf=(x,z)=>[clamp(Math.round((x-GX0)/CELL),0,GW-1),clamp(Math.round((z-GZ0)/CELL),0,GD-1)];
function nearestFree(i,j){if(!blocked[j*GW+i])return[i,j];
  for(let r=1;r<12;r++)for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){
    const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<GW&&b<GD&&!blocked[b*GW+a])return[a,b];}return[i,j];}
function los(x0,z0,x1,z1){const d=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.ceil(d/0.22));
  for(let k=1;k<n;k++){const t=k/n;if(inObstacle(lerp(x0,x1,t),lerp(z0,z1,t),0.3))return false;}return true;}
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
      const nk=key(ni,nj),ng=gs.get(bk)+c;
      if(ng<(gs.get(nk)??1e18)){gs.set(nk,ng);came.set(nk,bk);open.set(nk,ng+h(ni,nj));}}}
  return[{x:x1,z:z1}];
}

/* ---------- shared state ---------- */
let rng=Math.random,renderer,scene,camera,controls,raf=null,sim=null,hooks=null;
let agents=[],labelEls=[],popPool=[],deptStockMesh={},promoStack=null,scanFx={};
let wallSegments=[],ceilingGroup=null,ceilingMats=[],compassEl=null,compassNeedle=null,compassText=null;
let clock={last:0,fps:60,frames:0,fpsAt:0},camTween=null,labelsOn=true,violations=0,worstOverlap=0,sunLight=null,qualityDropped=false;
const matCache=new Map(),geoCache=new Map();
function mat(color,rough=0.85,metal=0){const k=color+'/'+rough+'/'+metal;
  if(!matCache.has(k))matCache.set(k,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));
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

/* ---------- store construction ---------- */
function buildStore(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0xbfd9ee);
  scene.fog=new THREE.Fog(0xbfd9ee,70,140);
  scene.add(new THREE.HemisphereLight(0xfff4e0,0x8a97a8,0.95));
  const sun=new THREE.DirectionalLight(0xffe3b3,2.4);
  sun.position.set(28,38,18);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:30,bottom:-30,near:5,far:110});
  sun.shadow.bias=-0.0004;if(qualityDropped)sun.castShadow=false;scene.add(sun);sunLight=sun;
  const fill=new THREE.DirectionalLight(0xdceaff,0.55);fill.position.set(-24,26,-14);scene.add(fill);

  const floorTex=canvasTex(512,512,(g,w,h)=>{g.fillStyle='#ddd5c6';g.fillRect(0,0,w,h);
    const r=mulberry(7);for(let i=0;i<2600;i++){g.fillStyle=`rgba(${140+r()*60|0},${125+r()*50|0},${100+r()*40|0},.12)`;
      g.fillRect(r()*w,r()*h,2,2);}
    g.strokeStyle='#b9ae9c';g.lineWidth=3;
    for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*128,0);g.lineTo(i*128,h);g.stroke();
      g.beginPath();g.moveTo(0,i*128);g.lineTo(w,i*128);g.stroke();}});
  floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping;floorTex.repeat.set(11,8);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(47,33),
    new THREE.MeshStandardMaterial({map:floorTex,roughness:0.35,metalness:0.05}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const apron=new THREE.Mesh(new THREE.PlaneGeometry(160,120),mat(0x9db3a4,1));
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
  // Exterior parking hint (south) + simple cars
  const parkTex=canvasTex(512,256,(g,w,h)=>{g.fillStyle='#4a5058';g.fillRect(0,0,w,h);
    g.strokeStyle='#e8e8e8';g.lineWidth=4;
    for(let x=20;x<w;x+=64){g.beginPath();g.moveTo(x,18);g.lineTo(x,112);g.stroke();
      g.beginPath();g.moveTo(x,144);g.lineTo(x,238);g.stroke();}
    g.fillStyle='#ffd21a';g.fillRect(0,124,w,6);});
  const parking=new THREE.Mesh(new THREE.PlaneGeometry(52,17),
    new THREE.MeshStandardMaterial({map:parkTex,roughness:0.95}));
  parking.rotation.x=-Math.PI/2;parking.position.set(0,0.005,25.2);
  parking.receiveShadow=true;scene.add(parking);
  [[-16,21.5,0xc0392b],[-6,29,0x2471a3],[4,21.5,0xf2f3f4],[13,29,0x2e4053],[20,21.5,0xf39c12]]
  .forEach(([x,z,c])=>{const car=new THREE.Group();
    car.add(box(1.8,0.55,4.1,c,0,0.45,0,0.35));car.add(box(1.6,0.5,2.0,0x1c2b3a,0,0.95,-0.15,0.2));
    car.position.set(x,0,z);scene.add(car);});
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
    ceilMesh(new THREE.BoxGeometry(0.5,0.08,30),0xffffff,x,6.32,0,1.6);}

  // Gondolas with product-texture sides + instanced top stock
  const dryTex=shelfTexture(PALETTES.dry,11),drinkTex=shelfTexture(PALETTES.drinks,23);
  [-12,-6,0,6].forEach((gx,gi)=>{
    const g=new THREE.Group();
    g.add(box(2.3,2.15,13,0x39434f,0,1.08,0,0.6));
    const tex=gi===3?drinkTex:dryTex;
    [-1,1].forEach(s=>{const side=new THREE.Mesh(new THREE.PlaneGeometry(12.8,1.95),
      new THREE.MeshStandardMaterial({map:tex,roughness:0.75}));
      side.position.set(s*1.16,1.12,0);side.rotation.y=s>0?Math.PI/2:-Math.PI/2;side.receiveShadow=true;g.add(side);});
    [3.56,-3.56].forEach((ez,ei)=>{const end=new THREE.Mesh(new THREE.PlaneGeometry(2.2,1.95),
      new THREE.MeshStandardMaterial({map:shelfTexture(PALETTES[ei?'bakery':'dry'],31+gi*7+ei),roughness:0.75}));
      end.position.set(0,1.12,ez*1.845);end.rotation.y=ez>0?0:Math.PI;g.add(end);
      g.add(box(2.35,0.32,0.12,0xffd21a,0,2.32,ez*1.845));});
    g.add(box(2.4,0.1,13.1,0x0b4ea2,0,2.2,0));
    g.position.set(gx,0,-3);scene.add(g);
    // instanced product boxes along the top (stock visual for drinks gondola)
    const inst=new THREE.InstancedMesh(new THREE.BoxGeometry(0.34,0.42,0.3),
      new THREE.MeshStandardMaterial({roughness:0.8}),72);
    const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(50+gi);
    for(let i=0;i<72;i++){const sx=gx+(i%2?0.55:-0.55),sz=-9+((i/2)|0)*0.36;
      m4.makeRotationY(r()*0.3-0.15);m4.setPosition(sx,2.46,sz);inst.setMatrixAt(i,m4);
      inst.setColorAt(i,col.set(PALETTES.dry[(r()*7)|0]));}
    inst.castShadow=true;scene.add(inst);
    if(gi===3)deptStockMesh.drinks=inst;
  });

  // Fridge walls (dairy / meat)
  [['dairy',-14,14.5],['meat',2.5,12.5]].forEach(([id,cx,w])=>{
    const g=new THREE.Group();
    g.add(box(w,2.7,1.6,0x2b3440,0,1.35,0,0.5));
    const front=new THREE.Mesh(new THREE.PlaneGeometry(w-0.4,2.25),
      new THREE.MeshStandardMaterial({map:shelfTexture(PALETTES[id],id==='dairy'?41:43),
        roughness:0.25,emissive:0xffffff,emissiveIntensity:0.14,emissiveMap:shelfTexture(PALETTES[id],id==='dairy'?41:43)}));
    front.position.set(0,1.3,0.82);g.add(front);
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
     scene.add(box(4.8,0.12,3.2,0x2e7d46,17.5,1.0,tz));
     for(let i=0;i<140&&idx<420;i++){const fx=15.6+r()*3.8,fz=tz-1.3+r()*2.6;
       m4.identity();m4.setPosition(fx,1.16+((i/35)|0)*0.13,fz);fruit.setMatrixAt(idx,m4);
       fruit.setColorAt(idx,col.set(PALETTES.produce[(r()*5)|0]));idx++;}}
   fruit.count=idx;fruit.castShadow=true;scene.add(fruit);deptStockMesh.produce=fruit;}

  // Bakery wooden shelves + bread (instanced capsules)
  {const g=new THREE.Group();
   g.add(box(9.5,2.5,1.7,0x9a7448,0,1.25,0,0.9));
   const front=new THREE.Mesh(new THREE.PlaneGeometry(9.1,2.1),
     new THREE.MeshStandardMaterial({map:shelfTexture(PALETTES.bakery,61),roughness:0.85}));
   front.position.set(0,1.25,0.87);g.add(front);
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
     new THREE.MeshStandardMaterial({roughness:0.8}),90);
   const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(71);
   for(let i=0;i<90;i++){m4.identity();m4.setPosition(-1.1+(i%3)*1.1,1.12,-4.2+((i/3)|0)*0.29);
     inside.setMatrixAt(i,m4);inside.setColorAt(i,col.set(PALETTES.frozen[(r()*5)|0]));}
   g.add(inside);deptStockMesh.frozen=inside;
   const top=new THREE.Mesh(new THREE.BoxGeometry(3.25,0.07,9.55),
     new THREE.MeshStandardMaterial({color:0xcfeaf8,transparent:true,opacity:0.35,roughness:0.08,metalness:0.4}));
   top.position.y=1.34;g.add(top);g.position.set(-19,0,1);scene.add(g);}

  // Promo pallet + starburst
  {const g=new THREE.Group();
   g.add(box(3.4,0.18,2.2,0x9a7448,0,0.09,0,0.95));
   promoStack=new THREE.InstancedMesh(new THREE.BoxGeometry(0.62,0.5,0.62),
     new THREE.MeshStandardMaterial({roughness:0.8}),36);
   const m4=new THREE.Matrix4(),col=new THREE.Color(),r=mulberry(83);let idx=0;
   for(let layer=0;layer<3;layer++)for(let i=0;i<5;i++)for(let j=0;j<3;j++){
     if(idx>=36)break;m4.makeRotationY(r()*0.24-0.12);
     m4.setPosition(-1.3+i*0.66,0.43+layer*0.52,-0.66+j*0.66);
     promoStack.setMatrixAt(idx,m4);promoStack.setColorAt(idx,col.set(PALETTES.dry[(r()*7)|0]));idx++;}
   promoStack.castShadow=true;g.add(promoStack);
   const burst=new THREE.Sprite(new THREE.SpriteMaterial({map:starburstTexture(),transparent:true,depthWrite:false}));
   burst.scale.set(2.3,2.3,1);burst.position.set(0,2.9,0);burst.name='burst';g.add(burst);
   g.position.set(11,0,7.2);scene.add(g);}

  // Checkouts
  TILLS.forEach((tx,ti)=>{const g=new THREE.Group();
    g.add(box(1.15,0.95,3.3,0x0b4ea2,-0.55,0.48,0,0.55));
    g.add(box(1.0,0.1,2.5,0x22262c,-0.55,1.0,-0.25,0.35));       // belt
    g.add(box(1.05,0.75,0.9,0xdfe7ef,0.62,0.38,1.05,0.5));       // packing end
    g.add(box(0.12,0.75,0.12,0x39434f,-1.05,1.35,0.95));
    const scr=box(0.62,0.45,0.06,0x10151c,-1.05,1.85,0.95,0.25);scr.rotation.x=-0.25;g.add(scr);
    const glow=new THREE.Mesh(new THREE.PlaneGeometry(0.54,0.37),
      new THREE.MeshStandardMaterial({color:0x9fe8ff,emissive:0x9fe8ff,emissiveIntensity:1.4}));
    glow.position.set(-1.05,1.86,0.99);glow.rotation.x=-0.25;g.add(glow);
    const scan=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.06,0.5),
      new THREE.MeshStandardMaterial({color:0xff2233,emissive:0xff2233,emissiveIntensity:0.4}));
    scan.position.set(-0.55,1.06,0.72);scan.name='scanner'+ti;g.add(scan);
    const pole=box(0.07,2.5,0.07,0x39434f,-1.15,1.25,-1.5);g.add(pole);
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.13,10,8),
      new THREE.MeshStandardMaterial({color:0x2eff7a,emissive:0x2eff7a,emissiveIntensity:1.6}));
    lamp.position.set(-1.15,2.6,-1.5);lamp.name='lamp'+ti;g.add(lamp);
    const bag=box(0.55,0.6,0.4,0xffd21a,0.62,1.05,1.05,0.9);bag.name='bag'+ti;bag.scale.y=0.25;g.add(bag);
    g.position.set(tx,0,11);scene.add(g);});
  [6,8.6,11.2].forEach(sx=>{const g=new THREE.Group();
    g.add(box(1.3,1.15,1.1,0x39434f,0,0.58,0,0.5));
    const scr=box(0.8,0.6,0.06,0x10151c,0,1.55,-0.2,0.25);scr.rotation.x=-0.3;g.add(scr);
    g.position.set(sx,0,11.4);scene.add(g);});

  // Cart corral: simplified instanced carts
  {const cartGeo=new THREE.BoxGeometry(0.95,0.62,0.62);
   const carts=new THREE.InstancedMesh(cartGeo,
     new THREE.MeshStandardMaterial({color:0xb9c6d4,roughness:0.35,metalness:0.75,wireframe:true}),18);
   const m4=new THREE.Matrix4();let idx=0;
   for(let row=0;row<3;row++)for(let i=0;i<6;i++){
     m4.makeRotationY(0.06*(i%2?1:-1));m4.setPosition(19.6+row*1.05,0.55,9.2+i*0.85);
     carts.setMatrixAt(idx++,m4);}
   scene.add(carts);
   scene.add(box(0.08,1.1,6.8,0x5d6f87,18.9,0.55,11.5));}

  // Backroom crates + dock
  for(let i=0;i<7;i++)scene.add(box(1.1,0.8,1.1,i%2?0xc9a06b:0xb98d55,
    -21.4+(i%3)*1.25,0.4+((i/3)|0)*0.82,-14.6+((i%2)*0.4),0.95));
  scene.add(box(3.4,2.6,0.2,0x5d6f87,-20.5,1.3,-15.9));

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
    seg.items.push({mesh:sign,mat:m,base:1});});
  const discF=disc.clone();discF.material=disc.material.clone();
  discF.position.set(-17,5.1,16.48);scene.add(discF);
  W.front.items.push({mesh:discF,mat:discF.material,base:1});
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
function buildCart(){const g=new THREE.Group();
  const basket=new THREE.Mesh(new THREE.BoxGeometry(0.95,0.55,0.62),
    new THREE.MeshStandardMaterial({color:0xb9c6d4,roughness:0.35,metalness:0.75,wireframe:true}));
  basket.position.y=0.72;g.add(basket);
  g.add(box(0.9,0.08,0.58,0x0b4ea2,0,0.42,0,0.6));
  [[-0.38,-0.24],[0.38,-0.24],[-0.38,0.24],[0.38,0.24]].forEach(([x,z])=>{
    const w=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.06,10),mat(0x22262c,0.6));
    w.rotation.z=Math.PI/2;w.position.set(x,0.09,z);g.add(w);});
  g.add(box(0.7,0.06,0.06,0xe30613,0,1.02,-0.36));
  for(let i=0;i<4;i++)g.add(box(0.3,0.24,0.3,PALETTES.dry[i%7]==='#ffffff'?0xf6d743:parseInt(PALETTES.dry[i%7].slice(1),16),
    -0.25+(i%2)*0.5,0.95,-0.15+((i/2)|0)*0.3,0.85));
  return g;}
function buildBasket(){const g=new THREE.Group();
  const b=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.34,0.36),
    new THREE.MeshStandardMaterial({color:0x0b4ea2,roughness:0.6,wireframe:true}));
  b.position.y=0.45;g.add(b);
  g.add(box(0.4,0.05,0.05,0x0b4ea2,0,0.72,0));
  g.add(box(0.3,0.2,0.26,0xf6d743,0,0.62,0,0.85));return g;}
function buildCrate(){const g=new THREE.Group();
  g.add(box(0.62,0.4,0.45,0xc9a06b,0,0.2,0,0.95));
  for(let i=0;i<3;i++)g.add(box(0.24,0.2,0.24,parseInt(PALETTES.dry[i].slice(1),16),-0.18+i*0.18,0.48,0,0.85));
  return g;}

/* ---------- agents & simulation ---------- */
let nextId=1;
function spawnAgent(kind,role,idx,x,z){
  const staff=kind==='staff';
  const body=buildPerson(staff);
  body.group.position.set(x,0,z);scene.add(body.group);
  const a={id:nextId++,staff,role:role||'customer',tillIdx:idx,restIdx:idx,
    x,z,vx:0,vz:0,heading:rng()*6.28,path:[],state:'enter',wait:rng()*0.8,
    speed:1.05+rng()*0.55,stride:rng()*6.28,body,visits:0,pickedItems:0,
    cart:false,basket:false,prop:null,till:-1,slot:-1,faceTarget:null,phase:rng()*6.28};
  if(!staff){a.cart=rng()<0.42;a.basket=!a.cart&&rng()<0.55;
    if(a.cart){a.prop=buildCart();scene.add(a.prop);}
    else if(a.basket){a.prop=buildBasket();scene.add(a.prop);}}
  if(role==='restocker'){a.prop=buildCrate();a.prop.visible=false;scene.add(a.prop);}
  agents.push(a);sim.agents=agents;return a;
}
function goTo(a,x,z,face){a.path=findPath(a.x,a.z,x,z);a.tx=x;a.tz=z;a.faceTarget=face??null;}
function queueSlot(till,slot){return{x:TILLS[till]-0.55,z:8.55-slot*0.98};}
function joinQueue(a){
  const counts=[0,0,0,0];agents.forEach(o=>{if(o.state==='queue'&&o.till>=0)counts[o.till]++;});
  const open=hooks.openTills();let till=0;
  for(let t=1;t<open;t++)if(counts[t]<counts[till])till=t;
  a.till=till;a.slot=counts[till];a.state='queue';a.paid=false;a.scanned=0;a.scanT=0;
  a.items=Math.max(2,a.pickedItems+2+((rng()*3)|0));
  a.basketEur=a.items*(2.2+rng()*3.4)*(1+(sim.sandbox?hooks.params().price:0)/100);
  const p=queueSlot(till,a.slot);goTo(a,p.x,p.z,0);
}
function shopTarget(a){
  const p=hooks.params();
  if(sim.sandbox&&p.promo&&rng()<0.34){a.currentDept='promo';a.state='shop';
    goTo(a,9.6+rng()*2.8,5.55,0);return;}
  const d=DEPTS[(rng()*DEPTS.length)|0];a.currentDept=d.id;a.state='shop';
  const s=d.spot();goTo(a,s.x,s.z,s.face);
}
function pick(a){
  if(!sim.sandbox||a.staff)return;
  const dept=a.currentDept||'produce';
  if(sim.stock[dept]>2){sim.stock[dept]=Math.max(0,sim.stock[dept]-(dept==='promo'?3.4:1.7));
    a.pickedItems++;sim.picked++;
    if(sim.stock[dept]<22&&sim.t-(sim._eventAt[dept]||-99999)>20000){sim._eventAt[dept]=sim.t;
      hooks.event((dept==='promo'?'Promo':deptById(dept).name)+' stock low',
        'Shelf at '+Math.round(sim.stock[dept])+'% — restockers '+(hooks.params().restockers?'are on it.':'are OFF: sales will be lost.'),'#b4232a','!');}}
  else{sim.lostSales++;
    if(sim.t-(sim._eventAt.lost||-99999)>15000){sim._eventAt.lost=sim.t;
      hooks.event('Lost sale','Empty '+(dept==='promo'?'promo island':deptById(dept).name)+' shelf — customer leaves without that item.','#b4232a','✕');}}
}
function advanceQueues(){
  for(let t=0;t<4;t++){const line=agents.filter(o=>o.state==='queue'&&o.till===t)
      .sort((a,b)=>a.slot-b.slot);
    line.forEach((o,idx)=>{if(o.slot!==idx){o.slot=idx;const p=queueSlot(t,idx);goTo(o,p.x,p.z,0);}});}
}
function decide(a,dt){
  const p=hooks.params(),arrived=!a.path||a.path.length===0;
  if(a.staff&&a.role==='cashier'){
    const active=a.tillIdx<hooks.openTills();
    const tx=active?TILLS[a.tillIdx]+1.78:-19.5+a.tillIdx*1.1;
    const tz=active?11.2:7.5;
    if(Math.hypot(tx-a.x,tz-a.z)>0.25&&arrived)goTo(a,tx,tz,active?-Math.PI/2:0);
    a.scanning=active&&agents.some(o=>o.state==='queue'&&o.till===a.tillIdx&&o.slot===0&&o.paid);
    return;
  }
  if(a.wait>0){a.wait-=dt;
    if(a.state==='queue'&&a.slot===0&&a.paid&&a.scanned<a.items){
      a.scanT+=dt;
      if(a.scanT>=0.42){a.scanT=0;a.scanned++;
        scanFx[a.till]={at:performance.now(),price:a.basketEur/a.items,scanned:a.scanned,items:a.items};}}
    return;}
  if(!arrived)return;
  if(a.staff){
    if(a.role==='manager'){goTo(a,-8+rng()*20,5.6+rng()*1.6);a.wait=1+rng()*2;return;}
    if(a.role==='restocker'){
      if(a.restIdx>=p.restockers){if(a.prop)a.prop.visible=false;
        if(Math.hypot(a.x+20.5,a.z+10)>0.4)goTo(a,-20.5+a.restIdx*1.2,-10.5);a.wait=1.2;return;}
      if(a.phase==='refill'){
        if(sim.stock[a.restockDept]<96){sim.stock[a.restockDept]=Math.min(100,sim.stock[a.restockDept]+26);
          if(sim.t-(sim._eventAt['refill'+a.restockDept]||-99999)>25000){
            sim._eventAt['refill'+a.restockDept]=sim.t;
            hooks.event('Restocked '+(a.restockDept==='promo'?'promo island':deptById(a.restockDept).name),
              'Shelf back to '+Math.round(sim.stock[a.restockDept])+'%.','#0b7a55','▣');}}
        a.phase=null;a.wait=0.7;if(a.prop)a.prop.visible=false;return;}
      if(a.phase==='fetch'){a.phase='refill';
        const d=a.restockDept;
        if(d==='promo')goTo(a,9.8+a.restIdx*1.1,5.55,0);
        else{const s=deptById(d).spot();goTo(a,s.x,s.z,s.face);}
        if(a.prop)a.prop.visible=true;return;}
      let worst=null,worstVal=101;
      Object.keys(sim.stock).forEach(k=>{if(k==='promo'&&!p.promo)return;
        if(sim.stock[k]<worstVal){worstVal=sim.stock[k];worst=k;}});
      a.restockDept=worst;a.phase='fetch';goTo(a,-19.8+a.restIdx*0.9,-11.6);a.wait=0.35;return;
    }
    return;
  }
  if(a.state==='enter'||a.state==='shop'){
    if(a.state==='shop')pick(a);
    a.visits++;
    if(rng()<(sim.sandbox&&a.pickedItems>=3?0.3:0.6)&&a.visits<6){shopTarget(a);a.wait=0.4+rng()*1.1;}
    else joinQueue(a);
    return;
  }
  if(a.state==='queue'){
    if(a.slot>0){a.wait=0.7+rng()*1.2;return;}
    if(!a.paid){a.paid=true;a.scanned=0;a.scanT=0;a.wait=0.42*a.items+0.7;return;}
    if(sim.sandbox){sim.salesEur+=a.basketEur||0;sim.served++;}
    a.pickedItems=0;a.till=-1;a.slot=-1;a.state='exit';
    goTo(a,17+rng()*2-1,15.2);return;
  }
  if(a.state==='exit'){
    const customers=agents.filter(o=>!o.staff).length;
    if(sim.sandbox&&customers>hooks.targetCustomers()){a.dead=true;return;}
    a.x=15.8+rng()*2.4;a.z=15.1;a.vx=a.vz=0;a.state='enter';a.visits=0;
    if(sim.sandbox)sim.entered++;
    shopTarget(a);a.state='enter';a.wait=rng()*0.7;
  }
}
function stepAgents(dt){
  advanceQueues();
  // footfall spawning
  if(sim.t-(sim._spawnAt||0)>900){sim._spawnAt=sim.t;
    const customers=agents.filter(a=>!a.staff).length;
    const target=sim.sandbox?hooks.targetCustomers():16;
    if(customers<target){const a=spawnAgent('customer',null,0,15.8+rng()*2.4,15.1);
      shopTarget(a);a.state='enter';if(sim.sandbox)sim.entered++;}
    const queue=agents.filter(a=>a.state==='queue').length;
    if(sim.sandbox&&queue>6&&sim.t-(sim._eventAt.queue||-99999)>20000){sim._eventAt.queue=sim.t;
      hooks.event('Queue building',queue+' waiting at '+hooks.openTills()+' till(s) — add a cashier to drain it.','#d97706','≡');}}
  if(sim.sandbox&&sim.t-(sim._histAt||0)>2000){sim._histAt=sim.t;
    sim.history.push({sales:sim.salesEur,
      customers:agents.filter(a=>!a.staff).length,
      queue:agents.filter(a=>a.state==='queue').length});
    if(sim.history.length>40)sim.history.shift();}
  agents.forEach(a=>decide(a,dt));
  // steering + separation + collision
  let overlaps=0,minDist=Infinity;
  for(const a of agents){
    let dx=0,dz=0,moving=false;
    if(a.path&&a.path.length&&a.wait<=0){
      const wp=a.path[0],d=Math.hypot(wp.x-a.x,wp.z-a.z);
      if(d<0.32)a.path.shift();
      else{dx=(wp.x-a.x)/d;dz=(wp.z-a.z)/d;moving=true;}
    }
    const desired=moving?a.speed:0;
    a.vx=lerp(a.vx,dx*desired,1-Math.exp(-dt*5));
    a.vz=lerp(a.vz,dz*desired,1-Math.exp(-dt*5));
    a.x+=a.vx*dt;a.z+=a.vz*dt;
    a.x=clamp(a.x,-22.3,22.3);a.z=clamp(a.z,-15.3,15.6);
    // hard collision: push out of furniture
    for(const o of OBSTACLES){const px=o.w/2+0.3-Math.abs(a.x-o.x),pz=o.d/2+0.3-Math.abs(a.z-o.z);
      if(px>0&&pz>0){
        if(px<pz)a.x=o.x+Math.sign(a.x-o.x||1)*(o.w/2+0.3);
        else a.z=o.z+Math.sign(a.z-o.z||1)*(o.d/2+0.3);}}
    if(inObstacle(a.x,a.z,0.28))violations++;
    a.moving=Math.hypot(a.vx,a.vz)>0.14;
  }
  for(let i=0;i<agents.length;i++)for(let j=i+1;j<agents.length;j++){
    const a=agents[i],b=agents[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
    if(d<minDist)minDist=d;
    if(d>0.001&&d<0.58){overlaps++;const push=(0.58-d)/2,nx=dx/d,nz=dz/d;
      const aFixed=a.state==='queue'&&a.slot===0,bFixed=b.state==='queue'&&b.slot===0;
      if(!aFixed){a.x-=nx*push;a.z-=nz*push;}
      if(!bFixed){b.x+=nx*push;b.z+=nz*push;}}}
  worstOverlap=Math.max(worstOverlap,overlaps);
  sim.worstOverlaps=worstOverlap;sim.minAgentDist=minDist;
  if(agents.some(a=>a.dead)){agents.filter(a=>a.dead).forEach(a=>{
      scene.remove(a.body.group);if(a.prop)scene.remove(a.prop);});
    agents=agents.filter(a=>!a.dead);sim.agents=agents;}
  // animate bodies
  const now=performance.now()/1000;
  for(const a of agents){
    const sp=Math.hypot(a.vx,a.vz);
    if(a.moving){const target=Math.atan2(a.vx,a.vz);
      let diff=target-a.heading;while(diff>Math.PI)diff-=6.283;while(diff<-Math.PI)diff+=6.283;
      a.heading+=diff*Math.min(1,dt*7);
      a.stride+=sp*dt*3.4;}
    else if(a.faceTarget!=null){let diff=a.faceTarget-a.heading;
      while(diff>Math.PI)diff-=6.283;while(diff<-Math.PI)diff+=6.283;
      a.heading+=diff*Math.min(1,dt*5);}
    const b=a.body,sw=a.moving?Math.sin(a.stride)*0.62:0;
    b.legL.rotation.x=sw;b.legR.rotation.x=-sw;
    const browsing=!a.moving&&a.state==='shop'&&a.wait>0;
    const scanning=a.staff&&a.role==='cashier'&&a.scanning;
    const packing=!a.moving&&a.state==='queue'&&a.slot===0&&a.paid;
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
    if(a.prop){const fx=Math.sin(a.heading),fz=Math.cos(a.heading);
      if(a.role==='restocker')a.prop.position.set(a.x+fx*0.52,0.72,a.z+fz*0.52);
      else if(a.cart)a.prop.position.set(a.x+fx*0.85,0,a.z+fz*0.85);
      else a.prop.position.set(a.x+fx*0.42-Math.cos(a.heading)*0.34,0.28,a.z+fz*0.42+Math.sin(a.heading)*0.34);
      a.prop.rotation.y=a.heading;}
  }
  // checkout FX: belt items, scanner flash, bag fill
  TILLS.forEach((tx,ti)=>{
    const fx=scanFx[ti],scanner=scene.getObjectByName('scanner'+ti),
          bag=scene.getObjectByName('bag'+ti),lamp=scene.getObjectByName('lamp'+ti);
    const open=ti<hooks.openTills();
    if(lamp)lamp.material=mat(open?0x2eff7a:0xff4455,0.4);
    if(scanner)scanner.material.emissiveIntensity=fx&&performance.now()-fx.at<260?3.2:0.4;
    if(bag&&fx)bag.scale.y=0.25+0.75*(fx.scanned/Math.max(1,fx.items));
  });
  // stock visuals
  if(promoStack)promoStack.count=hooks.params().promo?Math.round(36*clamp(sim.stock.promo,0,100)/100):0;
  const burst=scene.getObjectByName('burst');
  if(burst){burst.visible=!!hooks.params().promo;
    const s=2.3+Math.sin(now*3)*0.12;burst.scale.set(s,s,1);}
  if(deptStockMesh.produce)deptStockMesh.produce.count=Math.round(420*clamp(sim.stock.produce,0,100)/100);
  if(deptStockMesh.frozen)deptStockMesh.frozen.count=Math.round(90*clamp(sim.stock.frozen,0,100)/100);
  if(deptStockMesh.bakery)deptStockMesh.bakery.count=Math.round(60*clamp(sim.stock.bakery,0,100)/100);
  if(deptStockMesh.drinks)deptStockMesh.drinks.count=Math.round(72*clamp(sim.stock.drinks,0,100)/100);
}

/* ---------- camera, labels, main loop ---------- */
const PRESETS=[
 {name:'Overview',pos:[19,24,29],target:[-1,0,1]},
 {name:'Entrance',pos:[30,13,34],target:[4,0,2]},
 {name:'Checkouts',pos:[-8,10,30],target:[-7,0,8]},
 {name:'Back / Bakery',pos:[-7,23,-35],target:[2,0,-1]},
 {name:'Top-down',pos:[0.1,54,9],target:[0,0,-1]},
];
let presetIdx=0;
function preset(i){
  presetIdx=((i%PRESETS.length)+PRESETS.length)%PRESETS.length;
  const p=PRESETS[presetIdx];
  camTween={t:0,fromP:camera.position.clone(),fromT:controls.target.clone(),
    toP:new THREE.Vector3(...p.pos),toT:new THREE.Vector3(...p.target)};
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
    toP:new THREE.Vector3(t.x,t.y+d*Math.cos(phi),t.z+d*Math.sin(phi)),toT:t};
  return 0;}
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
  const ceilTarget=clamp((phi-1.02)/0.32,0.05,1); // roof only solid at low exterior angles
  ceilingMats.forEach(m=>{m.opacity=lerp(m.opacity,ceilTarget,k);
    m.depthWrite=m.opacity>0.92;});
  if(ceilingGroup)ceilingGroup.visible=ceilingMats.length===0||ceilingMats[0].opacity>0.02;
  if(compassNeedle){const deg=azimuthDeg();
    compassNeedle.style.transform='rotate('+(-deg)+'deg)';
    if(compassText)compassText.textContent=Math.round(deg)+'°';}
}
function projectLabels(stage){
  const r=stage.getBoundingClientRect();
  labelEls.forEach(({el,d})=>{
    if(!labelsOn||(d.id==='promo'&&!hooks.params().promo)){el.style.display='none';return;}
    _v.set(d.x,4.9,d.z).project(camera);
    if(_v.z>1||_v.x<-1.05||_v.x>1.05||_v.y<-1.05||_v.y>1.05){el.style.display='none';return;}
    el.style.display='flex';
    el.style.left=((_v.x*0.5+0.5)*r.width)+'px';
    el.style.top=((-_v.y*0.5+0.5)*r.height)+'px';
    const bar=el.querySelector('i'),val=clamp(sim.stock[d.id]??80,0,100);
    bar.style.width=val+'%';bar.style.background=val>=55?'#0b7a55':val>=28?'#d97706':'#b4232a';
  });
  TILLS.forEach((tx,ti)=>{const el=popPool[ti],fx=scanFx[ti];
    if(!fx||performance.now()-fx.at>1500){el.style.display='none';return;}
    _v.set(tx-0.55,2.3,11.7).project(camera);
    if(_v.z>1){el.style.display='none';return;}
    el.style.display='block';
    el.style.left=((_v.x*0.5+0.5)*r.width)+'px';
    el.style.top=((-_v.y*0.5+0.5)*r.height-(performance.now()-fx.at)/28)+'px';
    el.textContent='€'+fx.price.toFixed(2)+' · '+fx.scanned+'/'+fx.items;});
}
let keyHandler=null,resizeObs=null,labelWrap=null;
function start(canvas,simObj,hooksObj){
  stop();
  sim=simObj;hooks=hooksObj;rng=mulberry(hooks.seed||12345);
  agents=[];violations=0;worstOverlap=0;scanFx={};nextId=1;qualityDropped=false;
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  try{const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
    const gpu=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'';
    if(/swiftshader|software|llvmpipe/i.test(gpu))qualityDropped=true;}catch(e){}
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  buildStore();
  camera=new THREE.PerspectiveCamera(46,16/9,0.1,220);
  camera.position.set(...PRESETS[0].pos);
  controls=new OrbitControls(camera,canvas);
  controls.target.set(...PRESETS[0].target);
  controls.enableDamping=true;controls.dampingFactor=0.07;
  controls.maxPolarAngle=1.45;controls.minPolarAngle=0.05;
  controls.minAzimuthAngle=-Infinity;controls.maxAzimuthAngle=Infinity; // FULL 360°
  controls.minDistance=8;controls.maxDistance=85;
  controls.screenSpacePanning=false;controls.enablePan=true;
  canvas.style.touchAction='none';canvas.tabIndex=0;
  canvas.setAttribute('aria-label','LÉDA 3D live store, full 360 degree orbit. Drag to orbit, scroll to zoom, WASD pan, Q E rotate.');
  const stage=canvas.parentElement;
  labelWrap=makeLabels(stage);
  const resize=()=>{const r=stage.getBoundingClientRect();
    const dpr=Math.min(qualityDropped?1:(window.innerWidth<700?1.4:1.6),window.devicePixelRatio||1);
    renderer.setPixelRatio(dpr);renderer.setSize(Math.max(300,r.width),Math.max(240,r.height),false);
    camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();};
  resize();resizeObs=new ResizeObserver(resize);resizeObs.observe(stage);
  // keyboard: WASD/arrows pan, Q/E rotate, R/F zoom
  const keys=new Set();
  keyHandler=e=>{if(e.type==='keydown')keys.add(e.key.toLowerCase());else keys.delete(e.key.toLowerCase());};
  canvas.addEventListener('keydown',keyHandler);canvas.addEventListener('keyup',keyHandler);
  canvas.addEventListener('pointerdown',()=>canvas.focus());
  // staff + initial customers
  for(let i=0;i<4;i++){const a=spawnAgent('staff','cashier',i,TILLS[i]+1.78,11.2);a.state='staff';}
  for(let i=0;i<3;i++){const a=spawnAgent('staff','restocker',i,-20.5+i*1.2,-10.5);a.state='staff';}
  {const a=spawnAgent('staff','manager',0,0,6.2);a.state='staff';}
  const initial=window.innerWidth<640?12:16;
  for(let i=0;i<initial;i++){
    const d=DEPTS[i%DEPTS.length],s=d.spot();
    const a=spawnAgent('customer',null,0,s.x+(rng()-0.5)*1.2,s.z+(rng()-0.5)*1.2);
    if(inObstacle(a.x,a.z,0.3)){a.x=15.8+rng()*2;a.z=15;}
    a.currentDept=d.id;a.state='shop';a.wait=rng()*2.4;}
  sim.entered=initial;sim.agents=agents;
  clock.last=performance.now();clock.startReal=clock.last;clock.frames=0;clock.fpsAt=clock.last;
  let acc=0;
  const frame=now=>{
    if(!renderer)return;
    raf=requestAnimationFrame(frame);
    const realDt=clamp(now-clock.last,0,1000);const rawDt=clamp(realDt,0,100);clock.last=now;
    clock.frames++;
    if(now-clock.fpsAt>600){clock.fps=Math.round(clock.frames*1000/(now-clock.fpsAt));
      if(!qualityDropped&&now-(clock.startReal||now)>3500&&clock.fps<14){qualityDropped=true;
        if(sunLight)sunLight.castShadow=false;
        renderer.shadowMap.enabled=false;renderer.setPixelRatio(1);
        scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});}
      clock.frames=0;clock.fpsAt=now;
      const chip=document.getElementById('fpsChip');
      if(chip)chip.textContent='FPS '+clock.fps+' · 360° az '+Math.round(azimuthDeg())+'° · viol '+violations+' · WASD/QE';}
    // keyboard camera
    const panSpeed=rawDt*0.02,fwd=new THREE.Vector3();
    camera.getWorldDirection(fwd);fwd.y=0;fwd.normalize();
    const right=new THREE.Vector3().crossVectors(fwd,new THREE.Vector3(0,1,0));
    const move=new THREE.Vector3();
    if(keys.has('w')||keys.has('arrowup'))move.add(fwd);
    if(keys.has('s')||keys.has('arrowdown'))move.sub(fwd);
    if(keys.has('d')||keys.has('arrowright'))move.add(right);
    if(keys.has('a')||keys.has('arrowleft'))move.sub(right);
    if(move.lengthSq()){move.normalize().multiplyScalar(panSpeed);
      controls.target.add(move);camera.position.add(move);
      controls.target.x=clamp(controls.target.x,-24,24);
      controls.target.z=clamp(controls.target.z,-17,17);}
    if(keys.has('q')||keys.has('e')){const ang=(keys.has('q')?1:-1)*rawDt*0.0011;
      const off=camera.position.clone().sub(controls.target);
      off.applyAxisAngle(new THREE.Vector3(0,1,0),ang);
      camera.position.copy(controls.target).add(off);}
    if(keys.has('r')||keys.has('f')){const off=camera.position.clone().sub(controls.target);
      off.multiplyScalar(keys.has('r')?0.985:1.015);
      if(off.length()>8&&off.length()<85)camera.position.copy(controls.target).add(off);}
    if(camTween){camTween.t+=realDt/900;const t=clamp(camTween.t,0,1),
        e=t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
      camera.position.lerpVectors(camTween.fromP,camTween.toP,e);
      controls.target.lerpVectors(camTween.fromT,camTween.toT,e);
      if(t>=1)camTween=null;}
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
    }
    renderer.render(scene,camera);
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
function stop(){
  if(raf)cancelAnimationFrame(raf);raf=null;
  if(resizeObs)resizeObs.disconnect();resizeObs=null;
  if(labelWrap)labelWrap.remove();labelWrap=null;
  if(compassEl)compassEl.remove();compassEl=null;compassNeedle=null;compassText=null;
  if(controls)controls.dispose();controls=null;
  if(renderer){renderer.dispose();renderer=null;}
  scene=null;agents=[];
}
window.FF3D={start,stop,preset,azimuth:azimuthDeg,setAzimuth,resetNorth,presetCount:()=>PRESETS.length,
  presetName:()=>PRESETS[presetIdx].name,
  toggleLabels:()=>{labelsOn=!labelsOn;return labelsOn;},
  metrics:()=>({fps:clock.fps,agents:agents.length,
    customers:agents.filter(a=>!a.staff).length,
    queue:agents.filter(a=>a.state==='queue').length,
    violations,worstOverlap,azimuth:Math.round(azimuthDeg()),wallOpacity:wallSegments.map(s=>Math.round(s.opacity*100)/100),
    inObstacleNow:agents.filter(a=>inObstacle(a.x,a.z,0.3)).length,
    calls:renderer?renderer.info.render.calls:0,tris:renderer?renderer.info.render.triangles:0,variants:new Set(agents.map(a=>a.body.group.children.length+'/'+a.speed.toFixed(2))).size})};
