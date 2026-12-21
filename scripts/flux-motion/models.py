"""Model in metres using Y-up triples. Convert to Blender coordinates on creation."""

import itertools
from math import atan2, cos, exp, pi, sin

import bmesh
import bpy
import deck_print
from mathutils import Vector
from wardrobe import grain_material, grain_uv, low_top, print_material, wrap_print


def pt(x, y, z):
    return Vector((x, -z, y))


def link(obj, parent=None, pos=(0, 0, 0)):
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = pt(*pos)
    return obj


def control(name, parent=None, pos=(0, 0, 0)):
    obj = link(bpy.data.objects.new(name, None), parent, pos)
    obj.empty_display_size = 0.055
    return obj


def material(color):
    old = bpy.data.materials.get(color)
    if old:
        return old
    mat = bpy.data.materials.new(color)
    mat.diffuse_color = [(v / 255) ** 2.2 for v in bytes.fromhex(color)] + [1]
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = mat.diffuse_color
    node.inputs["Roughness"].default_value = roughness.get(color, 0.67)
    if color == face_tint:
        complexion(mat)
    if color in grain:
        grain_material(mat, color, grain[color][0])
    if color in ["a4abb2", "505f69"]:
        node.inputs["Metallic"].default_value = 0.58
        node.inputs["Roughness"].default_value = 0.28
    if color == woodland:
        print_material(mat)
    if color == deck_print.RED:
        deck_print.paint(mat)
    return mat


# Batch detail by material and moving parent to keep draw calls bounded.
groups = {}


def batch(parent, color):
    key = (parent, color)
    if key not in groups:
        groups[key] = bmesh.new()
    return groups[key]


def flush():
    for (parent, color), bm in groups.items():
        name = parent.name + "_" + color
        mesh = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        # Blender may enumerate sphere faces differently between background runs.
        bm.verts.index_update()
        ordered = sorted(bm.faces, key=lambda f: tuple(sorted(v.index for v in f.verts)))
        for index, face in enumerate(ordered):
            face.index = index
        bm.faces.sort()
        bm.faces.index_update()
        bm.to_mesh(mesh)
        bm.free()
        if color == woodland:
            wrap_print(mesh)
        if color == deck_print.RED:
            deck_print.unwrap(mesh)
        if color == face_tint:
            uv = mesh.uv_layers.new(name="Face")
            for polygon in mesh.polygons:
                for idx in polygon.loop_indices:
                    p = mesh.vertices[mesh.loops[idx].vertex_index].co
                    angle = atan2(p.x, -p.y) / (2 * pi)
                    if polygon.center.y > 0 and abs(angle) > 0.4:
                        angle = abs(angle)
                    uv.data[idx].uv = (0.5 + angle, (p.z * 1000 + 125) / 256)
        if color in grain:
            grain_uv(mesh, grain[color][1])
        mesh.materials.append(material(color))
        link(bpy.data.objects.new(name, mesh), parent)
    groups.clear()


def shape(parent, color, pos, size, kind="oval", axis=None, angle=0):
    bm = batch(parent, color)
    if kind == "oval":
        verts = bmesh.ops.create_uvsphere(
            bm,
            u_segments=12 if max(size) < 0.09 else 18,
            v_segments=8 if max(size) < 0.09 else 12,
            radius=0.5,
        )["verts"]
    elif kind == "box":
        verts = bmesh.ops.create_cube(bm, size=1)["verts"]
    else:
        verts = bmesh.ops.create_cone(
            bm, cap_ends=True, segments=20, radius1=0.5, radius2=0.5, depth=1
        )["verts"]
    for v in verts:
        x, y, z = v.co.x * size[0], v.co.z * size[1], -v.co.y * size[2]
        if axis == "x":
            y, z = y * cos(angle) - z * sin(angle), z * cos(angle) + y * sin(angle)
        if axis == "z":
            x, y = x * cos(angle) - y * sin(angle), y * cos(angle) + x * sin(angle)
        v.co = pt(*pos) + pt(x, y, z)
        if kind == "oval":
            for face in v.link_faces:
                face.smooth = True


