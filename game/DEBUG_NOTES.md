# Fresh Forecast regression rounds

## Round 1: repeated store visits and working controls

- The 2D fallback used to leave resize callbacks behind when navigating away; resizing after leaving the view raised a JavaScript exception. Its camera control also offered five slots for three views, and the fallback banner intercepted camera taps on narrow screens. The callback and controls now belong to the active view, with a bounded 2D camera list.
- A temporary 3D load failure no longer reloads the whole app or sends the user to the landing page. Retry restarts the viewed simulation with its current control settings and speed. It is not a migration of the 2D scene's in-progress agent state.
- The Live Store's shared price control displays the full model-supported range, keeping its thumb, displayed value and catalogue preference consistent. The button for the three-day pilot starts that mode rather than the short demo.
- The 2D store does not record a sale for an empty basket, or charge for extra units the shopper did not pick. The fallback's shelf, queue and sales metrics are simplified simulation outputs, not the same individual trips as the 3D simulation.
- Catalogue updates preserve the open methodology panel and the keyboard path during search, edits, reset and navigation. Changing prices updates price sorting too.
- In 3D, walkers blend to a planted stance on stopping instead of freezing mid-stride. The rig's floor offset is preserved and carts remain grounded. The checkout uses the value actually picked rather than raising small baskets to €1.50.
- The stricter carried-footprint/queue geometry is not included in this round; it needs separate normal-route checkout verification.

## Round 2: 3D checkout closure and trolley traffic

- Before: changing Cashiers from 2 to 1 could freeze a transaction at the second till indefinitely, including a customer with products already scanned. Now a staffed checkout in progress finishes its basket, while waiting customers join an open till without losing their basket or accumulated wait. A till closed to new customers can still finish its last transaction; an absent cashier never scans or books a sale.
- A queue has 13 marked locations with clearance for the customer and trolley. If all open queues are full, the shopper leaves without payment rather than occupying a point inside a fixture. The simulation records the abandoned basket and lost units; it does not pretend the goods were paid for or instantly restocked.
- Collision recovery checks the complete shopper and prop footprint rather than the carrier alone. It tries the previous valid position before moving the pair out of a fixture.
- The 3D arrival/recycle target no longer applies the traffic slider twice. It uses the app's already scaled target with the existing reputation adjustment; this is a concurrent shopper target, not a measured visits-per-hour rate.
- Browser regressions drive the real staffing control during scanning and during payment (two purchases, €47.10 total); a separately seeded line gives 13 legal slots and 3 unpaid departures. The natural cart approach test starts from an existing shop-floor position, uses the real path and records no sale before the third scan. Browser checks use software WebGL; the 2D fallback has its own checkout mechanics.

## Round 3: 2D checkout and restored landing

- The illustrated landing from before the localization redesign is back: blue application banner, Fresh Forecast wordmark, isometric shop, yellow actions, signal cards, and tool shortcuts. The small-screen layout puts the illustration after the main actions and before optional controls. The language switch, current demo links and independent/synthetic data notice remain.
- The 2D fallback used to book a paid order without a cashier. It now scans and charges only when the cashier is at the counter, pauses if they leave, and lets the last active order finish when a lane closes. Unserved customers move to an open lane with their priced basket. Each lane uses six distinct slots; full lanes record refused baskets as lost units, not sales.
- The fallback uses the actual number of picks, including a one-item basket, rather than adding two placeholders back into the price. It remains a simplified reference, not the SKU-level 3D model.

## 3D checkout visuals: scanning, closing and reuse

- The GLB cashier previously skipped scan posing entirely. The working cashier now performs a short reach using their rig's actual arm lengths while the register scans, and returns to their previous animation/stance when scanning ends. Props and feet retain their existing placement.
- The active till's visible products now come from unscanned basket quantities rather than a repeating decorative loop that emitted false scanner flashes. The display, bag, belt and scanner clear together after payment; a closed lane that is finishing a transaction has its own amber state.
- Register flashes and screen amounts use known picked item prices and their running total, with live EUR formatting for the selected locale. The paid ledger remains unchanged and is still booked once after all scans and the payment delay.
- Browser checks use actual GLB staff in software WebGL. Shoppers are positioned at the counter for the test so it isolates visuals, payment and reuse. Normal cart navigation is checked separately.

### Live Store camera input lifecycle, 20261222-debug5
In actual WebGL the camera kept rotating when Q was released after focus moved off the canvas. Camera keys now clear on loss of focus or page visibility; window keyup does not swallow keystrokes outside the canvas. Canvas focus does not scroll the page; keyboard and pointer listeners are removed on teardown. Touch pinch counts only touch pointers; mixed mouse/touch input no longer throws in the camera controls. Pinch rebases when the number of fingers changes, and clears on capture loss or cancellation. Browser coverage uses Chromium software WebGL and emulated touch, not a physical phone GPU.

### Live Store session lifecycle (debug6)
- Actual Chromium software WebGL reproduced two issues: completing a pilot day on the render tick synchronously removed the renderer, then the old tick tried to call `render` on null; pressing S with camera focus both panned and invoked the app's Security shortcut, unexpectedly closing the store.
- The active render callback now checks ownership before drawing after the tick callback. The global app shortcuts respect the focused control's cancellation, so S outside the canvas still opens Security.
- `tests/live-store-lifecycle-browser.mjs` advances the real rendering callback over the simulation boundary, validates that the dashboard result is created once, and checks focused S, normal app S and clean 3D re-entry at desktop and mobile widths. Software rendering and emulated viewport only.

### Live Store re-entry isolation (debug7)
A regular seeded 40-second desktop run accumulated one deadlock, one yield and 19 department reroutes. A new visit incorrectly reported those old events and kept the previous Entrance preset, collision debug overlay and hidden labels even though the new controls looked reset. Each new engine instance now starts with independent congestion counters, an empty crowd grid and fresh crowd-refresh time, cleared camera tween/preset, default label/debug visibility and fresh FPS bookkeeping. Cached asset templates are unaffected. The browser test verifies separation from the previous run even after advancing the new run.

### Live Store open baskets and catalogue artwork (basket1)
Both store modes record each accepted pick, then display the current total of unpaid baskets (including scanned but not yet paid). Checkout/abandon clears the basket; paid revenue remains separate. Live Store is an indefinite EUR simulation with department-level stock/price decisions. Catalogue images identify representative products from each department, not actual SKU inventory or that SKU's HUF catalogue price. The independent HUF forecast card comes from the current pilot plan’s expected-demand evaluator (not a seeded realized sales result), covering only the 12 modelled products; sandbox live prices/traffic do not feed it. In 3D only six representative packages fit in the rendered prop (latest six while shopping, remaining first six while scanning); the exact count/value and accessible list represent all picked units. Each accepted pick travels from a shelf-facing reach to a cargo slot; the free hand follows while the other keeps the grip. The 2D reference draws the same packshots at the carrier and locks the modeled unit price when picked. All former order card SVG icons for modelled products are replaced by the catalogue image paths.
