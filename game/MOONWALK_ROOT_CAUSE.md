# Moonwalk root-cause analysis (people billboards)

Scope: `store3d.js` people code (L232–292, L1026–1102), `brain.js`
`sweptMove/separateAgents/resolvePolygons`, `tests/people-direction.test.mjs`,
all 12 atlases `assets/sprites/people/photo-{0..11}.png` (1024×960, 4 cols ×
3 rows of 256×320). Evidence crops in `screenshots/atlases-{0-3,4-7,8-11}.png`,
`screenshots/side-0-2.png`, `screenshots/side-9-11.png`. No code was edited.

## Verdict — three stacked causes, none of them the sign math

The direction **signs are correct** (see §4). László sees moonwalking because
(1) the row-selection thresholds almost never pick the side row in the default
camera, so front/back sprites slide sideways; (2) the atlas frames are not a
gait cycle — every frame has the same lead leg, so legs never step through;
(3) one atlas (photo-10) faces the opposite way and is malformed. Secondary:
stride/row are driven by smoothed velocity, not actual displacement, so
collision/separation pushes slide without stepping.

## 1. PRIMARY: row thresholds — side row is nearly unreachable (store3d.js:241–248)

```js
const hi=prevRow===0?0.32:0.48, lo=prevRow===1?-0.32:-0.48;
if(cos>hi)return{row:0,mirror:1};
if(cos<lo)return{row:1,mirror:1};
return{row:2,mirror:sin>0?-1:1};
```

Side row requires |cos(rel)| ≤ 0.48, i.e. rel ∈ [61.3°, 118.7°] (and mirror
band) — only 32% of headings. With hysteresis, a front-row walker stays front
until rel > 71.3°. The correct 3-row quantisation boundary is 45°/135°
(cos = 0.707): front = mostly toward camera, side = mostly lateral.

Default camera preset (L1190: pos [19,13.5,25], target [-2,0,-1]) gives
camA ≈ 37.2° at the origin. Aisles are axis-aligned, so the four real walking
headings map to:

| heading | rel | cos (toward) | sin (screen-right) | row now | correct row |
|---|---|---|---|---|---|
| +z (0°)   | −37.2°  | +0.796 | −0.605 | front | front |
| +x (90°)  | +52.8°  | +0.605 | +0.796 | **front** | **side, mirror −1** |
| −z (180°) | +142.8° | −0.796 | +0.605 | back | back |
| −x (270°) | −127.2° | −0.605 | −0.796 | **back** | **side, mirror +1** |

So in the default view **no axis-aligned walker ever gets the side profile**;
half of them show a front/back sprite while 80% of their velocity is
screen-lateral. A front-facing person translating sideways with near-static
legs (§2) is exactly the reported moonwalk/glide. This also holds for most
orbit angles, not just the preset.

## 2. PRIMARY: atlas frames are not gait phases — same lead leg in every frame

Visual inspection of all 12 atlases (evidence crops) + alpha metrics
(foot band y285–312, leg band y230–285 per 256×320 cell):

- Rows are as assumed for photo-0..9 and photo-11: row0 front, row1 back,
  row2 side profile **facing left**. (photo-4/5 are recolour duplicates of
  photo-0/1 — identical metrics.)
- **Every side frame is the same wide "contact" pose with the same lead leg
  forward** (leg reaching toward facing direction, other leg trailing toe-off).
  Side foot span is 145–188 px in all 48 side cells except photo-1/5 c1
  (86 px, the only true "passing" pose in the whole set). There is **no
  opposite-lead contact frame and (except 1/5) no passing frame** in any row.
  Front/back rows likewise keep the same leg down/forward in c0–c3
  (foot span ~20–40 px, near-identical centroids).
- Therefore `WALK_SEQ=[0,1,2,3,2,1]` (L249) cannot produce stepping at any
  permutation: it cycles four near-duplicates of one pose; ping-pong makes
  leg spread open→close→open (scissoring in place) while the body translates.
  Planted foot never swaps ⇒ glide/moonwalk even when the row is right.
- No code-only reorder fixes this. Mirroring cannot synthesise the missing
  side pose (mirroring a left-facing left-lead pose yields a right-facing
  right-lead pose). Front/back opposite lead *could* be faked by mirroring
  (facing unchanged, bag side swaps), side cannot.

### photo-10 is malformed and reversed (1 of 10 shopper atlases)

- Row2 (side) faces **right**, opposite to all other atlases
  (`screenshots/side-9-11.png`, middle strip). With the current mirror rule it
  walks backwards in side view, always.
- Row0/row1 c2,c3 are not front/back at all — they are side/three-quarter
  stride poses (alpha width 154/133 px vs 105/107 for c0/c1; foot span
  44–198 px). So half the time a photo-10 shopper in front/back row shows a
  sideways body.
- Fix: exclude 10 from `SHOPPER_IDX` (L240) until regenerated, or rebuild it.
  A per-atlas `sideFacing` flag alone is insufficient because of c2/c3.

## 3. SECONDARY: stride/row driven by velocity, not actual displacement

- Row: `viewHeading=atan2(a.vx,a.vz)` (L279) — better than smoothed heading,
  but `a.vx/vz` is the *desired* velocity (lerp τ=200 ms, L1043–1044), while
  actual position is then changed by `sweptMove`+`resolvePolygons` (brain.js
  L141–152, incl. a trapped-agent relocate teleport of up to 4 m) and
  `separateAgents` (brain.js L183–219, 24 iterations of positional pushes).
  None of that displacement updates row, stride, or `a.moving` (computed
  L1048, *before* separation). In crowds/queues people are pushed
  sideways/backwards with frozen legs — literal sliding.
