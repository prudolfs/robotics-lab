# Phase 1 · Workbench and replay

[Watch the six-second review](replay.mp4) · [Open the workbench still](workbench.png)

The recording shows take 1 with the phone inset, the same take through the phone lens, then take 2 with the skater stepping off. Both attempts use a 75% success chance. The [landing](../../../apps/flux-motion/src/fixtures/land.json) and [bail](../../../apps/flux-motion/src/fixtures/bail.json) are versioned simulation fixtures. The skater and garage are still proxies.

## Local review

Run `pnpm dev:flux` from the workspace root and open [the workbench](http://127.0.0.1:8096) in a WebGPU browser. The opening frame is paused halfway through the flip. Use **Replay** to start from the approach. **New take** commits the form and increments the attempt number. Lane and tripod edits take effect together. The diagonal tripod moves 1.12 m along X and aims at the selected lane. The far lane is 0.42 m behind the center lane.

Tab to controls and use Enter or Space to activate buttons. Arrow keys move through grouped choices. The playhead supports arrows, Home and End. With focus outside the controls, Space toggles playback, R replays and left/right step one frame. Escape or a tap exits clean view. **Ask coach** pauses the player and opens a placeholder route. The return link restores the current take, frame and camera within the running app. Reloading starts a new session.

## Foot roles

The board nose points along +X, to the right in the diagram. The arrow shows travel. Blue marks the popping shoe and board end. The other shoe flicks. Normal and switch pop the trailing tail. Nollie pops the leading nose. Fakie keeps the usual foot placement and rolls tail first. The diagram and pose sampler share [one mapping](../../../apps/flux-motion/src/simulation.ts).

| Usual stance | Setup | Travel | Leads | Pops | End | Flicks |
| --- | --- | --- | --- | --- | --- | --- |
| Regular | Normal | +X | Left | Right | Tail | Left |
| Regular | Nollie | +X | Left | Left | Nose | Right |
| Regular | Switch | +X | Right | Left | Tail | Right |
| Regular | Fakie | −X | Right | Right | Tail | Left |
| Goofy | Normal | +X | Right | Left | Tail | Right |
| Goofy | Nollie | +X | Right | Right | Nose | Left |
| Goofy | Switch | +X | Left | Right | Tail | Left |
| Goofy | Fakie | −X | Left | Left | Tail | Right |

## Reproduction

The player advances in 1/120 s steps, carrying fractional time between display frames. Both cameras render one sampled pose. Scrubbing evaluates the selected frame directly. The seed and attempt index produce one draw when committing settings. Replays keep the snapshot. At 0% every attempt bails and at 100% every attempt lands.

- `pnpm test:flux` checks the mapping, timing, probability limits, snapshots and fixtures.
- `pnpm test:e2e:flux` builds the app and runs Chrome against a loopback preview. It checks both camera frames, keyboard playback, navigation, edits, missing WebGPU and all eight diagrams at 390 px.
- `pnpm record:flux` rebuilds and replaces the review still and MP4 using local Chrome and FFmpeg. It seeks every fifth simulation frame for 24 fps output at 1360 × 860. Intermediate frames stay under the ignored `.temp/flux-motion/` directory.