def loft(parent, color, rows, count=24):
    """Horizontal elliptical sections (height, half width, depth radius, offset)."""
    bm = batch(parent, color)
    rings = []
    for y, rx, rz, z in rows:
        ring = [
            bm.verts.new(pt(rx * cos(i * 2 * pi / count), y, z + rz * sin(i * 2 * pi / count)))
            for i in range(count)
        ]
        if rings:
            prev = rings[-1]
            for i in range(count):
                f = bm.faces.new((prev[i - 1], prev[i], ring[i], ring[i - 1]))
                f.smooth = True
        rings.append(ring)
    # Open hems avoid a flat triangulated lid across the gathered jacket.
    if parent.name != "Jacket" or color == olive:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])


ink = "152230"
hair = "412c24"
skin = "bd8267"
face_tint = "bc8166"
cream = "f5ebd7"
woodland = "604239"
trim = "352f30"
cap = "202126"
rust = "9a301c"
olive = "61604d"
grip = "29292b"
maple = "d9a971"
urethane = "ded1ae"
grain = {grip: (0.44, 6), olive: (0.092, 3), "432c2c": (0.14, 6), "c58a40": (0.09, 6)}
roughness = {
    grip: 0.94,
    olive: 0.91,
    woodland: 0.88,
    skin: 0.54,
    face_tint: 0.54,
    hair: 0.89,
    cap: 0.92,
    "432c2c": 0.95,
    "c58a40": 0.72,
    urethane: 0.51,
    maple: 0.62,
    deck_print.RED: 0.44,
}
metal = "a4abb2"


def complexion(mat):
    # Cylindrical UVs. Coordinates in radians around the face and millimetres up.
    import numpy as np

    v, u = np.mgrid[:256, :256]
    a = np.abs((u / 256 - 0.5) * 2 * pi)
    y = v - 125
    rng = np.random.default_rng(945)
    grain = rng.standard_normal(a.shape)

    def patch(x, h, w, d):
        return np.exp(-(((a - x) / w) ** 2) - ((y - h) / d) ** 2)

    rgba = np.ones((256, 256, 4), dtype=np.float32)
    rgb = rgba[:, :, :3]
    rgb[:] = list(bytes.fromhex(skin))
    rgb += patch(0.54, -25, 0.32, 17)[:, :, None] * (10, -5, -4)
    rgb -= patch(0.41, -3, 0.29, 10)[:, :, None] * (32, 31, 29)
    rgb -= patch(0.13, -41, 0.18, 4)[:, :, None] * (38, 35, 32)
    rgb -= patch(0.1, -69, 0.22, 4)[:, :, None] * (46, 45, 36)
    line = -86 + 36 * a * a + 6 * np.cos(a * 11) * np.exp(-a * 3)
    beard = np.clip((line - y + grain * 3) / 10 + 0.5, 0, 1)
    scalp = np.clip((a - 1.37 + grain * 0.021) * 14, 0, 1)
    moustache = patch(0.21, -55 - 15 * a, 0.29, 6)
    mask = np.maximum.reduce([beard, scalp, moustache])[:, :, None]
    rgb[:] = (
        rgb * (1 - mask) + (np.array(list(bytes.fromhex(hair))) + grain[:, :, None] * 12) * mask
    )
    rgb[:] = np.clip((rgb + grain[:, :, None] * 3) / 255, 0, 1)
    tex = bpy.data.images.new("Complexion", width=256, height=256, alpha=False)
    tex.pixels.foreach_set(rgba.ravel())
    tex.pack()
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = tex
    node.location = (-460, 280)
    tree.links.new(node.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])


