# Flux Motion screenshots

Five 1080 × 1080 PNGs from the running workbench. The overview and Coach show the full interface. The other three images are square crops of the virtual phone's clean 1920 × 1080 view.

| Screenshot | Take | Frame at 120 Hz | Tripod | What to look for |
| --- | ---: | ---: | ---: | --- |
| [Workbench](overview.png) | 1 | 117 | 0° | The wide camera and phone inset show the same instant beside the stance diagram. |
| [Kickflip](kickflip.png) | 1 | 115 | 0° | Both shoes clear the rotating deck. |
| [Reverse angle](reverse.png) | 1 | 121 | 180° | The deck rotates back toward grip side up. |
| [Coach](coach.png) | 1 | 139 (linked) | 0° | The reply links the flick-to-catch drill to 1.158 seconds. |
| [Step-off](step-off.png) | 2 | 180 | 0° | The skater lands beside the inverted board. |

[Preview GIF](../media/preview.gif) · [Preview MP4](../media/preview.mp4) · [Timing and camera settings](../media/capture.json)

The 14.1-second preview opens with two seconds of full-speed playback in Inset view. Coach shows the question for one second and the reply for six. Following the timestamp holds the catch for one second. The Phone replay slows frames 84–167 to quarter speed and returns to full speed for the roll-away. Both formats use the same rendered frames from [take 1](../src/fixtures/land.json). The step-off comes from [take 2](../src/fixtures/bail.json).

Run `pnpm screenshots:flux` from the repository root to regenerate everything locally. Chrome with WebGPU and FFmpeg are required. The capture replays a [saved Qwen3-VL reply](../media/coach.json) with the model and Coach service offline. Nothing is uploaded.
