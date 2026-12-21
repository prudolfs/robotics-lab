import bpy
from pathlib import Path
path = Path(__file__).resolve().parents[2] / 'docs/flux-motion/phase0/garage.blend'
with bpy.data.libraries.load(str(path)) as (src, dst):
    print(src.scenes, src.cameras, src.objects)
    assert {'Wide','Lens','Floor','Phone','Marks'} <= set(src.objects)
