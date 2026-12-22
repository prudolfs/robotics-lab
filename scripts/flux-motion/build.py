"""Run in a fresh background Blender process. Coordinates below are Three Y-up."""

import json
import sys
from math import radians, tan
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.name = "Flux Garage"
scene.unit_settings.system = "METRIC"
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
batches = {}


def point(x, y, z):
    return Vector((x, -z, y))


def box(name, color, x, y, z, w, h, d):
    if (name, color) not in batches:
        batches[name, color] = bmesh.new()
    mesh = batches[name, color]
    for v in bmesh.ops.create_cube(mesh, size=1)["verts"]:
        v.co = point(x, y, z) + Vector((v.co.x * w, v.co.y * d, v.co.z * h))


white = "d4cbb9"
red = "a44030"
steel = "293035"
box("Floor", "827c72", 0, -0.05, 0, 36, 0.1, 24)
box("Slab", "978e81", 0, 3.35, 0, 36, 0.2, 24)
for z in (-12, 12):
    box("Wall", "746f66", 0, 1.65, z, 36, 3.3, 0.2)
    box("Stripe", red, 0, 1.15, z * 0.99, 36, 0.16, 0.08)
for x in range(-18, 19):
    box("Seams", steel, x, 3.25, 0, 0.012, 0.008, 24)
    if x % 3 == 0:
        for sign in (-1, 1):
            box("Bays", "b6a888", x, 0.002, sign * 7, 0.065, 0.004, 6)
for z in (-9, -3, 5, 10):
    box("Beams", white, 0, 3, z, 36, 0.55, 0.62)
    for x in range(-15, 16, 6):
        box("Piers", white, x, 1.4, z, 0.58, 2.8, 0.58)
        box("Bands", red, x, 1.23, z, 0.62, 0.32, 0.62)
        box("Base", "605c57", x, 0.09, z, 0.61, 0.18, 0.61)
for x in range(-15, 16, 3):
    for z in (-1, 3):
        box("Fixture", steel, x, 3.18, z, 1.58, 0.13, 0.21)
        box("Tube", "fff1cd", x, 3.1, z, 1.5, 0.04, 0.16)
for i in range(24):
    box(
        "Clearance" if i % 2 else "Warning",
        white if i % 2 else red,
        -8,
        2.35,
        -2.8 + i * 0.32,
        0.12,
        0.19,
        0.32,
    )
for i in range(81):
    box("Gate", steel, -8, 1.1, -3 + i * 0.1, 0.024, 2.2, 0.012)
for i in range(23):
    box("Gate", steel, -8, i * 0.1, 1, 0.024, 0.012, 8)
for x in (-2, 0, 2):
    for z in (-1, 1):
        box("Marks", "dba851", x, 0.003, z, 0.28, 0.006, 0.055)
for (name, color), bm in batches.items():
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [pow(c / 255, 2.2) for c in bytes.fromhex(color)] + [1]
    mat.node_tree.nodes.get("Principled BSDF").inputs[
        "Base Color"
    ].default_value = mat.diffuse_color
    data.materials.append(mat)

for name, pos, target, fov in [
    ("Wide", (3.65, 2.57, 4.62), (0, 0.72, 0.68), 44),
    ("Lens", (0, 1.055, 3.08), (0, 0.94, 0), 50),
]:
    cam = bpy.data.cameras.new(name)
    cam.lens = 18 / (16 / 9) / tan(radians(fov / 2))
    obj = bpy.data.objects.new(name, cam)
    scene.collection.objects.link(obj)
    obj.location = point(*pos)
    obj.rotation_euler = (
        (point(*target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    )
    if name == "Wide":
        scene.camera = obj

sys.path.insert(0, str(Path(__file__).parent))
from models import board, clothes, detail
from surface import shade_parts

assets = root / "assets/flux-motion"
assets.mkdir(exist_ok=True, parents=True)
public = root / "apps/flux-motion/public"
detail(scene)


def export(name):
    bpy.ops.export_scene.gltf(
        filepath=str(public / (name + ".glb")),
        export_cameras=True,
        export_animations=False,
        export_apply=True,
        export_yup=True,
    )


export("garage")
shade_parts(clothes())
shade_parts(board())
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(assets / "session.blend"), compress=True)
for obj in scene.objects:
    top = obj
    while top.parent:
        top = top.parent
    obj.select_set(top.name in ["Board", "Rider"])
bpy.ops.export_scene.gltf(
    filepath=str(public / "skater.glb"),
    use_selection=True,
    export_vertex_color="ACTIVE",
    export_animations=False,
    export_yup=True,
)
manifest = {
    "revision": "garage-6",
    "units": "metres",
    "up": "+Y",
    "nose": "+X",
    "board": {
        "node": "Board",
        "pivot": [0, 0, 0],
        "gripY": 0.015,
        "length": 0.848,
        "width": 0.21,
        "kickStart": 0.234,
        "noseSlope": 0.345,
        "tailSlope": 0.325,
        "kickEase": 0.035,
        "invertedY": 0.070,
        "wheelRadius": 0.03,
        "wheels": {
            o.name: [round(c, 4) for c in (o.location.x, o.location.z, -o.location.y)]
            for o in scene.objects
            if o.name.startswith("Roller") and o.type == "EMPTY"
        },
        "contacts": {
            "nose": [0.342, 0.015 + 0.108**2 / 0.143 * 0.345, 0],
            "pop": [0.342, 0.015 + 0.108**2 / 0.143 * 0.325, 0],
            "guide": [0.164, 0.015, 0],
        },
        "contactAxis": "multiply pop X by popSide and guide X by -popSide",
    },
    "lane": {
        "markers": [-2, 0, 2],
        "edges": [-1, 1],
        "center": 0,
        "left": -0.42,
        "right": 0.42,
    },
    "cameras": {
        "Wide": {
            "position": [3.65, 2.57, 4.62],
            "target": [0, 0.72, 0.68],
            "verticalFov": 44,
        },
        "Lens": {
            "position": [0, 1.055, 3.08],
            "orbitRadius": 3.08,
            "target": [0, 0.94, 0],
            "verticalFov": 50,
        },
    },
}
(assets / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