def sculpt_head(head):
    # Chin to crown. The front half of each section follows the cheekbones,
    # recessed orbits, bridge and lips. Hair shares the skin boundary.
    sections = [
        (-119, 18, 30, 43),
        (-114, 35, 44, 37),
        (-103, 50, 59, 28),
        (-90, 60, 67, 19),
        (-79, 64, 71, 16),
        (-72, 66, 75, 14),
        (-66, 68, 73, 14),
        (-59, 69, 78, 12),
        (-50, 71, 81, 9),
        (-42, 73, 82, 6),
        (-37, 74, 84, 3),
        (-32, 75, 86, 1),
        (-25, 76, 88, -2),
        (-16, 77, 89, -4),
        (-7, 77, 88, -5),
        (0, 77, 89, -6),
        (9, 78, 93, -6),
        (16, 79, 96, -6),
        (24, 80, 96, -6),
        (38, 81, 95, -6),
        (65, 78, 91, -6),
        (92, 63, 76, -6),
        (112, 31, 38, -6),
    ]
    count = 64
    rings = []
    for h, w, d, offset in sections:
        ring = []
        for i in range(count):
            a = 2 * pi * i / count
            x = w * sin(a)
            z = offset + d * cos(a)
            if cos(a) > 0:

                def bulge(cx, cy, sx, sy, x=x, h=h):
                    return exp(-(((abs(x) - cx) / sx) ** 2) - ((h - cy) / sy) ** 2)

                z += (
                    25 * bulge(0, -34, 11, 11)
                    + 14 * bulge(0, -14, 9, 24)
                    + 9 * bulge(12, -38, 6, 6)
                )
                z += (
                    8 * bulge(41, -22, 23, 16) - 5 * bulge(31, -3, 15, 9) + 4 * bulge(34, 12, 23, 8)
                )
                z += 4 * bulge(0, -95, 22, 12) + 3 * bulge(10, -71, 16, 5)
            ring.append(pt(x * 0.001, h * 0.001, z * 0.001))
        rings.append(ring)
    bm = batch(head, face_tint)
    rows = [[bm.verts.new(p) for p in ring] for ring in rings]
    for lower, upper in itertools.pairwise(rows):
        for i in range(count):
            bm.faces.new([lower[i - 1], lower[i], upper[i], upper[i - 1]]).smooth = True
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    for s in (-1, 1):
        shape(head, skin, (s * 0.077, -0.019, -0.003), (0.025, 0.059, 0.037), "oval", "x", 0.27)
        shape(head, "894e42", (s * 0.087, -0.017, 0.001), (0.006, 0.035, 0.021))
        shape(head, hair, (s * 0.067, -0.023, -0.05), (0.032, 0.086, 0.055), "oval", "x", 0.26)
        shape(head, hair, (s * 0.031, 0.013, 0.081), (0.046, 0.008, 0.013), "oval", "z", -s * 0.11)
        shape(head, "894e42", (s * 0.03, -0.003, 0.074), (0.029, 0.008, 0.011))
        shape(head, ink, (s * 0.029, -0.004, 0.078), (0.008, 0.007, 0.006))
        shape(head, hair, (s * 0.01, -0.041, 0.103), (0.008, 0.004, 0.006))
    loft(
        head,
        cap,
        [
            (0.026, 0.091, 0.109, -0.004),
            (0.033, 0.094, 0.111, -0.004),
            (0.074, 0.093, 0.111, -0.006),
            (0.094, 0.088, 0.106, -0.006),
            (0.113, 0.074, 0.089, -0.007),
            (0.131, 0.047, 0.058, -0.009),
            (0.14, 0.014, 0.017, -0.009),
        ],
        32,
    )
    shape(head, cap, (0, 0.14, -0.009), (0.019, 0.01, 0.019))
    # Curved bill, dropping at both temples.
    bm = batch(head, cap)
    last = None
    for i in range(-14, 15):
        t = i / 14
        near = 0.043 + 0.043 * (1 - t * t)
        far = 0.049 + 0.137 * (1 - t * t) ** 0.54
        ring = [
            bm.verts.new(pt(0.09 * t, 0.041 - 0.02 * t * t - 0.12 * (z - 0.09) + dy, z))
            for z, dy in [(near, 0), (far, 0), (far, 0.006), (near, 0.006)]
        ]
        if last:
            for k in range(4):
                bm.faces.new((last[k - 1], last[k], ring[k], ring[k - 1])).smooth = True
        else:
            bm.faces.new(ring)
        last = ring
    bm.faces.new(last)
    for i in range(5):
        a = 2 * pi * i / 5
        shape(
            head,
            "d1b078",
            (0.011 * sin(a), 0.073 + 0.011 * cos(a), 0.105 - 0.002 * cos(a)),
            (0.008, 0.017, 0.005),
            "oval",
            "z",
            -a,
        )


