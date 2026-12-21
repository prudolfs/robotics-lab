# Phase 0 · Garage camera study

The [Blender blockout](garage.blend) contains the static set and both fixed cameras. The [browser proxy](../../../apps/flux-motion/src/motion.ts) alternates two-second clean and bail takes. Both passes use one pose per frame. The wide view goes to the canvas and the phone view goes to a multisampled sRGB target for PNG readback.

| Simulation | Wide · 1280 × 720 | Phone · 960 × 540 |
| --- | --- | --- |
| Pop · 750 ms | ![Tail down and nose rising](pop-wide.png) | ![Shoes following the pitched deck](pop-phone.png) |
| Flip · 975 ms | ![Inverted board over the lane](flip-wide.png) | ![Yellow underside and wheels facing up](flip-phone.png) |
| Catch · 1160 ms | ![Board level beneath both feet](catch-wide.png) | ![Shoes back on the grip](catch-phone.png) |
| Land · 1400 ms | ![Skater over the trucks](land-wide.png) | ![Knees bent over the rolling board](land-phone.png) |
| Bail · 1400 ms | ![Board rolling clear](bail-wide.png) | ![Step toward the phone](bail-phone.png) |

The first wide angle put a column in front of the pop. Moving inside the row cleared the lane and kept the tripod visible. The phone's 51° field of view leaves space for the cap at peak height and the near shoe on the step-off. The proxy uses simple limb segments and approximate contacts. The bail separates before the catch and ends in a planted stance.

## Set coordinates

One unit equals one metre. Blender (X, Y, Z) maps to browser (X, Z, −Y). Travel follows +X with the deck centred on Z = 0. Amber marks at X = −2, 0 and 2 bracket the approach, trick and exit at Z = ±1. The deck is 0.81 × 0.22 m. Its centre sits 0.09 m above the floor at rest.

| GLB camera | Position in metres | Look target | Vertical FOV |
| --- | --- | --- | --- |
| Wide | (4.1, 2.62, 4.52) | (0, 0.76, 0.68) | 41° |
| Lens | (0, 1.055, 3.08) | (0, 0.94, 0) | 51° |

## Renderer evidence

[Production capture results](results.json) from Chrome 159 on Apple Metal 3. Three 0.185.1, Fiber 10.0.0-alpha.5 and Drei 11.0.0-alpha.7 use their WebGPU entries. The app checks the backend after initialization. The capture checks for a hardware adapter and verifies the unavailable message and absence of a canvas with navigator.gpu hidden. The floor uses two scales of world-space TSL noise.

| Passes | Mean frame interval | p95 interval | Median CPU submission | p95 submission |
| --- | ---: | ---: | ---: | ---: |
| Wide | 16.67 ms | 16.7 ms | 1.9 ms | 2.6 ms |
| Wide + phone | 16.67 ms | 16.8 ms | 2.2 ms | 3.0 ms |

Each run drops 30 warmup frames and samples 180 animated frames at DPR 1 without readback. CPU submission measures time around render calls. GPU execution can continue asynchronously. Both runs held 60 Hz. Start with 960 × 540 every frame for this proxy and remeasure with final assets.

## Reproduce locally

From the repository root after pnpm install, run `pnpm -C apps/flux-motion dev` for the wide animation or `pnpm -C apps/flux-motion capture` to build, start a temporary loopback preview and refresh the paired stills and timings in Chrome.

To regenerate the [GLB](../../../apps/flux-motion/public/garage.glb) and replace the blockout, run `blender -b --python-exit-code 1 -P scripts/flux-motion/build.py` with Blender 5.3.1. The optional `python3 scripts/flux-motion/mcp.py` inspects the saved library through Blender MCP without loading it into the open scene.
