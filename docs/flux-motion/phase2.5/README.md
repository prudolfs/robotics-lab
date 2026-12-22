# Phase 2.5 · Skater and skateboard

[Watch the kickflip](kickflip.mp4) · [Full-size Phone still](phone.png) · [Wide workbench](workbench.png) · [Skater close-up](skater.png) · [Baker deck](board.png)

The replay opens with a full-speed Wide take. The Phone camera repeats it at quarter speed through frames 84–167. The [capture](capture.json) runs 6.1 seconds at 1600 × 900 and 30 fps. The two close-ups use neutral lighting to show the model details.

| Phase 2 | Phase 2.5 |
| --- | --- |
| ![Original Phone flip](before/flip-phone.png) | ![Updated Phone flip](after/flip-phone.png) |

The rider turns his gaze toward the deck as he rises. The shoulders and wrists move independently, and the jacket gathers above the thighs. The updated face uses a contoured mesh with a shaded beard. The cap, woodland print, olive trousers and brown suede Rowleys follow the original references.

The board has curved kicks, a thinner layered edge, grain on the grip, scratches on the Baker graphic, rounded wheels and recessed bearings. Each wheel casts a small contact shadow that fades as it leaves the floor. The board pivot, wheel centers, grip height, camera framing and garage asset are unchanged.

## Matching stills

Both runs use the regular, normal kickflip on the center lane with the side-on tripod. The probe samples the [landing](../../../apps/flux-motion/src/fixtures/land.json) and [bail](../../../apps/flux-motion/src/fixtures/bail.json) settings at 120 Hz. Phone frames are 960 × 540 and Wide frames are 1280 × 720.

| Moment | Frame | Phase 2 | Phase 2.5 |
| --- | ---: | --- | --- |
| Approach | 24 | [Before](before/approach-phone.png) | [After](after/approach-phone.png) |
| Pop | 86 | [Before](before/pop-phone.png) | [After](after/pop-phone.png) |
| Underside | 117 | [Before](before/flip-phone.png) | [After](after/flip-phone.png) |
| Wide | 117 | [Before](before/flip-wide.png) | [After](after/flip-wide.png) |
| Catch | 139 | [Before](before/catch-phone.png) | [After](after/catch-phone.png) |
| Landing | 156 | [Before](before/land-phone.png) | [After](after/land-phone.png) |
| Compression | 176 | [Before](before/compression-phone.png) | [After](after/compression-phone.png) |
| Step-off | 146 | [Before](before/step-phone.png) | [After](after/step-phone.png) |
| Bail | 174 | [Before](before/bail-phone.png) | [After](after/bail-phone.png) |

## WebGPU measurements

Both runs used the same Mac, Apple Metal 3 and Chrome 159.0.8154.113. Each view count had 30 warm-up frames followed by 180 samples. All times are milliseconds. The frame interval includes display pacing. Submission measures CPU time spent issuing render calls and excludes GPU completion.

| Views | Revision | Frame median | Frame p95 | Submission median | Submission p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Wide | [garage-4](before/results.json) | 16.7 | 16.8 | 1.6 | 4.0 |
| Wide | [garage-5](after/results.json) | 16.7 | 16.8 | 1.7 | 4.2 |
| Wide + Phone | [garage-4](before/results.json) | 16.7 | 16.7 | 2.2 | 4.5 |
| Wide + Phone | [garage-5](after/results.json) | 16.7 | 16.7 | 2.4 | 4.2 |

The skater GLB grew from 1.66 to 1.96 MB. The deck uses perimeter strips for the veneers and the generator reduces segment counts for small details. Both runs sustained about 60 fps here. These measurements cover the simulated Phone view on the Mac.

## Local verification at Phase 2.5

These results are archived. Current captures go to [Phase 2.7](../phase2.7/README.md).

- Run `pnpm assets:flux` to regenerate the Blender scene, GLBs and manifest. Save manual Blender edits separately first.
- Run `pnpm test:flux` and `pnpm test:e2e:flux` for the simulation and browser checks. The motion tests check sole anchors and wheel clearance across 241 frames of both outcomes for all 64 trick and stance combinations. Individual cloth and shoe vertices can still intersect in extreme poses.
- Run `pnpm review:flux` for eight contact sheets in `.temp/flux-motion/matrix/`. The visual review covered pop, rotation, catch, landing, step-off and separation for each combination.
- Run `pnpm -C apps/flux-motion capture --compare` for matching stills and timings. The baseline uses the Phase 2 assets and motion from `45e287b` with the comparison script from this phase. The Phase 2.5 build writes to `after/`.
- Run `pnpm promo:flux` for the video, capture settings and full-size stills.
