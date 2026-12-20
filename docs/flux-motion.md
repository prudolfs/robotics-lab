# Flux Motion

> Implementation plan for a local Robotics Lab workbench and a teaser for Flux Motion. One skater practices flatground tricks in an underground parking garage while a phone on a tripod films the session.
>
> Status — planned. Build and capture locally. Publish the standalone demo code and cleared assets on GitHub, and use local screenshots and clips for LinkedIn and X.

## Experience

The workbench opens on a fixed, elevated three-quarter view of one parking bay. The skater, approach lane and tripod are all visible. A synchronized **Phone** view comes from the mounted phone’s lens. Make it available as an inset or a full view, with the same playback position in both. The phone stays fixed during each attempt so the framing reads like a real tripod take.

Carry over the slate workbench shell, Geist typography and restrained status accents from [Warehouse Demo](warehouse-demo.md) and [Greenhouse Caretaker](greenhouse-demo.md). Give the garage its own palette through fluorescent spill, painted bay markings and worn concrete. Keep enough contrast between shoes, deck and floor to read the flick and landing in both views. The capture preset can open wide, cut to the phone at the approach and slow down the catch or bailout. A single replay marker gives the teaser a visible payoff.

### Right-side controls

| Control | Behavior |
| --- | --- |
| Stance | Regular (left foot forward) or goofy (right foot forward). This is the skater’s usual stance. |
| Setup | Normal, nollie, switch or fakie. Resolve the riding stance, travel direction, pop end and working feet together. |
| Trick | Pop shove-it, kickflip, heelflip, varial kickflip, varial heelflip, hardflip, inward heelflip or 360 flip. The plan interprets “show-it” as a pop shove-it and uses the backside variant for the initial preset. |
| Success chance | Integer slider from 0% to 100%. The simulator samples one seeded outcome per attempt. Zero always selects a bail and 100 always selects a clean landing. Intermediate values are probabilities, so a short session can deviate from the slider value. |
| Placement and view | Use a few authored lane and tripod presets, including camera framing. Apply edits to the next take so the current replay stays intact. The viewport and scene objects have no drag-and-drop controls. |
| Playback | Run, pause, replay the same take, generate a fresh take, scrub and step frames. Include slow motion and a clean capture layout. Replaying a take preserves its configuration and outcome. |

## Simulation and rendering

- Use `apps/flux-motion` for the Vite, React and TypeScript app. Keep the simulation browser-owned and independent of React. Use the existing pnpm workspace and borrow compatible controls and capture tooling from the other demos. Keep the renderer dependencies app-local and pin a compatible Three.js, React Three Fiber and Drei combination in Phase 0.
- Use Three.js `WebGPURenderer` with the Fiber and Drei WebGPU entries. Verify the actual WebGPU backend and show a capability state if it is unavailable. Use standard PBR materials for the GLBs and TSL for layered garage-floor detail and, if it helps the image, the phone pass’s exposure or vignette. [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) · [Three.js Shading Language](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language)
- Use one scene and one simulation clock. Probe one renderer with two camera passes, using a render target for the phone inset and clean frame export. Attach the phone camera to a named lens transform on the tripod asset. Render the views from the same immutable pose sample and hide capture overlays from frames sent to the vision experiment. Measure the cost of the second pass before choosing its preview resolution and cadence.
- Use an authored skater rig and an independently animated board. A fixed-step TypeScript timeline controls approach, compression, pop, flick or scoop, rotation, catch, landing or bail, and recovery. Use contact constraints or IK for planted feet, catch and landing alignment, and roll-away. Drive wheel rotation from travel. Author a credible step-off bail in which the board continues moving after the feet leave it.
- Define trick profiles in a consistent travel-relative coordinate system. Each profile specifies scoop direction, board rotation axes, shape and timing, foot actions and catch window. Mirror regular/goofy motion across the travel axis and resolve the four setups through explicit foot, board-end and direction rules. Review every exposed pairing. Author an override where a transform produces the wrong motion. Avoid exposing a pairing until its motion has been reviewed.
- Keep editable Blender sources, repeatable GLB exports and a small asset manifest under `assets/flux-motion/`. The manifest includes scale, board and wheel pivots, foot contacts, lane markers and the phone lens transform. Use original or redistributable assets. Prioritize a convincing kickflip at full speed and frame by frame before producing the rest of the library.
- Version take fixtures with seed, attempt index, motion/asset revision, controls, result and timeline events. Use one sample per attempt and retain it across scrubs and replay. Record both camera presets for reproducible captures. Label timeline events from the simulator as **Simulation** and any stored model output as **Recorded analysis**.

## Local chat and persistence

Chat is the feature that justifies a local backend. Add a compact, optional **Session chat** tab for questions about the selected take, like “Where did the board land?” or “Which frame shows the catch?” Start with read-only context from the selected take and explicitly sourced notes. Chat has no authority over the motion or success slider. Session replay and clean capture work with the service and model stopped.