def hand(fore, s):
    loft(
        fore,
        skin,
        [
            (-0.27, 0.023, 0.032, 0),
            (-0.303, 0.02, 0.031, 0),
            (-0.329, 0.024, 0.041, 0.002),
            (-0.357, 0.019, 0.042, 0.003),
            (-0.369, 0.014, 0.037, 0.003),
        ],
        16,
    )
    shape(fore, skin, (-s * 0.016, -0.338, 0.038), (0.029, 0.074, 0.031), "oval", "x", -0.52)
    shape(fore, skin, (-s * 0.026, -0.371, 0.056), (0.021, 0.044, 0.023), "oval", "z", -s * 0.28)
    for j, length in enumerate([0.057, 0.072, 0.078, 0.069]):
        z = (j - 1.5) * 0.019 + 0.004
        r = 0.0085 + 0.001 * sin(j)
        bm = batch(fore, skin)
        start = len(bm.verts)
        loft(
            fore,
            skin,
            [
                (-0.356 - t * length, r * w, r * w, z + t * (j - 1) * 0.003)
                for t, w in [(0, 1.05), (0.4, 1), (0.72, 0.86), (0.95, 0.76), (1, 0.42)]
            ],
            8,
        )
        for v in list(bm.verts)[start:]:
            t = (-v.co.z - 0.356) / length
            v.co.x += s * (0.005 - (0.033 - 0.004 * j) * t * t)


