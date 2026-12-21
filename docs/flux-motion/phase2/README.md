# Phase 2 · Garage session

[Watch the kickflip](kickflip.mp4) · [Wide workbench](workbench.png) · [Clean phone still](phone.png) · [Capture settings](capture.json)

The garage view follows the full two-second attempt. The phone replays the same take, with frames 84–167 at quarter speed. The clip is silent H.264, 1600 × 900, 30 fps, 6.1 seconds. Both stills show frame 117. The intended social crop is landscape. The composited clip has no interface, system overlays or real camera footage.

[Skater close-up](skater.png) · [Baker deck](board.png) · [Low-top side view](shoe.png)

The current wardrobe combines a dark cap, an oversized woodland floral zip jacket, wide olive trousers with folds over the shoes and brown suede low-tops with gum soles. The [wardrobe generator](../../../scripts/flux-motion/wardrobe.py) builds the fabric print, curved white side panels, perforations and stitching. The swatch is embedded in the skater GLB. The three close-ups show the model in neutral lighting and are separate from the promo capture.

## Local playback and capture

Run `pnpm dev:flux` from the workspace root with a WebGPU browser. The trick menu groups fundamentals and combinations. BS and FS describe backside and frontside scoops. Choose **New take** to apply draft settings. In clean view use **W** for wide, **P** for phone, **R** to replay, and Escape or a tap to return.

| Command | Output |
| --- | --- |
| `pnpm assets:flux` | Rebuilds the [Blender source](../../../assets/flux-motion/session.blend), [manifest](../../../assets/flux-motion/manifest.json) and two GLBs. Save manual edits separately before regenerating. |
| `pnpm test:flux` | Runs the simulation, fixture and contact checks. |
| `pnpm test:e2e:flux` | Builds the app and checks playback, menus, clean views, routing and capability handling in Chrome. |
| `pnpm review:flux` | Builds the app and renders eight contact sheets in the ignored `.temp/flux-motion/matrix/` folder. |
| `pnpm promo:flux` | Builds the app and writes the latest capture to [Phase 2.5](../phase2.5/README.md). The Phase 2 files here are archived. |

The browser uses the checked-in GLBs without Blender or a model service. The Blender generator uses Blender 5.3.1 in a separate background process. The optional `python3 scripts/flux-motion/mcp.py` inspects the saved library through the running Blender MCP socket.

## Motion review

The [eight profiles](../../../apps/flux-motion/src/tricks.ts) drive independent deck roll, scoop, pitch and catch time. The [stance convention](../phase1/README.md#foot-roles) still applies. The pop shove-it uses a guide foot. The hardflip and inward heelflip have steeper deck paths. The 360 flip has a full backside rotation. The rig bends the weighted trouser meshes at the knees and uses separate articulated sleeve, cuff, head and shoe controls. The jacket hem gathers as the knees rise. Wheel spin follows travel.

Reviewed all eight profiles in regular and goofy with normal, nollie, switch and fakie setups. Each contact sheet has eight rows in that order, regular first. The six columns show pop, rotation, catch, landing, step-off and separation. The review led to earlier leveling on scoops, extra guide-foot clearance and delayed foot descent on bails. The [tests](../../../apps/flux-motion/src/motion.test.ts) sample all 241 frames of each outcome for all 64 pairings. They check wheel clearance, sole anchors, catch and floor contacts. They do not test every vertex for collisions. Motion is authored for visual replay.

## Asset and crop review

The set, bay markings, rider, clothing, trucks and phone stand use procedural geometry. The [red Baker graphic](../../../scripts/flux-motion/deck_print.py) is redrawn from a supplied reference for local use. Review the branded artwork before public release. The two GLBs contain embedded data and no linked textures. The garage and wardrobe reference photos are excluded from the assets and captures. The public fixtures contain synthetic settings, seeds, revisions, outcomes and event times. The capture uses the first [landing fixture](../../../apps/flux-motion/src/fixtures/land.json). No private project files, training material or recordings are required.

The wide shot keeps the tripod and approach in frame. In the phone shot the cap clears the upper edge at peak height and the shoes stay visible against the floor through landing. Review the local outputs before publishing or starting the coach experiment.