- Put the service in `apps/flux-motion-server` and use Bun as the first choice. `Bun.serve` handles the local WebSocket and `bun:sqlite` handles storage. Bind to loopback and use the app’s development proxy or a same-origin local entry point. Validate the WebSocket origin and typed message envelopes. Use Node if a concrete integration needs it. Keep Python as a separate, uv-managed command for MLX/video experiments. A dedicated Python service or LangChain becomes worthwhile if work expands into a workflow that benefits from it. [Bun WebSockets](https://bun.com/docs/runtime/http/websockets) · [Bun SQLite](https://bun.com/docs/runtime/sqlite)
- Use one ignored SQLite file with migrations and a small schema for conversations and messages, with take references and model attribution. Leave video and frame sequences in local files. The custom WebSocket supports history, send, streamed deltas, completion, cancellation and errors. Persist one user message per client request ID and commit the assistant’s final response once. On reconnect, reload persisted history and distinguish interrupted responses from completed ones.
- Start with prepared `bun:sqlite` queries and SQL migrations. Spike Reylo against the chat insert and history queries. Reylo provides typed SQL and code generation on top of a driver. Its direct `.sql` import path uses TypeScript 7.1 content mappers, while the repository currently pins 7.0.2. Try generated TypeScript in the server first and keep Reylo only if a fresh checkout can regenerate, typecheck and run the queries with app-local tooling. [Repository package manifest](../package.json) · [Reylo TypeScript usage](https://reylo.dev/docs/typescript) · [Reylo code generation](https://reylo.dev/docs/codegen) · [Reylo SQLite support](https://reylo.dev/docs/sqlite)
- Give the server a small adapter for a local OpenAI-compatible endpoint. Use native `fetch` initially. Revisit the Vercel AI SDK if provider switching or stream normalization creates enough duplicated code to justify it.

## Local model experiment on the 18 GB MacBook Pro

**Try Magnitude first for session chat. Use MLX-VLM as the video baseline. Revisit Unsloth once the baseline reveals a specific failure worth training on.**

| Tool | First experiment | Decision |
| --- | --- | --- |
| Magnitude | Run a compact supported quant through its OpenAI-compatible API for text chat. Try ordered phone frames if the selected model and endpoint accept multiple images. | Benchmark with WebGPU open. Magnitude’s hardware placement is worth testing on this Mac, especially for responsiveness under concurrent load. Treat image and native clip input as separate capabilities. [Magnitude](https://magnitude.dev/) · [Supported model catalog](https://magnitude.dev/models) |
| MLX-VLM | Run Qwen3-VL 2B Instruct 4-bit on short phone takes. Compare a native short clip with ordered frames sampled densely enough to preserve the catch. | Use this as a scriptable reference for temporal recognition. Record the decoding, crop, sampling, model and prompt settings. If another runtime runs the same model, quantization and input, compare them directly. Otherwise report the systems as distinct candidates. [MLX-VLM](https://github.com/Neywa-Labs/mlx-vlm) · [Qwen3-VL 2B 4-bit](https://huggingface.co/mlx-community/Qwen3-VL-2B-Instruct-4bit) |
| Unsloth | Consider a small vision LoRA once an inference baseline repeatedly misses the same visible event and there is sufficient cleared, labeled footage for a held-out evaluation. | Unsloth documents Mac MLX video training. Verify the chosen model, adapter compatibility and memory headroom before adopting it. Keep training off the capture path. [Unsloth Desktop](https://unsloth.ai/docs/desktop) · [Unsloth release notes](https://github.com/unslothai/unsloth/releases) |

Start with clean landings, bails, roll-bys and obstructed attempts, using held-out takes and more than one framing. The model receives phone pixels and the task vocabulary. Ground truth comes from reviewed footage and can be cross-checked against simulator events. Keep the selected trick and success setting out of model input for the recognition benchmark. Ask first for **landed**, **bailed**, **no attempt** or **unsure**. Evaluate exact trick names only after the outcome baseline is useful. Record the confusion matrix, abstentions, false detections, cold/warm latency, peak memory, swap and browser frame times. Include the same tests with the renderer idle and active. Use authored or recorded markers for promo captures and show their source in the workbench.

## Privacy and capture

The public repo describes only this synthetic skate scene. Use a demo-specific UI, toy fixtures and original or cleared assets in plans, scripts, tests and captures. Keep private app code, UI, model weights, training data and recordings outside the demo checkout. Any future reuse requires choosing an export that is explicitly cleared for the public repository. The scene uses a virtual phone camera and has no microphone dependency.

Reuse the local Playwright and video capture patterns from [Warehouse](../scripts/capture-warehouse-demo.mjs) and [Greenhouse](../scripts/capture-greenhouse-x.mjs). Drive output by take ID, camera preset and simulation time. Save a wide workbench screenshot, a clean phone-view still and a short MP4 that opens on the garage and cuts to the phone replay. Check the lettering, skateboard visibility and crop at social-feed sizes. Keep chat history, system overlays and model setup out of the promotional frame. Save a local capture manifest with the chosen fixture and export settings.

## Implementation phases

| Phase | Deliverable | Review evidence |
| --- | --- | --- |
| 0 — Feasibility | Garage blockout, proxy skater and board, one land and one bail, global and phone cameras, one TSL material. | Active WebGPU backend, synchronized frames, capability state and frame timings for one versus two views. A local capture establishes that the trick reads from both angles. |
| 1 — Workbench and replay | Right-side controls, fixed-step take timeline, placement presets, playback, session fixtures and one reviewed kickflip. | Vitest checks for replay, stance/setup mapping, trick state and slider endpoints. Playwright verifies camera switching, keyboard access, editing during replay and same-take playback. |
| 2 — Assets, tricks and capture | Garage GLBs, final rig, eight trick profiles, four setups and both stances. Add clean capture and promotion presets. | Review every exposed combination in a contact sheet or frame-stepped replay. Record product-ready screenshots, a short clip and fresh-checkout build and playback evidence. |
| 3 — Local chat and model comparison | Optional Bun service, SQLite history, custom WebSocket, Reylo spike and local model runners. | Verify restart, reconnect, cancellation and provider-unavailable paths. Save labeled model results, renderer contention measurements and the decision on whether live analysis or fine-tuning merits further work. |
