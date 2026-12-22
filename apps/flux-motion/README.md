# Flux Motion

[![A kickflip in the garage, with Coach feedback and a slow phone replay](media/preview.gif)](media/preview.mp4)

[Watch the MP4](media/preview.mp4) · [Browse five square screenshots](screenshots/README.md) · [View the capture settings](media/capture.json)

Flux Motion is a flatground skateboarding simulator in Robotics Lab. Set up a trick, film it with a virtual phone and scrub both camera views to see where the shoes meet the deck. In the preview, [Coach](screenshots/coach.png) suggests a drill after the first kickflip. Its timestamp jumps back to the catch. The phone replay then slows the pop, flick and catch to quarter speed.

## Run the workbench

From the repository root, with Node.js, pnpm and a WebGPU-capable browser installed, run

```sh
pnpm install --frozen-lockfile
pnpm dev:flux
```

Open [the workbench](http://127.0.0.1:8096/). The skater starts paused mid-flip. The garage, skater and board load from local assets. Replay works with the model and Coach service stopped.

## Review a take

1. Press **Replay** to watch the first kickflip. Select **Flick**, then step forward until the grip tape faces up again. **Catch** jumps to frame 139, about 1.158 seconds into this take.
2. Switch between **Wide**, **Inset** and **Phone**. Drag **Tripod angle** or choose **180°** to check the same moment from behind. **Lane** moves the line through the garage. Both controls update the current take while paused.
3. Choose a trick, stance, setup and success chance under **Next take**. The foot diagram shows which shoe pops and which guides the board. Select **New take** to apply those choices. With the defaults unchanged, take 2 shows an incomplete flip and a step-off.
4. Use **0.25×** or **0.5×** to study the landing. Replay keeps the same outcome, including the bail animation.

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Step one simulation frame |
| R | Replay from the start |
| W / P | Switch between Wide and Phone in Clean view |
| Esc | Leave Clean view |

The simulator supports nine tricks, regular and goofy stances, and normal, nollie, switch and fakie setups. A seeded take records the settings, motion revision, event frames and outcome. The simulation runs at 120 Hz. React Three Fiber and Drei render the Blender scene through Three.js WebGPU. The two cameras share the same pose and clock.

## Ask Coach locally

**Ask coach** opens a conversation with the current take attached. Expand **Review simulation notes** to read the authored cue. For generated replies, the tested setup uses Apple silicon, uv and Bun 1.5.0. Run the one-time setup from the repository root.

```sh
pnpm setup:flux:mlx
```

Keep the workbench running. Start the model and service in separate terminals.

```sh
pnpm start:flux:mlx
```

```sh
pnpm dev:flux:coach
```

Wait for `Language model ready`. Ask what to practice next, then select a timestamp to reopen the saved take at that frame. To compare two attempts, open Coach from another take, select the earlier conversation and choose **Compare in new chat**. Chat history stays in the local SQLite database. Press **Ctrl-C** in each terminal to stop its process.

Coach uses **simulation notes** for take-specific feedback. The separate phone-frame experiment sometimes missed a fall or described motion behind an obstruction. Check suggestions against the replay. See the [Coach guide, screenshots and model comparison](../../docs/flux-motion/phase3/README.md).

## Verify and regenerate

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `pnpm test:flux` | Check trick timing, foot contact, outcomes and replay |
| `pnpm test:flux:coach` | Check the local chat service and persistence |
| `pnpm test:e2e:flux` | Exercise the workbench and Coach in Chrome with an isolated test service |
| `pnpm build:flux` | Typecheck and build the app |
| `pnpm screenshots:flux` | Rebuild the GIF, MP4, capture metadata and five square screenshots |
| `pnpm assets:flux` | Rebuild the [Blender scene](../../assets/flux-motion/session.blend) and runtime assets with Blender |

The [media script](media.mjs) starts a temporary local preview and drives the app through Playwright. It requires Chrome with WebGPU and FFmpeg with H.264 support. It replays a [recorded local MLX exchange](media/coach.json) for take 1 without connecting to your chat history. It writes the app previews, screenshots and timing metadata, leaving the [phase review captures](../../docs/flux-motion/phase2.7/README.md) intact.

[Implementation plan](../../docs/flux-motion.md) · [Trick profiles](src/tricks.ts) · [Replay fixtures](src/fixtures)
