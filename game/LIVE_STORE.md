# Live Store: what it models

From the landing page choose **Live Store**. Use prices, promotion, open
checkouts and restockers to compare queueing, shelf availability and sales
in one simulated store. These are synthetic shoppers and transactions,
not measured store footfall or a causal field experiment.

## Person, carrier and goods

- Each shopper cart/basket and staff crate belongs to one character in the
  3D hierarchy. Turning, moving, stopping and removing the character also
  moves or removes its prop. Parked carts at the entrance are separate,
  grounded fixtures and are empty.
- A hand basket follows the posed right wrist. A trolley stays on the floor
  while hands are aimed at the handle; a stocked crate uses side holds.
  The photo fallback has no poseable hands and does not render these
  character props while a 3D rig is unavailable.
- The small product models are a visual sample (up to six). Their colours
  represent the selected department, not actual SKU packages. Shopper
  cargo appears after a successful pick, leaves the basket as items scan,
  and is cleared on payment, queue abandonment or shopper reuse. Staff
  crates appear after collection and lose their contents while the shelf is
  refilled; ending or cancelling that job also removes the crate from view.
  The visuals do not book purchases or change the replenishment quantities.
- The role and prop lifecycle is in `store3d.js`; `brain.js` calculates
  shopping and movement rules, including a conservative prop footprint.
  The deployed entry point runs `game/store3d.bundle.js`, not the legacy
  file in the repo root.

## Repeat the checks

After unpacking assets as described in the root README, serve the
`game/` directory and run:

```sh
node --test game/tests/*.test.mjs
PLAYWRIGHT_CORE_PATH=/path/to/playwright-core CHROMIUM_PATH=/path/to/chromium \
  node game/tests/live-store-carry-browser.mjs
```

The browser check opens the real 3D sandbox and separately denies character
assets to exercise the photo fallback. It also checks a repeatable warehouse
pickup, item visibility and cancelling a restocker's assignment. To rebuild
the checked-in browser bundle, run `esbuild game/store3d.js --bundle --minify
--format=iife --outfile=game/store3d.bundle.js` from the repo root.

Compressed character and checkout meshes are decoded in a dedicated,
same-origin worker, with WebAssembly compilation allowed only on the worker
response. The main page's script policy is unchanged. The worker cannot make
network requests or load additional scripts. Rebuild the static worker with
`esbuild game/meshopt-worker-src.mjs --bundle --minify --format=iife
--outfile=game/meshopt-worker.js` when changing the decoder.
Embedded WebP textures are decoded from existing GLB bytes as image
bitmaps. This does not require allowing data or blob URLs in the page
Content Security Policy. Browsers without the required WebGL/bitmap support
keep the existing fallback.
