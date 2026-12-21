// People billboard direction mapping: 8 headings x 8 camera azimuths.
// Atlas rows: 0 front, 1 back, 2 side profile facing LEFT.
// rel=heading-camAzimuth; cos(rel)=toward-camera, sin(rel)=screen-right.
function peopleView(rel, prevRow) {
  const cos = Math.cos(rel), sin = Math.sin(rel);
  const hi = prevRow === 0 ? 0.62 : 0.72, lo = prevRow === 1 ? -0.62 : -0.72;
  if (cos > hi) return { row: 0, mirror: 1 };
  if (cos < lo) return { row: 1, mirror: 1 };
  return { row: 2, mirror: sin > 0 ? -1 : 1 };
}
let fail = 0, total = 0;
for (let hi = 0; hi < 8; hi++) for (let ai = 0; ai < 8; ai++) {
  const rel = (hi - ai) * Math.PI / 4, v = peopleView(rel, undefined);
  const toward = Math.cos(rel), right = Math.sin(rel); total++;
  const faceToward = v.row === 0 ? 1 : v.row === 1 ? -1 : 0;
  const faceRight = v.row === 2 ? -v.mirror : 0; // profile faces left, mirror flips
  if (faceToward !== 0 && Math.sign(faceToward) !== Math.sign(toward)) fail++;
  if (v.row === 2 && Math.sign(faceRight) !== Math.sign(right)) fail++;
}
// Neon dominance cases: lateral-dominant headings must be side profile
for(const [deg,row,mirror] of [[52.8,2,-1],[-127.2,2,1],[-37.2,0,1],[142.8,1,1]]){
  total++;const v=peopleView(deg*Math.PI/180,undefined);
  if(v.row!==row||v.mirror!==mirror)fail++;}
console.log(`people-direction: ${total - fail}/${total} OK`);
if (fail) process.exit(1);
