# Fresh Forecast regression rounds

## Round 1: repeated store visits and working controls

- The 2D fallback used to leave resize callbacks behind when navigating away; resizing after leaving the view raised a JavaScript exception. Its camera control also offered five slots for three views, and the fallback banner intercepted camera taps on narrow screens. The callback and controls now belong to the active view, with a bounded 2D camera list.
- A temporary 3D load failure no longer reloads the whole app or sends the user to the landing page. Retry restarts the viewed simulation with its current control settings and speed. It is not a migration of the 2D scene's in-progress agent state.
- The Live Store's shared price control displays the full model-supported range, keeping its thumb, displayed value and catalogue preference consistent. The button for the three-day pilot starts that mode rather than the short demo.
- The 2D store does not record a sale for an empty basket, or charge for extra units the shopper did not pick. The fallback's shelf, queue and sales metrics are simplified simulation outputs, not the same individual trips as the 3D simulation.
- Catalogue updates preserve the open methodology panel and the keyboard path during search, edits, reset and navigation. Changing prices updates price sorting too.
- In 3D, walkers blend to a planted stance on stopping instead of freezing mid-stride. The rig's floor offset is preserved and carts remain grounded. The checkout uses the value actually picked rather than raising small baskets to €1.50.
- The stricter carried-footprint/queue geometry is not included in this round; it needs separate normal-route checkout verification.
