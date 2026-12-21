"""Run in a fresh background Blender process. Coordinates below are Three Y-up."""

import json
import sys
from math import cos, pi, radians, sin, tan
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
box("Phone", steel, 0, 1.04, 3.1, 0.19, 0.1, 0.022)
box("Post", steel, 0, 0.85, 3.1, 0.035, 0.38, 0.035)
for i in range(3):
    angle = 2 * pi * i / 3
    a, b = point(0, 0.76, 3.1), point(0.4 * cos(angle), 0.01, 3.1 + 0.4 * sin(angle))
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=10, radius=0.014, depth=(b - a).length, location=(a + b) / 2
    )
    leg = bpy.context.object
    leg.rotation_euler = (a - b).to_track_quat("Z", "Y").to_euler()
    leg.name = "Tripod"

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
    if name == "Post":
        for leg in scene.objects:
            if leg.name.startswith("Tripod"):
                leg.data.materials.append(mat)

for name, pos, target, fov in [
    ("Wide", (3.65, 2.57, 4.62), (0, 0.72, 0.68), 44),
    ("Lens", (0, 1.055, 3.08), (0, 0.94, 0), 50),
]:
    cam = bpy.data.cameras.new(name)
    cam.lens = 18 / (16 / 9) / tan(radians(fov / 2))
    obj = bpy.data.objects.new(name, cam)
    scene.collection.objects.link(obj)
    obj.location = point(*pos)
    obj.rotation_euler = (point(*target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    if name == "Wide":
        scene.camera = obj

sys.path.insert(0, str(Path(__file__).parent))
from models import board, clothes, detail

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
clothes()
board()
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
    export_animations=False,
    export_yup=True,
)
manifest = {
    "revision": "garage-4",
    "units": "metres",
    "up": "+Y",
    "nose": "+X",
    "board": {
        "node": "Board",
        "pivot": [0, 0, 0],
        "gripY": 0.015,
        "wheelRadius": 0.03,
        "wheels": {
            o.name: [round(c, 4) for c in (o.location.x, o.location.z, -o.location.y)]
            for o in scene.objects
            if o.name.startswith("Roller") and o.type == "EMPTY"
        },
        "contacts": {"pop": [0.275, 0.015, 0], "guide": [0.218, 0.015, 0]},
        "contactAxis": "multiply pop X by popSide and guide X by -popSide",
    },
    "lane": {"markers": [-2, 0, 2], "edges": [-1, 1], "center": 0, "far": -0.42},
    "cameras": {
        "Wide": {"position": [3.65, 2.57, 4.62], "target": [0, 0.72, 0.68], "verticalFov": 44},
        "Lens": {
            "position": [0, 1.055, 3.08],
            "diagonalOffsetX": 1.12,
            "target": [0, 0.94, 0],
            "verticalFov": 50,
        },
    },
}
(assets / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