def clothes():
    rider = control("Rider")
    body = control("Jacket", rider, (0, 0.96, 0))
    loft(
        body,
        olive,
        [
            (-0.107, 0.083, 0.061, 0),
            (-0.088, 0.151, 0.101, 0),
            (-0.05, 0.184, 0.128, 0),
            (0.04, 0.19, 0.139, 0),
            (0.1, 0.17, 0.123, 0),
        ],
    )
    # The shell hangs past the waistband with a soft fold just above the hem.
    jacket = [
        (-0.111, 0.233, 0.176, 0),
        (-0.085, 0.241, 0.177, 0),
        (-0.059, 0.234, 0.169, -0.005),
        (-0.024, 0.237, 0.17, -0.004),
        (0.002, 0.224, 0.16, 0),
        (0.043, 0.235, 0.174, -0.005),
        (0.135, 0.227, 0.169, 0),
        (0.26, 0.222, 0.162, 0),
        (0.37, 0.239, 0.167, 0),
        (0.411, 0.25, 0.154, 0),
        (0.457, 0.227, 0.127, 0),
        (0.49, 0.149, 0.111, 0),
        (0.506, 0.091, 0.092, 0),
    ]
    loft(body, woodland, jacket, 32)
    for v in batch(body, woodland).verts:
        a = atan2(v.co.x, -v.co.y)
        h = v.co.z
        weight = (
            min(1, max(0, (h + 0.104) * 18)) * min(1, abs(a) * 3) * min(1, max(0, (0.46 - h) * 5))
        )
        r = 1 + weight * (
            0.038 * sin(7 * a + 4 * h) + 0.025 * cos(11 * a - 9 * h) + 0.024 * sin(4 * a + 36 * h)
        )
        v.co.x *= r
        v.co.y *= r
        v.co.z += weight * 0.015 * sin(3 * a + 14 * h)
    loft(
        body,
        trim,
        [
            (-0.109, 0.192, 0.141, 0),
            (-0.115, 0.235, 0.18, 0),
            (-0.095, 0.245, 0.182, 0),
            (-0.093, 0.22, 0.16, 0),
        ],
    )
    shape(body, woodland, (0, 0.449, -0.107), (0.368, 0.231, 0.204))
    shape(body, woodland, (0, 0.496, -0.083), (0.37, 0.152, 0.236))
    shape(body, skin, (0, 0.544, 0.029), (0.12, 0.18, 0.125), "tube")
    loft(
        body, trim, [(0.48, 0.13, 0.13, 0), (0.516, 0.105, 0.114, 0), (0.519, 0.065, 0.067, 0.022)]
    )
    # Bind the twin zipper tapes to the folds along the centre front.
    seam = [(y, rz + z + 0.003) for y, _, rz, z in jacket if y < 0.48] + [
        (0.48, 0.134),
        (0.52, 0.126),
    ]
    for (y, z), (yy, zz) in itertools.pairwise(seam):
        for color, w, d in [(trim, 0.019, 0), ("cca675", 0.004, 0.003)]:
            shape(
                body,
                color,
                (0, (y + yy) / 2, (z + zz) / 2 + d),
                (w, ((yy - y) ** 2 + (zz - z) ** 2) ** 0.5 + 0.002, 0.005),
                "box",
                "x",
                atan2(zz - z, yy - y),
            )
    shape(body, metal, (0, 0.46, 0.14), (0.012, 0.036, 0.009), "box")
    for s in (-1, 1):
        shape(body, trim, (s * 0.142, 0.073, 0.129), (0.011, 0.148, 0.022), "box", "z", -s * 0.31)
        shape(body, trim, (s * 0.023, -0.161, 0.177), (0.007, 0.16, 0.007), "tube", "z", s * 0.12)
        shape(body, metal, (s * 0.032, -0.241, 0.177), (0.008, 0.017, 0.009), "tube")
    head = control("Head", rider, (0, 1.595, 0.031))
    sculpt_head(head)
    for s, suffix in [(-1, "A"), (1, "B")]:
        x = s * 0.112
        upper = control("Sleeve" + suffix, rider, (s * 0.208, 1.37, 0))
        loft(
            upper,
            woodland,
            [
                (0.096, 0.045, 0.054, 0),
                (0.059, 0.102, 0.107, 0),
                (0, 0.121, 0.121, 0),
                (-0.076, 0.12, 0.12, 0),
                (-0.156, 0.116, 0.112, 0),
                (-0.201, 0.104, 0.104, 0),
                (-0.237, 0.116, 0.115, 0),
                (-0.292, 0.101, 0.1, 0),
                (-0.358, 0.05, 0.056, 0),
            ],
        )

        fore = control("Cuff" + suffix, rider, (s * 0.208, 1.07, 0))
        loft(
            fore,
            woodland,
            [
                (0.079, 0.053, 0.054, 0),
                (0.024, 0.101, 0.106, 0),
                (-0.06, 0.107, 0.105, 0),
                (-0.128, 0.098, 0.101, 0),
                (-0.171, 0.108, 0.107, 0),
                (-0.19, 0.093, 0.092, 0),
                (-0.216, 0.1, 0.103, 0),
                (-0.241, 0.092, 0.093, 0),
                (-0.263, 0.059, 0.059, 0),
            ],
        )
        loft(fore, trim, [(-0.241, 0.057, 0.058, 0), (-0.29, 0.049, 0.05, 0)])
        # Folds compress at the inside of the elbow and above the ribbed cuff.
        for segment in (upper, fore):
            for v in batch(segment, woodland).verts:
                h = v.co.z
                a = atan2(v.co.x, -v.co.y)
                r = 0.86 + 0.038 * sin(5 * a + 11 * h + s) + 0.024 * sin(3 * a - 45 * h)
                v.co.x *= r
                v.co.y *= r
                v.co.z += 0.013 * sin(a + s * h * 15) + 0.007 * cos(3 * a - 6 * h)
        hand(fore, s)
        foot = control("Sneaker" + suffix, rider, (x, 0.105, 0))
        low_top(foot, batch, shape, pt)
    flush()
    # Gather the shell above the thighs when crouching, including the zipper and drawcord.
    for obj in body.children:
        if obj.data.materials[0].name == olive or min(v.co.z for v in obj.data.vertices) > 0.26:
            continue
        for v in obj.data.vertices:
            # Let the side seams ride over the wide trouser legs even at rest.
            side = min(1, abs(v.co.x) / 0.13)
            slack = min(1, max(0, (0.19 - v.co.z) / 0.25))
            v.co.z += 0.029 * side * slack
            v.co.y *= 1 + 0.17 * side * slack
        obj.shape_key_add(name="Basis")
        fold = obj.shape_key_add(name="Gather")
        for v in fold.data:
            influence = min(1, max(0, (0.37 - v.co.z) / 0.485))
            v.co.z += influence * (0.147 + 0.04 * min(1, abs(v.co.x) / 0.17))
            v.co.x *= 1 + 0.09 * influence
            v.co.y *= 1 + 0.10 * influence
    pants(rider)
    return rider


