"""Run in a fresh background Blender process. Coordinates below are Three Y-up."""
from pathlib import Path
from math import tan, radians, sin, cos, pi
import bpy
import bmesh
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.name = 'Flux Garage'
scene.unit_settings.system = 'METRIC'
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
batches = {}

def point(x, y, z):
    return Vector((x, -z, y))

def box(name, color, x, y, z, w, h, d):
    if (name, color) not in batches:
        batches[name, color] = bmesh.new()
    mesh = batches[name, color]
    for v in bmesh.ops.create_cube(mesh, size=1)['verts']:
        v.co = point(x, y, z) + Vector((v.co.x*w, v.co.y*d, v.co.z*h))

white = 'd4cbb9'
red = 'a34436'
steel = '293035'
box('Floor','827c72',0,-.05,0,36,.1,24)
box('Slab','978e81',0,3.35,0,36,.2,24)
for z in (-12,12):
    box('Wall','746f66',0,1.65,z,36,3.3,.2)
    box('Stripe',red,0,1.15,z*.99,36,.16,.08)
for x in range(-18,19):
    box('Seams',steel,x,3.25,0,.012,.008,24)
    if x%3 == 0:
        for sign in (-1,1):
            box('Bays','b6a888',x,.002,sign*7,.065,.004,6)
for z in (-9,-3,5,10):
    box('Beams',white,0,3,z,36,.55,.62)
    for x in range(-15,16,6):
        box('Piers',white,x,1.4,z,.58,2.8,.58)
        box('Bands',red,x,1.23,z,.62,.32,.62)
        box('Base','605c57',x,.09,z,.61,.18,.61)
for x in range(-15,16,3):
    for z in (-1, 3):
        box('Fixture',steel,x,3.18,z,1.58,.13,.21)
        box('Tube','fff1cd',x,3.1,z,1.5,.04,.16)
for i in range(24):
    box('Clearance' if i%2 else 'Warning',white if i%2 else red,-8,2.35,-2.8+i*.32,.12,.19,.32)
for i in range(81):
    box('Gate',steel,-8,1.1,-3+i*.1,.024,2.2,.012)
for i in range(23):
    box('Gate',steel,-8,i*.1,1,.024,.012,8)
for x in (-2,0,2):
    for z in (-1,1):
        box('Marks','dba851',x,.003,z,.28,.006,.055)
box('Phone',steel,0,1.04,3.1,.19,.1,.022)
box('Post',steel,0,.85,3.1,.035,.38,.035)
for i in range(3):
    angle = 2*pi*i/3
    a,b = point(0,.76,3.1), point(.4*cos(angle),.01,3.1+.4*sin(angle))
    bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=.014,depth=(b-a).length,location=(a+b)/2)
    leg = bpy.context.object
    leg.rotation_euler = (a-b).to_track_quat('Z','Y').to_euler()
    leg.name = 'Tripod'

for (name, color), bm in batches.items():
    data = bpy.data.meshes.new(name)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [pow(c/255,2.2) for c in bytes.fromhex(color)] + [1]
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = mat.diffuse_color
    data.materials.append(mat)
    if name == 'Post':
        for leg in scene.objects:
            if leg.name.startswith('Tripod'):
                leg.data.materials.append(mat)

for name, pos, target, fov in [
    ('Wide',(4.1,2.62,4.52),(0,.76,.68),41),
    ('Lens',(0,1.055,3.08),(0,.94,0),51)
]:
    cam = bpy.data.cameras.new(name)
    cam.lens = 18/(16/9)/tan(radians(fov/2))
    obj = bpy.data.objects.new(name,cam)
    scene.collection.objects.link(obj)
    obj.location = point(*pos)
    obj.rotation_euler = (point(*target)-obj.location).to_track_quat('-Z','Y').to_euler()
    if name == 'Wide':
        scene.camera = obj
bpy.ops.wm.save_as_mainfile(filepath=str(root/'docs/flux-motion/phase0/garage.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'apps/flux-motion/public/garage.glb'),export_cameras=True)
