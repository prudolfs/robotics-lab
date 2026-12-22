# Flux Motion

> Implementation plan for a local Robotics Lab workbench and a teaser for Flux Motion. One skater practices flatground tricks in an underground parking garage while a phone on a tripod films the session.
>
> Status — [Phase 0](flux-motion/phase0/README.md), [Phase 1](flux-motion/phase1/README.md), [Phase 2](flux-motion/phase2/README.md), [Phase 2.5](flux-motion/phase2.5/README.md) and [Phase 2.7](flux-motion/phase2.7/README.md) complete. [Phase 3](flux-motion/phase3/README.md) implemented with experimental coaching. [Start and stop the local model](#start-and-stop-mlx-vlm). Keep the teaser and [motion review](flux-motion/phase2.7/motion.mp4) local until cleared for release.

## Experience

The workbench opens on a fixed, elevated three-quarter view of one parking bay. The skater, approach lane and tripod are all visible. A synchronized **Phone** view comes from the mounted phone’s lens. Make it available as an inset or a full view, with the same playback position in both. The phone stays fixed until the operator changes the lane or tripod angle.

Carry over the slate workbench shell, Geist typography and restrained status accents from [SLAM Studio](slam-demo.md), [Warehouse Demo](warehouse-demo.md) and [Greenhouse Caretaker](greenhouse-demo.md). Take inspiration from classic Tony Hawk games for strong silhouettes, readable trick motion, responsive controls and quick replay. Set the visual target with the Robotics Lab demos and the garage photos. Build an original, stylized scene with clean modern geometry, natural skater proportions, smooth deformation and believable lighting. Give the deck, shoes, hands and tripod enough detail to hold up in the phone view. Spend geometry and texture detail where it reads in the two cameras, with simpler meshes for distant bays and props.

### Garage art direction

Use the supplied parking-garage photos as visual reference. Compress the location into one active flatground lane and a few receding parking bays. The most useful cues are the low slab ceiling with visible seams, deep white beams, repeating square columns with faded red bands, warm pools of light beneath fluorescent strips, dark side bays, and worn concrete with faint parking lines. A mesh gate and striped clearance bar can frame the edge of the wide shot. Keep the middle of the lane and the phone’s sightline open. Give the trick zone enough light and contrast to read the shoes and deck against the floor.

Frame the elevated global camera diagonally along the row of pillars, with the tripod visible off the lane. Place the mounted phone at a lower, near-side angle so the approach, pop, catch and landing stay in frame. The promo preset opens on the garage, cuts to that phone angle and slows the catch or bailout. A single replay marker highlights the decisive moment. Use original signage and textures in the synthetic scene. The supplied photos are local art references in the ignored `.temp/flux-motion/references/` directory, with views of the entrance, gate and ceiling, interior bays and columns, and clearance bar.

### Right-side controls

| Control | Behavior |
| --- | --- |
| Stance | Regular (left foot forward) or goofy (right foot forward). This is the skater’s usual stance. |
| Setup | Normal, nollie, switch or fakie. Resolve the riding stance, travel direction, pop end and working feet together. |
| Trick | Ollie, pop shove-it, kickflip, heelflip, varial kickflip, varial heelflip, hardflip, inward heelflip or 360 flip. The plan interprets “show-it” as a pop shove-it and uses the backside variant for the initial preset. |
| Success chance | Integer slider from 0% to 100%. The simulator samples one seeded outcome per attempt. Failed takes vary between under-rotation, kick-away, a sideways shoulder flip and a landing crash. Plain ollies skip under-rotation. Zero always selects a bail and 100 always selects a clean landing. Intermediate values are probabilities, so a short session can deviate from the slider value. |
| Placement and view | The right panel sets the garage-relative lane (Left, Center or Right) and tripod angle (0–360°). Update the stand and phone preview immediately, even while paused. The viewport and scene objects have no drag-and-drop controls. |
| Playback | Run, pause, replay the same take, generate a fresh take, scrub and step frames. Include slow motion and a clean capture layout. Replaying a take preserves its configuration and outcome. |
| Coach | Open the coach workspace with the current take attached. Return to the workbench on the same take and frame. |

Use shadcn/ui with **Base UI** and the **Base Nova** style from Greenhouse. The repository already includes the shadcn skill. Follow it when scaffolding the app and adding components. Use **Lucide React** for familiar actions such as play, pause, replay, frame step and camera switching. Give icon-only buttons accessible names and tooltips. Keep text for controls or choices whose meaning benefits from a visible label. [Greenhouse component configuration](../apps/greenhouse-demo/components.json)

Draw original, top-down SVG silhouettes for stance and setup. Show a deck with distinguishable nose and tail, two shoe silhouettes, a travel arrow and an indication of the pop end. Drive foot positions and direction cues from the same stance/setup mapping as the animation. Check regular and goofy across all four setups and make the diagram readable at the panel’s actual size. The SVGs can be edited in Vector Craft, with Photo Craft available for local material reference work.

## Frontend state and routing

| Concern | Owner |
| --- | --- |
| Navigation | TanStack Router in the Vite SPA. `/` is the workbench, `/coach` is the new-chat view, and `/coach/$conversationId` identifies the current conversation. Use typed search parameters for a take or replay timestamp when linking between views. [TanStack Router](https://tanstack.com/router/latest/docs/framework/react/overview) |
| Server data | TanStack Query owns the conversation list, messages, saved observations and service status. Load persisted data through the service and use conversation-scoped cache keys. Stream replies over the custom WebSocket, reconcile the final message with the query cache, and refetch affected history on reconnect. SQLite is the durable source. [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview) |
| Form state | TanStack Form owns draft values, validation and submission for take settings and the chat composer. Starting a take commits a validated settings snapshot. Navigation and playback controls act directly on the player. [TanStack Form](https://tanstack.com/form/latest/docs/framework/react/guides/validation) |
| Validation | Use Zod for take settings, replay route parameters, versioned fixtures and the shared service schemas. Parse HTTP and WebSocket payloads at the boundary and infer TypeScript types from those schemas. [Zod](https://zod.dev/) |
| Client state | Use an app-scoped Zustand store for shared client state such as the active take, paused playhead and camera selection. Keep fixed-step updates in the simulation module and read render poses from it directly. Keep the workbench state available while navigating to the coach. |

## Simulation and rendering

- Use `apps/flux-motion` for the Vite, React and TypeScript app. Keep the simulation browser-owned and independent of React. Use SLAM Studio’s camera inspection and replay as a reference, Warehouse’s browser-owned deterministic simulation and WebGPU setup, and Greenhouse’s workbench controls and Blender export workflow. Reuse compatible tooling in the existing pnpm workspace. Keep the renderer dependencies app-local and pin a compatible Three.js, React Three Fiber and Drei combination in Phase 0.
- Use Three.js `WebGPURenderer` with the Fiber and Drei WebGPU entries. Verify the actual WebGPU backend and show a capability state if it is unavailable. Use standard PBR materials for the GLBs and TSL for layered garage-floor detail and, if it helps the image, the phone pass’s exposure or vignette. [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) · [Three.js Shading Language](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language)
- Use one scene and one simulation clock. Probe one renderer with two camera passes, using a render target for the phone inset and clean frame export. Attach the phone camera to a named lens transform on the tripod asset. Render the views from the same immutable pose sample and hide capture overlays from frames sent to the vision experiment. Measure the cost of the second pass before choosing its preview resolution and cadence.
- Use an authored skater rig and an independently animated board. A fixed-step TypeScript timeline controls approach, compression, pop, flick or scoop, rotation, catch, landing or bail, and recovery. Use contact constraints or IK for planted feet, catch and landing alignment, and roll-away. Drive wheel rotation from travel. Author a credible step-off bail in which the board continues moving after the feet leave it.
- Define trick profiles in a consistent travel-relative coordinate system. Each profile specifies scoop direction, board rotation axes, shape and timing, foot actions and catch window. Mirror regular/goofy motion across the travel axis and resolve the four setups through explicit foot, board-end and direction rules. Review every exposed pairing. Author an override where a transform produces the wrong motion. Avoid exposing a pairing until its motion has been reviewed.
- Use the local Blender MCP on `127.0.0.1:9876` for interactive blockout and asset inspection. Create separate Flux Motion scene files. Keep editable Blender sources, repeatable GLB exports and a small asset manifest under `assets/flux-motion/`. The manifest includes scale, board and wheel pivots, foot contacts, lane markers and the phone lens transform. Use original or redistributable assets. Prioritize a convincing kickflip at full speed and frame by frame before producing the rest of the library.
- Version take fixtures with seed, attempt index, motion/asset revision, controls, result and timeline events. Use one sample per attempt and retain it across scrubs and replay. Record both camera presets for reproducible captures. Label timeline events from the simulator as **Simulation** and any stored model output as **Recorded analysis**.

## Private skate tutoring

Give **Coach** a dedicated workspace in the Robotics Lab shell. Use the ChatGPT conversation pattern with a **New chat** action and conversation history on the left, and the current conversation and composer in the main area. On narrow screens, put history in a drawer. The workbench’s right panel stays focused on the take and provides an **Ask coach** entry point. New chat starts a fresh conversation, optionally with the current take attached. Opening a history item restores its messages and take context. Create a saved history item on the first submitted message.

After the skater lands or steps off, the user can request feedback. The first reply names one thing that went well, points to one moment to improve, and gives one cue or drill for the next attempt. A clickable timestamp opens the workbench on the corresponding take and seeks both cameras to the same moment. Follow-ups can explain the cue, suggest a simpler progression, or compare the current take with another explicitly attached take. The feedback is an exploratory prototype for the simulated session.

- Start with a small set of reviewed kickflip coaching notes for pop, flick, catch and landing. Use short, trick-specific notes for general technique and drills. Tie claims about an individual attempt to visible evidence or explicitly identified simulation notes. When the board or feet are obscured, state what can be seen and, if useful, offer a general practice cue.
- Run two evaluation passes on the same fixtures. In **Simulation notes**, give the tutor trusted timestamped observations to test lesson quality. In **Phone analysis**, give it a few ordered, timestamped frames around the trick and use the observations it produces to test whether it found the evidence. Use the same coaching rubric for both passes and keep source labels visible. The tutor may know the intended trick so it can select the right coaching notes. The separate recognition benchmark hides the intended trick and outcome.
- On request, analyze a take once and store bounded observations with frame references and model attribution. Resolve clickable timestamps from known frame IDs. Answer later questions with those observations, the relevant coaching notes and recent messages. Reopen frames on demand when a follow-up needs new evidence. Keep conversations scoped to a take or explicit comparison so switching takes cannot silently change the evidence behind a reply.
- The coach reads take data and can seek replay. The right-side controls own motion settings and the success slider. Session replay and clean capture work with the service and model stopped.

## Local service and persistence

- Put the service in `apps/flux-motion-server` and use Bun as the first choice. `Bun.serve` handles the local WebSocket and `bun:sqlite` handles storage. Bind to loopback and use the app’s development proxy or a same-origin local entry point. Validate the WebSocket origin and typed message envelopes. Use Node if a concrete integration needs it. Keep Python as a separate, uv-managed command for MLX/video experiments. A dedicated Python service or LangChain becomes worthwhile if work expands into a workflow that benefits from it. [Bun WebSockets](https://bun.com/docs/runtime/http/websockets) · [Bun SQLite](https://bun.com/docs/runtime/sqlite)
- Use Bun 1.5.0 as the initial server candidate. Confirm the WebSocket, SQLite and provider streaming paths before documenting the app’s tested Bun version. The browser phases can start with the existing pnpm tooling. [Bun 1.5 release](https://github.com/oven-sh/bun/releases/tag/bun-v1.5.0)
- Use one ignored SQLite file with migrations and a small schema for conversations, messages and per-take observations, with take references and model attribution. Leave video and frame sequences in local files. The custom WebSocket supports history, send, streamed deltas, completion, cancellation and errors. Persist one user message per client request ID and commit the assistant’s final response once. On reconnect, reload persisted history and distinguish interrupted responses from completed ones.
- Start with prepared `bun:sqlite` queries and SQL migrations. Spike Reylo against the chat insert and history queries. Reylo provides typed SQL and code generation on top of a driver. Its direct `.sql` import path uses TypeScript 7.1 content mappers, while the repository currently pins 7.0.2. Try generated TypeScript in the server first and keep Reylo only if a fresh checkout can regenerate, typecheck and run the queries with app-local tooling. [Repository package manifest](../package.json) · [Reylo TypeScript usage](https://reylo.dev/docs/typescript) · [Reylo code generation](https://reylo.dev/docs/codegen) · [Reylo SQLite support](https://reylo.dev/docs/sqlite)
- Give the server a small adapter for a local OpenAI-compatible endpoint. Use native `fetch` initially. Revisit the Vercel AI SDK if provider switching or stream normalization creates enough duplicated code to justify it.

## Local model experiment on the 18 GB MacBook Pro

Start with **one resident Qwen3-VL 2B Instruct 4-bit model through MLX-VLM** for both phone analysis and text follow-ups. Run one inference request at a time and analyze on demand. Keep chat context bounded and reuse saved observations across turns. Use ordered, timestamped frames as the first input path. Verify native clip input separately for the chosen model and runtime version. [MLX-VLM](https://github.com/Neywa-Labs/mlx-vlm) · [Qwen3-VL 2B 4-bit](https://huggingface.co/mlx-community/Qwen3-VL-2B-Instruct-4bit)

### Start and stop MLX-VLM

Run these commands from the repository root on Apple silicon. The launcher uses uv with Python 3.12 and the committed dependency lock. Bun runs the checks and FFmpeg extracts frames. No virtual environment activation is needed.

**First setup only** — Run `pnpm setup:flux:mlx` with internet access. This creates the isolated environment and downloads the pinned Qwen3-VL 2B Instruct 4-bit snapshot (about 1.8 GB) into the Hugging Face cache outside the checkout. Repeat if the cache is cleared.

**Start** — Keep this terminal open until you want to free the model memory.

```sh
pnpm start:flux:mlx
```

Wait for `Language model ready`. In a second terminal at the repository root, check readiness and optionally run a sample analysis.

```sh
pnpm status:flux:mlx
pnpm test:flux:mlx
```

**Stop** — Press **Ctrl-C** in the terminal running `pnpm start:flux:mlx`. Wait for `Application shutdown complete`. The process releases memory and keeps the model on disk. A subsequent status check reports the model unavailable and exits with code 1. The workbench (`pnpm dev:flux`) runs independently.

The server uses the cached snapshot in offline mode and listens on `127.0.0.1:8098`. The launcher generates a private bearer key at `~/.cache/flux-motion/mlx.key`. Keep it out of browser code and Git. The [Bun probe](../scripts/flux-motion/mlx/probe.mjs) reads the key locally, checks `/health` and sends sequential requests to `/v1/chat/completions`. No hosted API or paid token is needed.

### Initial local check

`pnpm test:flux:mlx` checks that the server answers a visual request and a text follow-up. Add `--crash` for the backward fall or `--grid` for a single contact sheet. Both flags can be combined. A successful command confirms two replies. Check their accuracy against the replay.

The probe uses uncropped Phase 2.7 Phone frames 60, 86, 108, 132, 140, 156, 180 and 216 at 120 Hz. It sends eight 512 × 288 images with source timestamps or one 2 × 4 grid of 384 × 216 images. Only frames, timing and the task prompt go to the vision model. The follow-up receives the observation as text. The exact prompts and sampling settings live in the probe.

On the M3 Pro with 18 GB unified memory, MLX-VLM 0.8.6 reached a 4.0 GB peak process footprint in `vmmap` and settled near 2.1 GB. System swap usage was 1,853 MB before and after the checks. Individual eight-frame requests took about 1.8–2.0 seconds and follow-ups 0.46–0.83 seconds with the model loaded, excluding FFmpeg extraction. These are sample timings without a controlled browser workload.

**Recognition is unreliable.** The model called both the clean landing and backward crash “no attempt” with separate images. The grid produced “bailed” for both. The follow-up sometimes repeated the prompt or gave advice unsupported by the footage. Keep these replies experimental pending the wider Phase 3 evaluation.

### Evaluation plan

| Tool | First experiment | Decision |
| --- | --- | --- |
| MLX-VLM | Analyze a short kickflip take from ordered frames sampled densely enough to preserve the catch. Run text-only follow-ups with the same model. | Establish the baseline with WebGPU idle and with both views active. Record crop, sampling, model and prompt settings. |
| Magnitude | Run a compact supported quant through its OpenAI-compatible API for text chat in a separate run. Try the same frame set if the model and endpoint accept multiple images. | Measure whether hardware placement improves responsiveness on this Mac. Compare runtimes directly only when model, quantization and inputs match. Otherwise report the configurations as separate candidates. [Magnitude](https://magnitude.dev/) · [Supported model catalog](https://magnitude.dev/models) |
| Unsloth | Consider a small vision LoRA once an inference baseline repeatedly misses the same visible event and there is sufficient cleared, labeled footage for a held-out evaluation. | Unsloth documents Mac MLX video training. Verify the chosen model, adapter compatibility and memory headroom before adopting it. Keep training off the capture path. [Unsloth Desktop](https://unsloth.ai/docs/desktop) · [Unsloth release notes](https://github.com/unslothai/unsloth/releases) |

Start with clean landings, bails, roll-bys and obstructed attempts, using held-out takes and more than one framing. Review whether lessons cite the correct moment, acknowledge uncertainty, and give specific, actionable feedback. For the recognition benchmark, the model receives phone pixels and the task vocabulary. Ground truth comes from reviewed footage, cross-checked against simulator events. Keep the selected trick and success setting out of that model input. Ask first for **landed**, **bailed**, **no attempt** or **unsure**. Evaluate exact trick names once the outcome baseline is useful. Record outcome errors, abstentions, analysis and first-reply latency, peak memory, swap and browser frame times. Include the same tests with the renderer idle and active. Use authored or recorded markers for promo captures and show their source in the workbench.

## Privacy and capture

The public repo describes only this synthetic skate scene. Use a demo-specific UI, toy fixtures and original or cleared assets in plans, scripts, tests and captures. Keep private app code, UI, model weights, training data and recordings outside the demo checkout. Any future reuse requires choosing an export that is explicitly cleared for the public repository. The scene uses a virtual phone camera and has no microphone dependency.

Reuse the local Playwright and video capture patterns from [Warehouse](../scripts/capture-warehouse-demo.mjs) and [Greenhouse](../scripts/capture-greenhouse-x.mjs). Drive output by take ID, camera preset and simulation time. Save a wide workbench screenshot, a clean phone-view still and a short MP4 that opens on the garage and cuts to the phone replay. Check the lettering, skateboard visibility and crop at social-feed sizes. Keep chat history, system overlays and model setup out of the promotional frame. Save a local capture manifest with the chosen fixture and export settings.

## Implementation phases

### Phase 0 — Scene and rendering feasibility

- [x] Block out the compact garage from the supplied photo references in a separate Blender scene. Include the low ceiling, striped columns, light rhythm, clear approach lane and both fixed camera views. Define world units, lane markers and the phone lens transform.
- [x] Animate a proxy skater and board through one clean kickflip and one bail. Verify that the pop, deck rotation, catch and outcome read in both views.
- [x] Probe Three.js, React Three Fiber and Drei on actual WebGPU. Pin a compatible combination, verify renderer capability handling and test one TSL garage material.
- [x] Render both cameras from one pose sample and export a synchronized phone frame. Measure frame timings with one and two views and save a local test capture.

Review gate — Save the blockout, renderer evidence and both camera captures under `docs/flux-motion/phase0/` for review before Phase 1.

### Phase 1 — Workbench and deterministic replay

- [x] Scaffold the browser app, pnpm commands and TanStack Router. Build the two-view layout and right-side controls with shadcn/ui Base Nova and accessible Lucide icon buttons.
- [x] Draw and integrate the top-down deck and shoe SVGs. Verify that every stance and setup diagram agrees with the animation’s foot roles, travel direction and pop end.
- [x] Wire TanStack Form and Zod into take setup. Add the Zustand store for shared playback and camera state and test that navigation preserves the paused take.
- [x] Implement the fixed-step take timeline, regular/goofy stance and normal/nollie/switch/fakie mapping. Document foot roles, pop ends and travel directions.
- [x] Implement seeded outcomes, success chance endpoints, same-take replay, fresh takes, placement presets, scrubbing, frame stepping and slow motion. Preserve the current take when settings change.
- [x] Version the take fixtures and review the kickflip land and bail sequences. Test stance/setup mapping, slider endpoints, replay and consistent camera timing with Vitest and Playwright.

Review gate — Demonstrate the same kickflip take from both cameras with keyboard-accessible controls and a repeatable recording.

### Phase 2 — Garage assets, trick library and promo capture

- [x] Author the garage, skater rig, board and tripod in Blender. Review garage lighting and shoe/deck readability from both cameras. Add repeatable GLB exports and record the scale, pivots, foot contacts and lens transform in the asset manifest.
- [x] Build all eight trick profiles. Review all exposed stance and setup combinations, including foot contacts, catch, landing and bail, and author overrides where needed.
- [x] Add clean capture presets and a reproducible local Playwright capture command. Produce a wide workbench screenshot, phone-view still and short MP4 for LinkedIn and X.
- [x] Verify playback and capture from a fresh checkout. Review capture crops and check public fixtures and assets for release suitability.

Review gate — Use the Phase 2 trick motion and local promo as the baseline for the visual review.

### Phase 2.5 — Skater and skateboard realism

Aim for a more natural look at normal **Phone** playback size. Keep the garage, camera framing and personal style intact. Prioritize improvements visible in motion and in paused replay.

- [x] Capture matching Phone frames from the Phase 2 landing and bail fixtures. Include the approach, pop, exposed underside, catch, landing and step-off. Record the current WebGPU frame times with one and two views.
- [x] Refine the skater’s proportions and silhouette in Blender. Soften the angular head, shape the face and beard, and give the hands, shoulders, elbows and knees more natural contours and bends.
- [x] Improve how the oversized floral jacket and loose olive trousers hang and fold. Check the hem against raised thighs and the cuffs over the Rowleys. Keep the cap, print, suede panels, white stripes and gum soles recognizable.
- [x] Refine the deck profile, concave, kicks and layered maple edges. Add grip texture, subtle wear on the red Baker underside and clearer separation between metal trucks, hardware and wheels. Preserve the board and wheel pivots.
- [x] Tune skin, fabric, suede, rubber, wood and metal materials under the existing garage lights. Check contact shadows and foot placement through the flick, catch, roll-away and bail. Fix visible clipping, sliding and floating.
- [x] Rebuild the GLBs and update the asset manifest and fixture revisions. Rerun the trick and stance checks, compare frame times on the same Mac, and trim detail that adds cost without a visible benefit in either camera.

Review gate — Save matching before-and-after Phone stills, a short full-speed and slow-motion replay, a Wide view and timing results under `docs/flux-motion/phase2.5/`. Review the skater and deck together before starting Phase 3.

### Phase 2.7 — Rider detail, varied bails and live framing

- [x] Lower the trouser crotch, widen the legs and anchor the cuffs to the shoes through extreme knee bends. Check the rear view.
- [x] Taper the jacket and sleeves, flatten the hood against the back and soften the trouser folds. Refine the face, beard, longer hair and cap from the references.
- [x] Mount a landscape iPhone-style camera on a graphite tripod with a tilt head, telescoping legs and twist locks. Show the live Phone feed on its display.
- [x] Extend the nose and tail, move the trucks inward and refine the deck finish, wheels and hardware.
- [x] Align the pop foot with the raised end through ground contact. Add plain Ollie and distinguish slides, toe flicks and heel flicks across Normal, Nollie, Fakie and Switch in both stances.
- [x] Randomize incomplete rotation, catch and kick-away, a sideways shoulder flip back onto both feet, and a landing crash on failed takes. Keep each replay repeatable.
- [x] Stage the backward crash with palms first, then the seat and elbows. Verify floor contact on the exported skater.
- [x] Shorten the neck and anchor the skull, compress the seated fabric and reshape trouser hems. Inspect [128°, 45° and 60° views](flux-motion/phase2.7/angles.png).
- [x] Match the [trouser details](flux-motion/phase2.7/trousers.png) to the front and back references, including the looped waist tape and rear pocket label.
- [x] Restore Lane and Tripod angle to the right menu. Orbit the phone through 360° and switch between three lanes live, including while paused.
- [x] Check the four bail paths, rear view, camera framing, replay and controls. Save [local review captures](flux-motion/phase2.7/README.md).

### Phase 3 — Private coach and local model evaluation

[Run Coach, review the six fixtures and compare local models](flux-motion/phase3/README.md). Live lessons use simulation notes. Phone recognition remains experimental.

- [x] Set up the local MLX-VLM environment, document startup and shutdown, and verify Phone input and text follow-ups through Bun.
- [x] Author reviewed kickflip take notes and a compact coaching rubric covering evidence, uncertainty, useful praise and an actionable next cue. Include clean landings, bails, roll-bys and occluded cases.
- [x] Probe Qwen3-VL through MLX-VLM with ordered phone frames and text follow-ups using one loaded model. Run the same fixtures with simulation notes and phone-derived observations. Record quality, latency, memory, swap and browser frame times.
- [x] Build the Bun service with `bun:sqlite`, migrations and Zod-validated service contracts. Test the chosen Bun version against SQLite, reconnect, WebSocket streaming, cancellation and provider-unavailable paths. Spike Reylo codegen on history and insert queries.
- [x] Build the Coach routes with New chat, history, the current conversation and a TanStack Form composer. Load and reconcile conversation data through TanStack Query. Verify reload, back navigation, switching chats during a reply, reconnect and duplicate requests.
- [x] Add take attachments, saved observations, timestamp links to replay and follow-ups. Verify that opening another chat or switching the workbench take preserves the evidence attached to each conversation.
- [x] Run a separate Magnitude comparison if a suitable model and endpoint support the input. Document whether any measured failure warrants a different model or an Unsloth fine-tuning experiment.

Review gate — Save example lessons, source-labeled evaluation results and reference Mac timings. Review whether the feedback is useful enough for the demo and which observations need better evidence.