def pants(rider):
    arm = bpy.data.armatures.new("Legs")
    rig = link(bpy.data.objects.new("Legs", arm), rider)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for s, suffix in [(-1, "A"), (1, "B")]:
        for label, y in [("Thigh", 0.96), ("Shin", 0.56)]:
            bone = arm.edit_bones.new(label + suffix)
            bone.head = pt(s * 0.112, y, 0)
            bone.tail = pt(s * 0.112, y - 0.4, 0)
    bpy.ops.object.mode_set(mode="OBJECT")
    for s, suffix in [(-1, "A"), (1, "B")]:
        parent = control("Chinos" + suffix, rider, (s * 0.112, 0, 0))
        loft(
            parent,
            olive,
            [
                (0.184, 0.082, 0.097, -0.035),
                (0.2, 0.085, 0.103, -0.035),
                (0.226, 0.103, 0.115, -0.027),
                (0.25, 0.089, 0.099, -0.023),
                (0.302, 0.11, 0.115, -0.018),
                (0.334, 0.105, 0.106, -0.009),
                (0.359, 0.098, 0.101, -0.008),
                (0.38, 0.104, 0.11, -0.002),
                (0.408, 0.108, 0.114, 0),
                (0.483, 0.113, 0.121, 0),
                (0.514, 0.107, 0.119, 0.003),
                (0.535, 0.11, 0.123, 0.007),
                (0.557, 0.12, 0.132, 0.007),
                (0.599, 0.114, 0.124, 0.006),
                (0.638, 0.12, 0.132, 0.004),
                (0.664, 0.112, 0.127, 0.002),
                (0.685, 0.119, 0.133, 0.003),
                (0.72, 0.129, 0.143, 0),
                (0.859, 0.115, 0.124, 0),
                (0.929, 0.097, 0.107, 0),
                (0.975, 0.085, 0.086, 0),
            ],
            32,
        )
        # Slope the folds over the instep and twist the fabric down each leg.
        for v in batch(parent, olive).verts:
            h = v.co.z
            a = atan2(v.co.x, -v.co.y)
            v.co.z += 0.017 * sin(a + s * h * 21) * max(0, 1 - abs(h - 0.26) / 0.095)
            ripple = 1 + 0.032 * sin(5 * a + 8 * h + s) + 0.018 * cos(9 * a - 5 * h)
            wrinkles = exp(-(((h - 0.29) / 0.10) ** 2)) + exp(-(((h - 0.56) / 0.15) ** 2))
            v.co.z += 0.021 * wrinkles * sin(2 * a + 18 * h + s)
            ripple *= (
                0.92 + 0.047 * sin(3 * a - 13 * h + s) + wrinkles * 0.043 * sin(3 * a + 69 * h + s)
            )
            v.co.x *= ripple
            v.co.y *= ripple
        flush()
        mesh = parent.children[0]
        mesh.parent = rig
        for v in mesh.data.vertices:
            v.co.x += s * 0.112
        bpy.data.objects.remove(parent, do_unlink=True)
        thigh, shin = [mesh.vertex_groups.new(name=n + suffix) for n in ("Thigh", "Shin")]
        for v in mesh.data.vertices:
            w = max(0, min(1, (v.co.z - 0.467) / 0.186))
            thigh.add([v.index], w, "REPLACE")
            shin.add([v.index], 1 - w, "REPLACE")
        mesh.modifiers.new("Knee blend", "ARMATURE").object = rig


