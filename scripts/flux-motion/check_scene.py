from pathlib import Path

import bpy

path = Path(__file__).resolve().parents[2] / "assets/flux-motion/session.blend"
with bpy.data.libraries.load(str(path)) as (src, dst):
    print(src.scenes, src.cameras, len(src.objects))
    assert {
        "Wide",
        "Lens",
        "Floor",
        "Phone",
        "Viewfinder",
        "Marks",
        "Legs",
        "Board",
        "Rider",
        "TripodMount",
    } <= set(src.objects)
