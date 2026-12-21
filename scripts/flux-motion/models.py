"""Model in metres using Y-up triples. Convert to Blender coordinates on creation."""

import itertools
from math import atan2, cos, pi, sin

import bmesh
import bpy
import deck_print
from mathutils import Vector
from wardrobe import low_top, print_material, wrap_print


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
    node.inputs["Roughness"].default_value = 0.67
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
        mesh.materials.append(material(color))
        link(bpy.data.objects.new(name, mesh), parent)
    groups.clear()


def shape(parent, color, pos, size, kind="oval", axis=None, angle=0):
    bm = batch(parent, color)
    if kind == "oval":
        verts = bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=0.5)["verts"]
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
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])


ink = "152230"
hair = "543528"
skin = "d08b67"
light = "e9ad83"
cream = "f5ebd7"
woodland = "604239"
trim = "352f30"
cap = "202126"
rust = "9a301c"
olive = "61604d"
teal = "388489"
metal = "a4abb2"


def clothes():
    rider = control("Rider")
    body = control("Jacket", rider, (0, 0.96, 0))
    loft(
        body, olive, [(-0.143, 0.142, 0.118, 0), (-0.088, 0.183, 0.137, 0), (0.09, 0.168, 0.125, 0)]
    )
    # The shell hangs past the waistband with a soft fold just above the hem.
    jacket = [
        (-0.112, 0.234, 0.175, 0),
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
    loft(body, trim, [(-0.115, 0.235, 0.177, 0), (-0.097, 0.242, 0.179, 0)])
    shape(body, woodland, (0, 0.449, -0.107), (0.368, 0.231, 0.204))
    shape(body, woodland, (0, 0.496, -0.083), (0.37, 0.152, 0.236))
    shape(body, skin, (0, 0.522, 0.023), (0.146, 0.166, 0.155), "tube")
    loft(body, trim, [(0.48, 0.13, 0.13, 0), (0.52, 0.118, 0.123, 0)])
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
    loft(
        head,
        skin,
        [
            (-0.124, 0.047, 0.048, 0.048),
            (-0.097, 0.078, 0.073, 0.031),
            (-0.04, 0.098, 0.104, 0.01),
            (0.052, 0.109, 0.115, 0.004),
            (0.115, 0.093, 0.092, 0),
        ],
    )
    shape(head, hair, (0, 0.035, -0.028), (0.231, 0.24, 0.221))
    shape(head, light, (0, -0.032, 0.113), (0.039, 0.052, 0.044))
    loft(
        head,
        hair,
        [
            (-0.137, 0.036, 0.045, 0.045),
            (-0.113, 0.069, 0.069, 0.036),
            (-0.078, 0.091, 0.087, 0.023),
            (-0.057, 0.097, 0.083, 0.012),
        ],
    )
    shape(head, hair, (0, -0.061, 0.107), (0.081, 0.018, 0.021))
    shape(head, cream, (0, -0.077, 0.111), (0.044, 0.008, 0.005))
    for s in (-1, 1):
        shape(head, light, (s * 0.101, -0.016, 0), (0.042, 0.064, 0.04))
        shape(head, ink, (s * 0.043, -0.004, 0.108), (0.014, 0.019, 0.016))
        shape(head, hair, (s * 0.044, 0.02, 0.108), (0.049, 0.009, 0.012), "box", "z", s * 0.14)
        for j in range(4):
            shape(
                head, hair, (s * 0.095, 0.03 - j * 0.018, -0.015 - j * 0.02), (0.055, 0.078, 0.067)
            )
    loft(
        head,
        cap,
        [
            (0.038, 0.128, 0.139, 0),
            (0.08, 0.128, 0.141, 0),
            (0.106, 0.122, 0.136, 0),
            (0.163, 0.088, 0.096, 0),
            (0.185, 0.031, 0.034, 0),
        ],
    )
    shape(head, cap, (0, 0.046, 0.128), (0.207, 0.021, 0.215), "oval", "x", 0.13)
    # Small embroidered gold sprig on the front of the cap.
    for i in range(5):
        a = 2 * pi * i / 5
        shape(
            head,
            "d1b078",
            (0.014 * sin(a), 0.101 + 0.014 * cos(a), 0.137),
            (0.011, 0.024, 0.007),
            "oval",
            "z",
            -a,
        )
    shape(head, cream, (0, 0.101, 0.142), (0.012, 0.012, 0.006))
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
        shape(fore, skin, (0, -0.331, 0), (0.078, 0.132, 0.096))
        shape(
            fore, light, (-s * 0.033, -0.345, 0.039), (0.036, 0.079, 0.038), "oval", "z", -s * 0.37
        )
        for j in range(4):
            shape(
                fore,
                light,
                (s * 0.012, -0.395, (j - 1.5) * 0.021),
                (0.025, 0.079 - abs(j - 1) * 0.01, 0.021),
                "oval",
                "z",
                -s * 0.22,
            )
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
            v.co.z += 0.045 * side * slack
            v.co.y *= 1 + 0.17 * side * slack
        obj.shape_key_add(name="Basis")
        fold = obj.shape_key_add(name="Gather")
        for v in fold.data:
            influence = min(1, max(0, (0.37 - v.co.z) / 0.485))
            v.co.z += influence * (0.195 + 0.055 * min(1, abs(v.co.x) / 0.17))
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
                (0.193, 0.088, 0.097, -0.035),
                (0.21, 0.091, 0.103, -0.035),
                (0.242, 0.111, 0.115, -0.027),
                (0.265, 0.093, 0.099, -0.023),
                (0.302, 0.11, 0.115, -0.018),
                (0.334, 0.105, 0.106, -0.009),
                (0.408, 0.108, 0.114, 0),
                (0.483, 0.113, 0.121, 0),
                (0.514, 0.107, 0.119, 0.003),
                (0.557, 0.12, 0.132, 0.007),
                (0.599, 0.114, 0.124, 0.006),
                (0.638, 0.12, 0.132, 0.004),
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
            w = max(0, min(1, (v.co.z - 0.487) / 0.146))
            thigh.add([v.index], w, "REPLACE")
            shin.add([v.index], 1 - w, "REPLACE")
        mesh.modifiers.new("Knee blend", "ARMATURE").object = rig


def board():
    deck = control("Board", pos=(0, 0.09, 0))
    # Concave maple deck with raised kicks, rounded tips and contrasting grip.
    for color, low, high in [
        ("eeb668", -0.009, 0.008),
        (ink, 0.008, 0.015),
        (deck_print.RED, -0.011, -0.009),
    ]:
        bm = batch(deck, color)
        last = None
        for i in range(97):
            x = 0.405 * (i / 48 - 1)
            w = 0.11 * max(0.001, 1 - (max(0, abs(x) - 0.295) / 0.11) ** 2) ** 0.5
            kick = max(0, abs(x) - 0.285) * (0.34 if x > 0 else 0.30)
            ring = [
                bm.verts.new(pt(x, h + kick + 0.006 * (w * j / 0.11) ** 2, w * j))
                for h, d in [(low, 1), (high, -1)]
                for j in [d * k / 4 for k in range(-4, 5)]
            ]
            if last:
                for j in range(len(ring)):
                    bm.faces.new([last[j - 1], last[j], ring[j], ring[j - 1]])
            else:
                bm.faces.new(ring)
            last = ring
        bm.faces.new(last)
    for s in (-1, 1):
        x = s * 0.265
        shape(deck, metal, (x, -0.024, 0), (0.064, 0.029, 0.067), "box")
        shape(deck, ink, (x, -0.042, 0), (0.035, 0.027, 0.035), "tube")
        shape(deck, metal, (x, -0.06, 0), (0.021, 0.196, 0.021), "tube", "x", pi / 2)
        for side in (-1, 1):
            for dx in [-0.019, 0.019]:
                shape(deck, metal, (x + dx, 0.015, side * 0.025), (0.009, 0.004, 0.009), "tube")
            wheel = control(
                "Roller" + str(2 * (s > 0) + (side > 0)), deck, (x, -0.06, side * 0.089)
            )
            for color, r, d in [(cream, 0.06, 0.037), (teal, 0.036, 0.038), (metal, 0.016, 0.04)]:
                shape(wheel, color, (0, 0, 0), (r, d, r), "tube", "x", pi / 2)
            shape(wheel, ink, (0, 0.023, 0), (0.006, 0.039, 0.006), "tube", "x", pi / 2)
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