def board():
    deck = control("Board", pos=(0, 0.09, 0))

    # Sample the kicks more densely at the tips. Only the two exposed
    # surfaces need interior vertices. Each veneer uses the perimeter.
    def surface(t, across, height):
        x = 0.405 * sin(t * pi / 2)
        w = 0.11 * max(0.0001, 1 - (max(0, abs(x) - 0.295) / 0.11) ** 2) ** 0.5
        u = max(0, abs(x) - 0.275)
        kick = (0.39 if x > 0 else 0.34) * u * u / (u + 0.035)
        cup = 0.0055 * across**2 * (w / 0.11) ** 2
        return pt(x, height + kick + cup, w * across)

    for color, h in [(grip, 0.015), (deck_print.RED, -0.001)]:
        bm = batch(deck, color)
        last = None
        for i in range(-40, 41):
            ring = [bm.verts.new(surface(i / 40, k / 6, h)) for k in range(-6, 7)]
            if last:
                for j in range(1, len(ring)):
                    face = [last[j - 1], last[j], ring[j], ring[j - 1]]
                    bm.faces.new(face if h > 0 else face[::-1]).smooth = True
            last = ring
    outline = [(i / 40, -1) for i in range(-40, 41)] + [(i / 40, 1) for i in range(40, -41, -1)]
    for i, color in enumerate([deck_print.RED, maple, "874130", maple, "874130", maple, grip]):
        bm = batch(deck, color)
        lo, hi = [-0.001, 0, 0.003, 0.005, 0.008, 0.01, 0.0135, 0.015][i : i + 2]
        rings = [[bm.verts.new(surface(t, a, h)) for t, a in outline] for h in [lo, hi]]
        for k in range(len(outline)):
            bm.faces.new((rings[0][k - 1], rings[0][k], rings[1][k], rings[1][k - 1])).smooth = True
    for s in (-1, 1):
        x = s * 0.265
        shape(deck, metal, (x, -0.005, 0), (0.07, 0.009, 0.06), "box")
        shape(deck, metal, (x + s * 0.018, -0.029, 0), (0.021, 0.055, 0.027), "box", "z", -s * 0.53)
        shape(deck, ink, (x - s * 0.015, -0.029, 0), (0.026, 0.04, 0.026), "tube", "z", s * 0.22)
        shape(deck, metal, (x - s * 0.019, -0.046, 0), (0.031, 0.005, 0.031), "tube")
        shape(deck, metal, (x, -0.049, 0), (0.032, 0.032, 0.107))
        shape(deck, metal, (x, -0.06, 0), (0.018, 0.19, 0.018), "tube", "x", pi / 2)
        for side in (-1, 1):
            for dx in [-0.022, 0.022]:
                shape(deck, ink, (x + dx, 0.0154, side * 0.021), (0.009, 0.001, 0.009), "tube")
                shape(deck, metal, (x + dx, -0.011, side * 0.021), (0.009, 0.008, 0.009), "tube")
            wheel = control(
                "Roller" + str(2 * (s > 0) + (side > 0)), deck, (x, -0.06, side * 0.089)
            )
            # Rounded shoulders and a recessed bearing seat around each axle.
            bm = batch(wheel, urethane)
            last = None
            for z, r in [
                (-18, 10),
                (-18, 23),
                (-16, 28),
                (-12, 30),
                (12, 30),
                (16, 28),
                (18, 23),
                (18, 17),
                (14, 13),
                (14, 10),
                (-18, 10),
            ]:
                ring = [
                    bm.verts.new(
                        pt(
                            r * 0.001 * cos(j * pi / 12),
                            r * 0.001 * sin(j * pi / 12),
                            side * z * 0.001,
                        )
                    )
                    for j in range(24)
                ]
                if last:
                    for j in range(24):
                        bm.faces.new((last[j - 1], last[j], ring[j], ring[j - 1])).smooth = True
                last = ring
            shape(wheel, ink, (0, 0, 0), (0.022, 0.031, 0.022), "tube", "x", pi / 2)
            shape(wheel, metal, (0, 0, side * 0.017), (0.014, 0.009, 0.014), "tube", "x", pi / 2)
    flush()
    return deck


