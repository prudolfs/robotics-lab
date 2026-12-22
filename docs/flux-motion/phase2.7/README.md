# Phase 2.7 review

Watch the [25.6-second half-speed review](motion.mp4) in Phone view. The first four kickflips show under-rotation at 0:00, a catch and kick-away at 0:03, a [sideways shoulder flip](shoulder-flip.mp4) at 0:06 and a [backward crash](back-crash.mp4) at 0:10.6. The remaining four show clean takes. The [capture log](motion.json) records the source frames and attempts.

| Start | Setup and pop frame | Pop end in travel direction | Regular pop foot | Regular flick foot |
| --- | --- | --- | --- | --- |
| 0:13.6 | [Normal](normal-pop.png) | Trailing tail | Right | Left |
| 0:16.6 | [Nollie](nollie-pop.png) | Leading nose | Left | Right |
| 0:19.6 | [Fakie](fakie-pop.png) | Leading tail, rolling backward | Right | Left |
| 0:22.6 | [Switch](switch-pop.png) | Trailing tail | Left | Right |

Goofy reverses the foot assignments. Select **Ollie** to isolate the slide and leveling motion. Step through frames 86–96 to compare the pop and slide with a kickflip’s toe flick or a heelflip’s heel flick. On a clean kickflip the feet catch the deck at frame 139 and the wheels touch down at 156. See the [full take and replay](kickflip.mp4).

Set **Success chance** to 0% and use **New take** to sample failures. Replay preserves the sampled bail. Plain ollies can end in a kick-away, a shoulder flip or a crash.

To go straight to the flip, start a fresh session with Kickflip, set the chance to 0% and advance to Take 04. **Flip** shows both feet overhead as the skater turns sideways over the leading shoulder, **Feet down** shows the crouched plant and **Recover** shows the skater back on his feet. The skater rotates 360° sideways over the leading shoulder. The separate clip plays once at normal speed and again at half speed. The flip uses a wider lens and lasts 2.8 seconds. Other takes last 2 seconds.

For the backward crash, keep the same settings through Take 07. The **Hands** marker at frame 188 shows the palms braking the fall. At **Bail** (197) the seat meets the floor. At **Elbows** (209) the forearms take the weight. The [crash clip](back-crash.mp4) shows both normal and half speed. The geometry test checks floor clearance on the exported model in all eight stance and setup combinations.

## Checking the fit

The [camera angle sheet](angles.png) shows Goofy / Normal in Phone view. The top row shows approach and crouch at 128°. The bottom row shows the supported fall at 45° and 60°. The head pivots at the base of the skull, the trouser hems turn over the shoes, and the seat flattens under load. At impact and during the elbow brace, the test checks that points on the main trouser fabric within 4 mm of the floor span at least 16 cm across and 9 cm front to back.

## Framing and models

In the [right panel](workbench.png), **Lane** moves the line 42 cm either side of center. Left and Right stay fixed relative to the garage. **Tripod angle** orbits the trick zone in the selected lane at a radius of 3.08 m. Try 180° for the back view. The stand and preview move together even on a paused frame.

The [graphite tripod](tripod.png) has telescoping legs, bronze lock rings, rubber feet and a tilt head. The clamp holds an iPhone-style device in landscape orientation. The [main rear lens](lenses.png) sits at the camera origin. The [mounted screen](display.png) shares the Phone feed. This close-up uses a temporary inspection camera in the running garage. In Wide view, the renderer draws the feed when the display faces the viewer.

The [trouser close-ups](trousers.png) show the curved rear patch pockets, twin seam, tan label and looped waist tape. In a [deep crouch](crouch.png), the inseam moves forward between the thighs and the rear pockets spread with the fabric. The small woven marks and label are simplified from the reference photos. The [skater](skater.png) has tapered sleeves, a folded hood, a trouser crotch lowered by 5 cm, articulated hems, longer curls and individual beard hairs. The [board](board.png) has longer raised ends, inset trucks and worn surfaces. Both use procedural geometry and shading. The [phone still](phone.png) shows the result at playback scale.

## Local checks

- Rebuild assets with `pnpm assets:flux` after saving any manual Blender edits separately. Open the workbench with `pnpm dev:flux`.
- Run `pnpm test:flux` and `pnpm test:e2e:flux`. Motion checks cover 72 trick, setup and stance combinations at 120 Hz. They check contact anchors and wheel clearance. Cloth and shoe surfaces can still intersect in extreme poses.
- Run `pnpm promo:flux` for the standard clip and `pnpm -C apps/flux-motion promo --motion` for the half-speed review.
- Run `pnpm -C apps/flux-motion capture --compare` for the [camera checks and timings](checks/results.json). The local WebGPU run measured a median frame interval of 16.7 ms with either one or two views. Phone is a virtual camera rendered on the same machine.

[Kickflip and heelflip setups](footwork.png) appear side by side. For kickflips, varial kickflips, hardflips and 360 flips, the flicking foot angles toward the working end with the heel over the edge. Nollies move that setup to the rear foot.
