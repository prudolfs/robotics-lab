# Phase 3 · Private Coach

[Desktop](coach.png) · [Mobile](mobile.png) · [Setup and shutdown](../../flux-motion.md#start-and-stop-mlx-vlm)

## Run Coach locally

From the repository root, run `pnpm install` and `pnpm setup:flux:mlx` once. The reference machine uses Bun 1.5.0, uv, Apple silicon and Chrome with WebGPU. Open three terminals in the repo root.

| Terminal | Command | Ready when |
| --- | --- | --- |
| 1 | `pnpm start:flux:mlx` | Language model ready |
| 2 | `pnpm dev:flux:coach` | Coach listening on 127.0.0.1:8097 |
| 3 | `pnpm dev:flux` | [Workbench](http://127.0.0.1:8096) opens |

Choose **Ask coach** beside **Next take**. The take stays attached to the chat. Open **Review simulation notes** to see the authored cue even when inference is offline. The first question creates the chat. Start a new chat for general technique. To compare takes, open Coach from another attempt, select the old conversation and choose **Compare in new chat**. Select a timestamp to replay its saved settings and frame. Exact timestamps in single-take replies link only when they match a known event.

Press **Ctrl-C** in each terminal to stop it. Stopping MLX releases the model and preserves its cache. Stopping Coach leaves the workbench usable. History stays in the ignored `apps/flux-motion-server/runtime/coach.sqlite`. The app uses a loopback WebSocket through Vite. History lists the 100 most recently updated chats. Each chat stores its immutable take snapshots, simulation observations, questions, response status and model attribution. Follow-ups include up to three completed turns. No video or model weights enter the database.

## What to trust

**Use the simulation timeline for the demo.** The text coach is experimental. It gets timing and outcome from the simulation, with an authored cue for each take. The separate Phone benchmark never sends the trick name, probability or result to the recognition request. Its output is saved here for review and stays out of live coaching. The same lesson prompt runs once with trusted notes and once with the model's visual description.

Review a lesson against four questions. Is each claim supported by a visible moment or a named simulation event? Does it acknowledge missing evidence? Does it praise one specific action? Can the skater try one concrete cue next time? Reject invented causes and timestamps. A replay time points to a frame in this take and is never a universal target.

### Reviewed examples

The [frame sheet](review.jpg) follows the row order below. Each row shows the first, third, fifth and last observations. These example lessons are authored from the footage and simulation markers. Raw generated responses are linked below.

| Case | Expected | Evidence and example cue |
| --- | --- | --- |
| Clean | Landed | The deck turns under both feet. You catch it at 1.158 s and ride away. Replay the flick at 0.800 s and aim for the same return over the bolts on a lower pop. |
| Backward fall | Bailed | The board gets back under both shoes. At 1.300 s it slips away. The cause is unclear. Practice a low straight ollie and aim for a centered roll-away. |
| Approach only | No attempt | Both feet stay aboard through 0.500 s. The clip ends during the crouch. Keep the camera rolling through the landing before reviewing the flick. |
| Masked | Unsure | The upper body rises, but the shoes and board are hidden. Keep the deck and floor visible on the next recording. |
| Nollie | Landed | The nose pop starts at 0.717 s. You bring both feet back over the board and ride away. Review the rear shoe's return after the flick. |
| Incomplete flip | Bailed | You start the rotation, but the deck stays inverted. Both feet are off by 1.500 s. Watch for grip tape before trying the catch. |

### Results on M3 Pro with 18 GB

| Run | Median vision request | Median lesson from simulation | Median lesson from phone description |
| --- | ---: | ---: | ---: |
| [MLX idle](idle.json) | 2.842 s | 0.945 s | 0.838 s |
| [MLX with both views](active.json) | 3.024 s | 0.977 s | 0.868 s |
| [Magnitude, separate model](magnitude.json) | 2.941 s | 0.658 s | 0.666 s |

Each row covers six examples. Times include complete responses and exclude FFmpeg extraction. The first Magnitude request took 74.679 s during model preparation. The other five took 2.928–2.992 s. Model, quantization and runtime differ, so these runs cannot isolate the effect of hardware placement.

[Browser measurements](timing.json) at 1280 × 720 in headless Chrome gave 16.7 ms median and 16.8 ms p95 with both views in both the baseline and inference windows. The probe retains at most 1,000 intervals and drops the first 20. MLX peaked at 3.9 GB physical footprint. System swap fell from 1,837 to 1,821 MB during the active window. These are snapshots and short samples, not sustained performance guarantees.

MLX recognized the backward fall but described an airborne board during the roll-by and treated an obscured deck as no attempt. It repeated phrases and missed the incomplete rotation. Magnitude sometimes returned several mutually exclusive labels and invented events outside the clip. Even trusted notes did not eliminate unsupported advice. In the masked case Magnitude supplied a precise nose pop without evidence. Neither run supports automatic scoring. Both models produced some useful text with reviewed notes, especially on clean landings. Keep MLX as the default. Prioritize a constrained outcome format and more held-out angles and genuine roll-bys before considering training. Six synthetic examples, including crops from the same take, are insufficient for an Unsloth training decision.

### Reproduce

With MLX running, use `pnpm evaluate:flux` for the two MLX passes. This rebuilds the app and overwrites the local result files. Use FFmpeg and an installed Chrome. See the [fixture notes and rubric](../../../apps/flux-motion-server/lessons.ts), [frame sampler](../../../scripts/flux-motion/mlx/probe.mjs) and [evaluation prompts](../../../scripts/flux-motion/mlx/eval.ts). The default samples at 120 Hz are 60, 86, 108, 132, 140, 156, 180 and 216. The approach uses 0–60. The mask hides the bottom 68%. The nollie uses a centered 1280 × 720 crop. Images are resized to 512 × 288. The recorded lesson uses only the phone description plus the same rubric and technique note as the simulation pass.

Stop MLX before the separate Magnitude run. Magnitude 0.3.48 did not support Qwen3-VL. We used lmstudio-community Qwen3.5 2B Q4_K_M with its image projector, 8K context and drafting off. Run `magnitude serve` in another terminal, load that model, wait for readiness and run `pnpm evaluate:flux:magnitude`. Stop the model with `magnitude models stop` and the foreground service with Ctrl-C.

**Future Qwen4 check.** The [Magnitude catalog](https://magnitude.dev/models/qwen4-35b-a3b) lists Qwen4 35B-A3B. This Mac's recommendation was the ISTA-DASLab GSQ-RCO IQ2_S variant with SSD streaming and a 36.8 GB download. It has not been downloaded or tested. With that exact model loaded and image input enabled, run `pnpm evaluate:flux:qwen4`. Check multi-image acceptance, swap, time to first answer and unsupported claims before considering it for the live service.

### Verification

Run `pnpm test:flux`, `pnpm test:flux:coach` and `pnpm test:e2e:flux`. Browser tests use an isolated in-memory Bun server with deterministic streamed text. The linked screenshots use an actual MLX reply. Regenerate the two Reylo queries with `pnpm -C apps/flux-motion-server codegen` using sqlite3, then run `pnpm -C apps/flux-motion-server typecheck`. The generated module runs directly with bun:sqlite and the repository's TypeScript 7.0.2.