def detail(scene):
    room = control("Services")
    # Utility conduits, hangers, cable trays and painted wall wayfinding.
    for z in (-2.44, -2.27, 1.9, 2.03):
        shape(
            room,
            "933c2b" if z < 0 else metal,
            (0, 3.051, z),
            (0.076, 35, 0.076),
            "tube",
            "z",
            pi / 2,
        )
        for x in range(-14, 15, 2):
            shape(room, ink, (x, 3.051, z), (0.096, 0.048, 0.096), "tube", "z", pi / 2)
            shape(room, ink, (x, 3.16, z), (0.021, 0.2, 0.021), "box")
    for x in range(-15, 16, 6):
        for z in [-3, 5]:
            for dx in [-0.24, 0.24]:
                shape(room, ink, (x + dx, 0.38, z + 0.3), (0.059, 0.71, 0.04), "box")
                for i in range(3):
                    shape(
                        room,
                        "f6bd42",
                        (x + dx, 0.22 + i * 0.187, z + 0.326),
                        (0.059, 0.08, 0.013),
                        "box",
                        "z",
                        0.18,
                    )
            shape(room, "936351", (x, 1.02, z), (0.59, 0.045, 0.59), "box")
            shape(room, ink, (x, 2.36, z + 0.298), (0.46, 0.395, 0.019), "box")
            # Original bay numbers from a seven-segment stencil.
            for n, digit in enumerate([0, (x + 21) // 6]):
                for k in ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg"][digit]:
                    dx, dy = {
                        "a": (0, 1),
                        "b": (1, 0.5),
                        "c": (1, -0.5),
                        "d": (0, -1),
                        "e": (-1, -0.5),
                        "f": (-1, 0.5),
                        "g": (0, 0),
                    }[k]
                    shape(
                        room,
                        cream,
                        (x + (n - 0.5) * 0.177 + dx * 0.059, 2.36 + dy * 0.127, z + 0.311),
                        (0.11 if dx == 0 else 0.024, 0.024 if dx == 0 else 0.12, 0.008),
                        "box",
                    )
        for side in (-1, 1):
            shape(room, "5c6061", (x + side * 1.5, 0.071, -9.6), (1.6, 0.142, 0.25), "box")
            for offset in [-0.57, 0, 0.57]:
                shape(
                    room,
                    "ca983c",
                    (x + side * 1.5 + offset, 0.077, -9.58),
                    (0.25, 0.142, 0.25),
                    "box",
                )
    for x in range(-15, 16, 3):
        shape(room, "859b9e", (x, 2.57, -7), (1.5, 0.055, 0.17), "box")
        for dx in [-0.55, 0.55]:
            shape(room, ink, (x + dx, 2.91, -7), (0.012, 0.69, 0.012), "box")
    for z in [-4.3, -7.2]:
        for x in range(-14, 15, 3):
            shape(room, ink, (x, 3.12, z), (1.85, 0.13, 0.18), "box")
            shape(room, "fff1cd", (x, 3.03, z), (1.82, 0.05, 0.135), "box")
    for z in [-1.6, 1.7]:
        shape(room, "534e49", (0, 0.001, z), (32, 0.002, 0.013), "box")
    stand = control("TripodMount")
    for x, y, z, w, h, d, c in [
        (0, 0.975, 3.1, 0.07, 0.045, 0.06, metal),
        (0, 0.93, 3.1, 0.105, 0.065, 0.066, ink),
        (0, 1.099, 3.1, 0.054, 0.017, 0.041, ink),
        (0, 1.04, 3.113, 0.174, 0.086, 0.005, "4d7282"),
        (0, 1.055, 3.086, 0.034, 0.034, 0.008, metal),
        (0, 1.055, 3.081, 0.025, 0.025, 0.004, ink),
        (0.065, 1.06, 3.117, 0.012, 0.012, 0.004, "ff5933"),
    ]:
        shape(stand, c, (x, y, z), (w, h, d), "box")
    for i in range(3):
        a, b = (
            pt(0, 0.76, 3.1),
            pt(0.4 * cos(2 * pi * i / 3), 0.015, 3.1 + 0.4 * sin(2 * pi * i / 3)),
        )
        for fraction, radius, depth, color in [
            (0.25, 0.021, 0.36, "505f69"),
            (0.49, 0.026, 0.057, rust),
            (0.97, 0.025, 0.045, ink),
        ]:
            p = a.lerp(b, fraction)
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=radius, depth=depth, location=p)
            part = bpy.context.object
            part.name = "TripodCollar"
            part.parent = stand
            part.rotation_euler = (a - b).to_track_quat("Z", "Y").to_euler()
            part.data.materials.append(material(color))
    flush()
    for name in ["Bands", "Beams", "Piers", "Base", "Phone", "Post"]:
        obj = scene.objects[name]
        mod = obj.modifiers.new("Painted edge", "BEVEL")
        mod.width = 0.004 if name in ["Phone", "Post"] else 0.014
        mod.segments = 2