- Stride: `a.stride += sp*dt*3.4` (L1070), frame `floor(stride/0.85)%6`
  (L283) ⇒ frame every 0.25 m, full ping-pong 1.5 m, 4.8 fps at 1.2 m/s.
  The distance scaling itself is sane (≈0.75 m/step if it were a 2-step
  cycle), but it advances only while `a.moving` (sp>0.14) and only from
  velocity magnitude — pushes don't step, and below 0.14 m/s the sprite snaps
  to smoothed `a.heading`/idle frame while still sliding.
- Bob `|sin(stride)|` (L287) has period π/3.4 = 0.92 m ⇒ 1.62 bobs per
  1.5 m frame cycle, phase-unlocked from frame boundaries. Minor desync.
- Heading smoothing (`dt*7`, L1069) no longer affects the billboard row, but
  still drives cart/basket placement (L1076–1080) and `visualCircles`
  (brain.js L164–171), so props lag/swing in turns. Not a moonwalk cause.

## 4. What is correct — do not "fix" the signs

Derivation (heading h: forward=(sin h, cos h); camA: to-camera=(sin camA,
cos camA); rel=h−camA): cos(rel)=forward·toCamera (>0 toward ⇒ front row ✓);
screen-right=(cos camA, −sin camA), forward·right=sin(rel) (>0 moving
screen-right ⇒ profile must face right ⇒ mirror=−1 for left-facing profile ✓).
Billboard `rotation.y=camA` (L276) maps texture +u to screen-right (no flip);
mirror via `repeat.x=−0.25, offset.x=(frame+1)*0.25` (L284–285) is correct.
`offset.y=(2−row)/3` (L286) is correct under THREE's default `flipY=true`
(row0=top of image). Recommend setting `tex.flipY=true` explicitly in
`photoTex` (L230) so this never silently inverts.

## 5. Why the test passes anyway (tests/people-direction.test.mjs)

1. It **copies** `peopleView` instead of importing it — drift-proof against
   nothing; it tests its own copy.
2. Sign-only assertions at rel = multiples of 45° (cos ∈ {0, ±0.707, ±1}):
   rel=45° "passes" as front although lateral == toward. The failing real
   cases (rel=52.8°, −127.2°) are never sampled; boundary/dominance is
   untested.
3. `prevRow` is always `undefined` — the 0.32 hysteresis band is untested.
4. Ground truth is assumed, not measured: profile-faces-left is baked into
   `faceRight=-v.mirror`, so photo-10's right-facing side row and its broken
   front/back c2/c3 cannot fail it. No frame-phase/lead-leg, UV/flipY,
   displacement-vs-velocity, or stride checks exist.

## 6. Corrected spec — precise changes needed (not applied)

### A. Row mapping (store3d.js:241–248) — code-only, biggest win
```js
function peopleView(rel,prevRow){
  const cos=Math.cos(rel),sin=Math.sin(rel);
  const hi=prevRow===0?0.62:0.72, lo=prevRow===1?-0.62:-0.72; // ~45° boundary ± hysteresis
  if(cos>hi)return{row:0,mirror:1};
  if(cos<lo)return{row:1,mirror:1};
  return{row:2,mirror:sin>0?-1:1};
}
```
(Enter front at rel<43.9°, leave at rel>51.7°; symmetric for back.)
Ideal long-term: 8-direction rows (add 3/4 front/back) — 3 rows will always
quantise diagonals coarsely.

### B. Atlases — regeneration required for real stepping
- Remove `10` from `SHOPPER_IDX` now; regenerate photo-10 (or replace).
- Regenerate all atlases with explicit gait phases per row:
  c0 = left-lead contact, c1 = passing (legs together, left support),
  c2 = right-lead contact, c3 = passing (right support); side row facing
  left in every atlas. QA gate per cell: side foot span contact >140 px,
  passing <100 px, lead leg alternates c0 vs c2.
- Then replace ping-pong with a true loop:
  `const WALK_SEQ=[0,1,2,3]; frame=WALK_SEQ[Math.floor(a.phase*4)%4];`
  Interim (current assets): no sequence fixes stepping; A+C only remove the
  sideways-slide and backwards cases. Do not claim otherwise.

### C. Displacement-driven stride/row (store3d.js stepAgents + updatePhotoPerson)
- Snapshot `a.px=a.x,a.pz=a.z` before steering; after separation compute
  `dx=a.x-a.px, dz=a.z-a.pz, dist=hypot(dx,dz)`.
- `a.phase += Math.min(dist,0.5)/1.4;` (1.4 m gait cycle = 2×0.7 m steps;
  cap excludes relocate teleports). Frame from phase as in B;
  bob `Math.abs(Math.sin(a.phase*Math.PI*2))*0.035` (2 bobs/cycle, locked).
- Row heading: use displacement direction when `dist/dt>0.14`, circularly
  smoothed with α=1−exp(−dt*10) to suppress per-frame jitter; fall back to
  velocity direction, then heading only when truly stopped (sp<0.03).
- Set `a.heading=viewHeading` while moving (or α=dt*12) so cart/basket and
  visualCircles stop lagging.

### D. Tests
- Move `peopleView` to `brain.js`, import it in both store3d and the test.
- Add dominance cases: rel=52.8°⇒side/mirror−1, rel=−127.2°⇒side/mirror+1,
  rel=−37.2°⇒front, rel=142.8°⇒back; sweep rel in 1° steps asserting
  |sin|>|cos| ⇒ side (outside hysteresis band); test prevRow hysteresis.
- Add atlas manifest test: per-index measured `sideFacing`, row labels, and
  (after regeneration) lead-leg/foot-span per frame; photo-10 must fail today.
- Add displacement test: agent pushed by separation steps (phase advances,
  row follows push direction).
