"""Model in metres using Y-up triples. Convert to Blender coordinates on creation."""

import itertools
import random
from math import atan2, cos, exp, pi, sin

import bmesh
import bpy
import deck_print
from mathutils import Matrix, Vector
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
    if color in ["a4abb2", "505f69", "343b41", "ca8849"]:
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
        if color == olive and parent.name.startswith("Chinos"):
            bmesh.ops.subdivide_edges(
                bm, edges=list(bm.edges), cuts=1, use_grid_fill=True, smooth=0.65
            )
        if parent.name == "Board" and color == metal:
            # Round the casting edges so highlights travel across them in a flip.
            bm.normal_update()
            edges = [
                e for e in bm.edges if e.is_manifold and e.calc_face_angle() > 0.65
            ]
            bmesh.ops.bevel(
                bm,
                geom=edges,
                offset=0.0012,
                segments=2,
                affect="EDGES",
                clamp_overlap=True,
            )
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        # Blender may enumerate sphere faces differently between background runs.
        bm.verts.index_update()
        ordered = sorted(
            bm.faces, key=lambda f: tuple(sorted(v.index for v in f.verts))
        )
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
            bm.verts.new(
                pt(rx * cos(i * 2 * pi / count), y, z + rz * sin(i * 2 * pi / count))
            )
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
hair = "493026"
skin = "d79981"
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
grain = {
    cap: (0.085, 5),
    hair: (0.13, 8),
    grip: (0.5, 5),
    maple: (0.12, 8),
    urethane: (0.062, 9),
    olive: (0.063, 5),
    "555443": (0.062, 5),
    "5b5b46": (0.061, 5),
    "432c2c": (0.14, 6),
    "c58a40": (0.09, 6),
}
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

    v, u = np.mgrid[:512, :1024]
    a = np.abs((u / 1024 - 0.5) * 2 * pi)
    y = v / 2 - 125
    rng = np.random.default_rng(945)
    grain = rng.standard_normal(a.shape)

    def patch(x, h, w, d):
        return np.exp(-(((a - x) / w) ** 2) - ((y - h) / d) ** 2)

    rgba = np.ones((512, 1024, 4), dtype=np.float32)
    rgb = rgba[:, :, :3]
    rgb[:] = list(bytes.fromhex(skin))
    rgb += patch(0.54, -25, 0.32, 17)[:, :, None] * (10, -5, -4)
    rgb -= patch(0.41, -3, 0.29, 10)[:, :, None] * (32, 31, 29)
    rgb -= patch(0.13, -41, 0.18, 4)[:, :, None] * (38, 35, 32)
    rgb -= patch(0.1, -69, 0.22, 4)[:, :, None] * (46, 45, 36)

    def paint(color, opacity):
        rgb[:] += (np.array(color) - rgb) * np.clip(opacity, 0, 1)[:, :, None]

    # Work in the same angular coordinates as the sculpt, keeping the eyelids
    # and brows on the skin even at glancing camera angles.
    eye = (a - 0.41) / 0.205
    lid = y + 3 - 0.64 * eye
    arch = np.maximum(0, 1 - eye**2)
    paint((130, 75, 60), patch(0.41, 5 - 5 * eye**2, 0.216, 1.3) * 0.65)
    paint((140, 83, 70), patch(0.41, -11 + 2 * eye**2, 0.19, 1.2) * 0.45)
    opening = (abs(eye) < 1) & (lid < 3.7 * arch) & (lid > -3.2 * arch)
    paint((198, 178, 164), opening)
    iris = np.hypot((a - 0.397) * 76, y + 4.1)
    paint((49, 43, 33), opening & (iris < 6))
    paint((98, 103, 84), opening & (iris < 5))
    paint((27, 23, 24), opening & (iris < 2.8))
    paint((247, 235, 222), opening * patch(0.42, -1.7, 0.013, 0.78))
    paint((61, 35, 28), patch(0.41, -3 + 0.64 * eye + 3.7 * arch, 0.206, 1.05))
    paint(
        (62, 38, 28),
        patch(0.41, 13 + 2 * eye - 4 * eye**2, 0.27, 3.8) * (0.96 + 0.18 * grain),
    )
    paint((65, 30, 26), patch(0.13, -41 + 12 * (a - 0.13), 0.062, 1.85))
    paint((159, 79, 70), patch(0.04, -69, 0.34, 5))
    paint((66, 32, 28), patch(0, -68 - 0.8 * np.cos(a * 18) - 22 * a * a, 0.36, 1.05))
    paint((231, 161, 146), patch(0.06, -72, 0.22, 1.7) * 0.7)

    # Displace the hairline along curved strands. The moustache sweeps
    # outwards from the philtrum and thins around the corners of the lips.
    line = -106 + 54 * a**1.55
    beard = np.clip((line - y) / 16 + 0.55, 0, 1)
    scalp = np.clip((a - 1.36 + grain * 0.022) * 12, 0, 1)
    moustache = patch(0.16, -54 - 42 * a * a, 0.355, 8) + 0.82 * patch(
        0.42, -67, 0.095, 11
    )
    chin = patch(0.035, -85, 0.145, 10)
    mask = np.maximum.reduce(
        [beard, scalp, moustache, chin, 0.45 * patch(0.87, -54, 0.26, 29)]
    )
    strand = (
        a * 76
        + 0.12 * y * np.exp(-(((y + 60) / 24) ** 2))
        + 0.55 * np.sin(0.18 * y + 6 * a)
    )
    fibres = np.interp(strand, np.arange(-60, 300, 0.36), rng.standard_normal(1000))
    paint(
        np.array(list(bytes.fromhex(hair))) + (grain * 10 + fibres * 14)[:, :, None],
        mask * (1 + 0.21 * fibres + 0.2 * grain),
    )
    rgb[:] = np.clip((rgb + grain[:, :, None] * 3) / 255, 0, 1)
    tex = bpy.data.images.new("Complexion", width=1024, height=512, alpha=False)
    tex.pixels.foreach_set(rgba.ravel())
    tex.pack()
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = tex
    node.location = (-460, 280)
    tree.links.new(
        node.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"]
    )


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
        (-68, 67, 72, 14),
        (-66, 68, 73, 14),
        (-59, 69, 78, 12),
        (-50, 71, 81, 9),
        (-42, 73, 82, 6),
        (-37, 74, 84, 3),
        (-32, 75, 86, 1),
        (-25, 76, 88, -2),
        (-16, 77, 89, -4),
        (-9, 77, 88, -5),
        (-6, 77, 88, -5),
        (-3, 77, 88, -5),
        (0, 77, 89, -6),
        (3, 77, 90, -6),
        (9, 78, 93, -6),
        (16, 79, 96, -6),
        (24, 80, 96, -6),
        (38, 81, 95, -6),
        (65, 78, 91, -6),
        (92, 63, 76, -6),
        (112, 31, 38, -6),
    ]
    count = 112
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
                    25 * bulge(0, -34, 12, 10)
                    + 14 * bulge(0, -14, 9, 24)
                    + 11 * bulge(13, -38, 6, 6)
                )
                z += (
                    8 * bulge(41, -22, 23, 16)
                    - 5 * bulge(31, -3, 15, 9)
                    + 4 * bulge(34, 12, 23, 8)
                )
                z += (
                    4 * bulge(31, -3, 14, 5)
                    - 1.4 * bulge(30, 4, 18, 3)
                    + 2 * bulge(8, -63, 19, 4)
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
    # Stubble breaks up the chin silhouette. Interpolate roots directly on
    # the face sections and comb the moustache toward the lip corners.
    rng = random.Random(310)
    whiskers = batch(head, hair)
    for _ in range(3800):
        i = rng.randrange(-21, 21)
        j = rng.randrange(10)
        u, v = rng.random(), rng.random()
        a = (i + u) * 2 * pi / count
        root = (
            rings[j][i]
            .lerp(rings[j][i + 1], u)
            .lerp(rings[j + 1][i].lerp(rings[j + 1][i + 1], u), v)
        )
        h = root.z * 1000
        lip = abs(a) < 0.46 and abs(h + 55 + 38 * a * a) < 6
        if not lip and h > -105 + 53 * abs(a) ** 1.55 + rng.gauss(0, 4):
            continue
        length = rng.uniform(0.002, 0.006)
        tip = root + pt(
            (a * 1.6 if lip else 0.22 * sin(a)) * length, -length, 0.0025 * cos(a)
        )
        tangent = pt(0.00045 * cos(a), 0, -0.00045 * sin(a))
        whiskers.faces.new(
            [whiskers.verts.new(p) for p in (root - tangent, root + tangent, tip)]
        )

    for s in (-1, 1):
        shape(
            head,
            skin,
            (s * 0.077, -0.019, -0.003),
            (0.025, 0.059, 0.037),
            "oval",
            "x",
            0.27,
        )
        shape(head, "894e42", (s * 0.087, -0.017, 0.001), (0.006, 0.035, 0.021))
        shape(
            head,
            hair,
            (s * 0.067, -0.023, -0.05),
            (0.032, 0.086, 0.055),
            "oval",
            "x",
            0.26,
        )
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
    # Off-white embroidery follows the slope of the front panel.
    for row in range(5):
        for j in range(5 - row):
            x = (j - (4 - row) * 0.5) * 0.006
            shape(
                head,
                cream,
                (x, 0.051 + row * 0.007, 0.106 - 0.0006 * row),
                (0.0045, 0.0045, 0.003),
            )
    for j in range(13):
        a = (j - 6) * 0.32
        shape(
            head,
            cream,
            (0.019 * sin(a), 0.062 + 0.022 * cos(a), 0.104),
            (0.002, 0.011, 0.003),
            "oval",
            "z",
            -a,
        )
    # Layered locks tucked behind the ears with a loose curl at the nape.
    for j in range(25):
        a = (j - 12) * 0.102
        bm = batch(head, hair if j % 4 else "5c4030")
        last = None
        for k, r in enumerate([0.017, 0.02, 0.018, 0.016, 0.013, 0.008, 0.002]):
            t = k / 6
            angle = a + 0.049 * sin(7 * t + j)
            length = 0.159 - 0.034 * abs(a) + 0.012 * sin(j * 4)
            radius = (
                0.084
                - 0.028 * (1 - t) ** 5
                + 0.013 * cos(a)
                + 0.007 * sin(6 * t + j)
                - 0.024 * t
                + 0.028 * t**5
            )
            ring = [
                bm.verts.new(
                    pt(
                        (radius + r * cos(i * pi / 4)) * sin(angle)
                        + r * sin(i * pi / 4) * cos(angle),
                        0.038 - length * t,
                        -(radius + r * cos(i * pi / 4)) * cos(angle)
                        + r * sin(i * pi / 4) * sin(angle),
                    )
                )
                for i in range(8)
            ]
            if last:
                for i in range(8):
                    bm.faces.new(
                        [last[i - 1], last[i], ring[i], ring[i - 1]]
                    ).smooth = True
            last = ring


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
    shape(
        fore,
        skin,
        (-s * 0.016, -0.338, 0.038),
        (0.029, 0.074, 0.031),
        "oval",
        "x",
        -0.52,
    )
    shape(
        fore,
        skin,
        (-s * 0.026, -0.371, 0.056),
        (0.021, 0.044, 0.023),
        "oval",
        "z",
        -s * 0.28,
    )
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
    seat = control("Seat", rider, (0, 0.96, 0))
    # Dropped seat with rippled cloth, patch pockets and folded pocket lips.
    # All bands share the same section function so they follow the folds.
    sections = [
        (-0.252, 0.046, 0.039, 0),
        (-0.234, 0.118, 0.077, 0),
        (-0.196, 0.167, 0.107, -0.008),
        (-0.167, 0.17, 0.126, -0.01),
        (-0.129, 0.189, 0.133, -0.011),
        (-0.09, 0.193, 0.139, -0.012),
        (-0.065, 0.194, 0.142, -0.009),
        (-0.056, 0.198, 0.142, -0.008),
        (-0.02, 0.184, 0.129, 0.004),
        (0.036, 0.178, 0.113, 0.012),
        (0.075, 0.15, 0.084, 0.021),
    ]

    def seat_point(row, i, depth):
        h, w, d, z = sections[row]
        a = pi * i / 24
        fold = 0.004 * sin(11 * a + 9 * h) + 0.003 * cos(5 * a + 43 * h)
        seam = -0.007 * exp(-((sin(a) / 0.08) ** 2))
        return pt(
            (w + fold + depth) * sin(a),
            h + 0.005 * sin(4 * a + 11 * h),
            z
            - (d + fold + seam + depth) * cos(a)
            - (0.025 + 0.109 * sin(a) ** 2)
            * max(0, cos(a)) ** 2
            * min(1, max(0, (0.025 - h) / 0.10)),
        )

    def panel(color, indices, rows, depth):
        bm = batch(seat, color)
        last = None
        for row in rows:
            ring = [bm.verts.new(seat_point(row, i, depth)) for i in indices]
            if last:
                for k in range(1, len(ring)):
                    bm.faces.new(
                        [last[k - 1], last[k], ring[k], ring[k - 1]]
                    ).smooth = True
            last = ring

    panel(olive, range(-24, 25), range(len(sections)), 0)
    bm = batch(seat, olive)
    bm.faces.new(list(bm.verts)[:48])

    # Sample the same curved surface for the folded edges, seams and label.
    def patch(color, side, u0, u1, v0, v1, depth, cols=12, rows=8):
        bm = batch(seat, color)
        last = None
        for j in range(rows + 1):
            v = v0 + (v1 - v0) * j / rows
            row = 2.85 + 4.85 * v
            ring = []
            for k in range(cols + 1):
                u = u0 + (u1 - u0) * k / cols
                corner = 0.075 * max(0, 1 - v / 0.115) ** 2
                index = side * (1.3 + 7.1 * (u + corner * (1 - 2 * u)))
                lo = int(row)
                p = seat_point(lo, index, depth).lerp(
                    seat_point(lo + 1, index, depth), row - lo
                )
                ring.append(bm.verts.new(p))
            if last:
                for k in range(cols):
                    quad = [last[k], last[k + 1], ring[k + 1], ring[k]]
                    bm.faces.new(quad if side < 0 else quad[::-1]).smooth = True
            last = ring

    for side in (-1, 1):
        patch("555443", side, 0, 1, 0, 1, 0.005)
        patch("5b5b46", side, 0, 1, 0.855, 1, 0.007, rows=2)
        for u in (0.012, 0.976):
            patch("726e55", side, u, u + 0.012, 0.018, 0.994, 0.009, 1)
        for v in (0.015, 0.86, 0.984):
            patch("726e55", side, 0.02, 0.98, v, v + 0.011, 0.009, rows=1)

    # The right-hand patch has a pressed border and a small stacked mark.
    patch("ac7146", -1, 0.31, 0.79, 0.365, 0.605, 0.009, 6, 3)
    patch("75442c", -1, 0.33, 0.77, 0.38, 0.59, 0.010, 6, 3)
    patch("b78050", -1, 0.346, 0.754, 0.398, 0.574, 0.011, 6, 3)
    for i in range(3):
        patch(
            "75442c",
            -1,
            0.486 + 0.017 * i,
            0.60,
            0.526 - 0.026 * i,
            0.544 - 0.026 * i,
            0.013,
            3,
            1,
        )
    for i in range(6):
        u = 0.433 + i * 0.04
        patch("75442c", -1, u, u + 0.02, 0.427, 0.447, 0.013, 1, 1)

    # Twin lines of stitching down the centre back.
    for side in (-1, 1):
        panel("726e55", [side * 0.13, side * 0.22], range(1, 10), 0.004)
    for (parent, _), bm in groups.items():
        if parent == seat:
            for v in bm.verts:
                v.co.x *= 0.89
                v.co.y *= 0.75

    # Flat black woven waist tape, with one return loop and a longer free end.
    def webbing(points, width):
        bm = batch(seat, "17171a")
        last = None
        for j, (x, y, z) in enumerate(points):
            dx, dy, _ = tuple(
                b - a
                for a, b in zip(
                    points[max(0, j - 1)],
                    points[min(len(points) - 1, j + 1)],
                    strict=True,
                )
            )
            length = (dx**2 + dy**2) ** 0.5
            edge = pt(-dy / length, dx / length, 0) * width / 2
            center = pt(x, y, z)
            ring = [
                bm.verts.new(center + edge * s + pt(0, 0, t * 0.0015))
                for s, t in ((1, 1), (-1, 1), (-1, -1), (1, -1))
            ]
            if last:
                for k in range(4):
                    bm.faces.new([last[k - 1], last[k], ring[k], ring[k - 1]])
            else:
                bm.faces.new(ring)
            last = ring
        bm.faces.new(last)

    webbing(
        [
            (-0.002, -0.02, 0.058),
            (-0.012, -0.078, 0.105),
            (-0.029, -0.123, 0.127),
            (-0.041, -0.148, 0.131),
            (-0.043, -0.158, 0.133),
            (-0.039, -0.165, 0.136),
            (-0.031, -0.169, 0.136),
            (-0.022, -0.167, 0.134),
            (-0.016, -0.162, 0.131),
            (-0.012, -0.152, 0.126),
            (0.003, -0.085, 0.098),
            (0.003, -0.034, 0.060),
        ],
        0.012,
    )
    webbing(
        [
            (0.005, -0.016, 0.057),
            (0.008, -0.079, 0.099),
            (0.008, -0.110, 0.124),
            (0.007, -0.129, 0.142),
            (0.001, -0.183, 0.149),
            (-0.004, -0.218, 0.148),
        ],
        0.016,
    )
    for x, y, z in [
        (-0.032, -0.128, 0.131),
        (0.006, -0.134, 0.146),
        (-0.002, -0.197, 0.151),
    ]:
        for i in range(3):
            shape(
                seat,
                "c5bba0",
                (x + i * 0.001, y - i * 0.0028, z),
                (0.007 - 0.001 * i, 0.0016, 0.001),
                "box",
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
            min(1, max(0, (h + 0.104) * 18))
            * min(1, abs(a) * 3)
            * min(1, max(0, (0.46 - h) * 5))
        )
        r = 1 + weight * (
            0.038 * sin(7 * a + 4 * h)
            + 0.025 * cos(11 * a - 9 * h)
            + 0.024 * sin(4 * a + 36 * h)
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
    # A collapsed hood lies against the shoulder blades. Fold the centre
    # seam down the back and let the rim roll away from the neck.
    shell = batch(body, woodland)
    first = len(shell.verts)
    loft(
        body,
        woodland,
        [
            (0.278, 0.033, 0.017, -0.162),
            (0.307, 0.086, 0.039, -0.158),
            (0.361, 0.137, 0.049, -0.157),
            (0.428, 0.165, 0.065, -0.151),
            (0.466, 0.171, 0.076, -0.132),
            (0.48, 0.172, 0.081, -0.126),
            (0.499, 0.164, 0.074, -0.117),
            (0.521, 0.138, 0.058, -0.095),
            (0.526, 0.114, 0.043, -0.075),
            (0.503, 0.105, 0.049, -0.060),
        ],
        32,
    )
    for v in list(shell.verts)[first:]:
        x = v.co.x
        v.co.z += 0.06 * abs(x) + 0.007 * sin(x * 37)
        v.co.y += 0.009 * cos(x * 57 + v.co.z * 12) - 0.014 * exp(-((x / 0.016) ** 2))
    # Flare into the trapezius below the collar and narrow under the jaw.
    loft(
        body,
        skin,
        [
            (0.464, 0.102, 0.078, 0.008),
            (0.512, 0.074, 0.066, 0.012),
            (0.548, 0.057, 0.058, 0.017),
            (0.574, 0.052, 0.054, 0.022),
            (0.600, 0.056, 0.057, 0.025),
            (0.625, 0.062, 0.061, 0.027),
        ],
        32,
    )
    loft(
        body,
        trim,
        [(0.48, 0.13, 0.13, 0), (0.516, 0.105, 0.114, 0), (0.527, 0.081, 0.082, 0.019)],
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
        shape(
            body,
            trim,
            (s * 0.142, 0.073, 0.129),
            (0.011, 0.148, 0.022),
            "box",
            "z",
            -s * 0.31,
        )
    # Shape the complete garment, including zipper tapes and pocket edges.
    # Let the cloth fall straighter from the ribs and taper toward the neck.
    for (parent, color), bm in groups.items():
        if parent == body and color != skin:
            for v in bm.verts:
                h = v.co.z
                waist = exp(-(((h - 0.15) / 0.17) ** 2))
                v.co.x *= 0.835 - 0.079 * waist
                v.co.y *= 0.744 - 0.076 * waist
                v.co.z += 0.028 * min(1, max(0, h / 0.45))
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
                (-0.328, 0.085, 0.086, 0),
                (-0.354, 0.027, 0.03, 0),
            ],
        )

        fore = control("Cuff" + suffix, rider, (s * 0.208, 1.07, 0))
        loft(
            fore,
            woodland,
            [
                (0.055, 0.025, 0.027, 0),
                (0.039, 0.075, 0.077, 0),
                (0.011, 0.102, 0.103, 0),
                (-0.06, 0.107, 0.105, 0),
                (-0.128, 0.098, 0.101, 0),
                (-0.171, 0.108, 0.107, 0),
                (-0.19, 0.093, 0.092, 0),
                (-0.216, 0.1, 0.103, 0),
                (-0.241, 0.092, 0.093, 0),
                (-0.263, 0.059, 0.059, 0),
            ],
        )
        loft(fore, trim, [(-0.241, 0.049, 0.05, 0), (-0.29, 0.041, 0.042, 0)])
        # Folds compress at the inside of the elbow and above the ribbed cuff.
        for segment in (upper, fore):
            for v in batch(segment, woodland).verts:
                h = v.co.z
                a = atan2(v.co.x, -v.co.y)
                r = (
                    (0.58 if segment == upper else 0.54)
                    + 0.029 * sin(5 * a + 11 * h + s)
                    + 0.019 * sin(3 * a - 45 * h)
                )
                v.co.x *= r
                v.co.y *= r
                v.co.z += 0.009 * sin(a + s * h * 15) + 0.007 * cos(3 * a - 6 * h)
        hand(fore, s)
        foot = control("Sneaker" + suffix, rider, (x, 0.105, 0))
        low_top(foot, batch, shape, pt)
    flush()
    # Gather the shell and zipper above the thighs when crouching.
    for obj in body.children:
        if (
            obj.data.materials[0].name == olive
            or min(v.co.z for v in obj.data.vertices) > 0.26
        ):
            continue
        for v in obj.data.vertices:
            # Let the side seams ride over the wide trouser legs even at rest.
            side = min(1, abs(v.co.x) / 0.13)
            slack = min(1, max(0, (0.19 - v.co.z) / 0.25))
            v.co.z += 0.016 * side * slack
            v.co.y *= 1 + 0.10 * side * slack
        obj.shape_key_add(name="Basis")
        fold = obj.shape_key_add(name="Gather")
        for v in fold.data:
            influence = min(1, max(0, (0.37 - v.co.z) / 0.485))
            v.co.z += influence * (0.114 + 0.025 * min(1, abs(v.co.x) / 0.17))
            v.co.x *= 1 + 0.015 * influence
            v.co.y *= 1 + 0.03 * influence
    # Compress the seated fabric against the floor, including the pockets.
    # Convert the floor normal into the seat's local coordinates at impact.
    up = pt(0, cos(0.97), sin(0.97))
    for obj in seat.children:
        obj.shape_key_add(name="Basis")
        seated = obj.shape_key_add(name="Seated")
        for v in seated.data:
            depth = max(0, -0.139 - v.co.dot(up))
            v.co += depth * up
            v.co.x *= 1 + 1.8 * depth
        # Pull the inseam forward between the raised thighs. Leave the waist
        # anchored and spread the pocket panels with the upper legs.
        squat = obj.shape_key_add(name="Squat", from_mix=False)
        for v in squat.data:
            x, _, h = v.co
            t = min(1, max(0, -h / 0.252))
            v.co.x *= 1 + 0.30 * t
            v.co.y -= 0.028 * t + 0.085 * max(0, (t - 0.61) / 0.39) ** 2
            v.co.z += 0.070 * t + 0.016 * t * (x / 0.17) ** 2
            v.co.z += 0.046 * max(0, 1 - t * 3) * min(1, max(0, v.co.y / 0.08))
    pants(rider)
    return rider


def pants(rider):
    arm = bpy.data.armatures.new("Legs")
    rig = link(bpy.data.objects.new("Legs", arm), rider)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for s, suffix in [(-1, "A"), (1, "B")]:
        for label, y in [("Thigh", 0.96), ("Shin", 0.56), ("Hem", 0.16)]:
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
                # Double-turned hem, a narrow seam and a sloping break over the laces.
                (0.177, 0.085, 0.093, 0.004),
                (0.165, 0.089, 0.097, 0.005),
                (0.164, 0.095, 0.105, 0.005),
                (0.171, 0.096, 0.106, 0.005),
                (0.181, 0.096, 0.106, 0.006),
                (0.184, 0.094, 0.104, 0.006),
                (0.187, 0.096, 0.106, 0.006),
                (0.203, 0.104, 0.119, 0.009),
                (0.222, 0.106, 0.121, 0.009),
                (0.239, 0.101, 0.113, 0.004),
                (0.255, 0.098, 0.105, -0.003),
                (0.274, 0.106, 0.113, -0.006),
                (0.311, 0.106, 0.112, -0.008),
                (0.359, 0.103, 0.106, -0.006),
                (0.38, 0.104, 0.11, -0.002),
                (0.408, 0.108, 0.114, 0),
                (0.483, 0.113, 0.121, 0),
                (0.514, 0.107, 0.119, 0.003),
                (0.535, 0.11, 0.123, 0.007),
                (0.557, 0.111, 0.125, 0.007),
                (0.599, 0.114, 0.124, 0.006),
                (0.638, 0.12, 0.132, 0.004),
                (0.664, 0.112, 0.127, 0.002),
                (0.685, 0.119, 0.133, 0.003),
                (0.72, 0.134, 0.142, 0),
                (0.836, 0.134, 0.14, 0),
                (0.929, 0.097, 0.107, 0),
                (0.975, 0.085, 0.086, 0),
            ],
            32,
        )
        # Slope the folds over the instep and twist the fabric down each leg.
        for v in batch(parent, olive).verts:
            h = v.co.z
            a = atan2(v.co.x, -v.co.y)
            break_weight = max(0, 1 - abs(h - 0.239) / 0.065)
            v.co.z += 0.011 * cos(a) * max(0, min(1, (0.255 - h) / 0.07))
            v.co.z += 0.016 * sin(a + s * 0.78) * break_weight
            ripple = 1 + 0.032 * sin(5 * a + 8 * h + s) + 0.018 * cos(9 * a - 5 * h)
            wrinkles = 0.55 * exp(-(((h - 0.29) / 0.063) ** 2)) + exp(
                -(((h - 0.56) / 0.15) ** 2)
            )
            v.co.z += 0.015 * wrinkles * sin(2 * a + 18 * h + s)
            ripple *= (
                0.99
                + 0.034 * sin(3 * a - 13 * h + s)
                + wrinkles * 0.043 * sin(3 * a + 69 * h + s)
            )
            # Straight, roomy lower legs with excess fabric at the ankle.
            ripple *= 0.765 + 0.038 * exp(-(((h - 0.22) / 0.10) ** 2))
            # Keep the inside leg full near the crotch and taper to the knee.
            fullness = exp(-(((h - 0.816) / 0.112) ** 2))
            v.co.x *= ripple + 0.065 * fullness
            v.co.x -= s * 0.012 * fullness
            v.co.y *= ripple + 0.039 * fullness
        flush()
        mesh = parent.children[0]
        mesh.parent = rig
        for v in mesh.data.vertices:
            v.co.x += s * 0.112
        bpy.data.objects.remove(parent, do_unlink=True)
        thigh, shin, hem = [
            mesh.vertex_groups.new(name=n + suffix) for n in ("Thigh", "Shin", "Hem")
        ]
        for v in mesh.data.vertices:
            w = max(0, min(1, (v.co.z - 0.467) / 0.186))
            thigh.add([v.index], w, "REPLACE")
            # Keep the cuff on the shoe while the shin swings away from vertical.
            cuff = max(0, min(1, (0.315 - v.co.z) / 0.119))
            hem.add([v.index], cuff, "REPLACE")
            shin.add([v.index], 1 - w - cuff, "REPLACE")
        mesh.modifiers.new("Knee blend", "ARMATURE").object = rig


def board():
    deck = control("Board", pos=(0, 0.09, 0))

    # Sample the kicks more densely at the tips. Only the two exposed
    # surfaces need interior vertices. Each veneer uses the perimeter.
    def surface(t, across, height):
        x = 0.424 * sin(t * pi / 2)
        w = 0.105 * max(0.0001, 1 - (max(0, abs(x) - 0.299) / 0.125) ** 2) ** 0.5
        u = max(0, abs(x) - 0.234)
        kick = (0.345 if x > 0 else 0.325) * u * u / (u + 0.035)
        cup = 0.0055 * across**2 * (w / 0.105) ** 2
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
    outline = [(i / 40, -1) for i in range(-40, 41)] + [
        (i / 40, 1) for i in range(40, -41, -1)
    ]
    for i, color in enumerate(
        [deck_print.RED, maple, "874130", maple, "874130", maple, grip]
    ):
        bm = batch(deck, color)
        lo, hi = [-0.001, 0, 0.003, 0.005, 0.008, 0.01, 0.0135, 0.015][i : i + 2]
        rings = [[bm.verts.new(surface(t, a, h)) for t, a in outline] for h in [lo, hi]]
        for k in range(len(outline)):
            bm.faces.new(
                (rings[0][k - 1], rings[0][k], rings[1][k], rings[1][k - 1])
            ).smooth = True
    for s in (-1, 1):
        x = s * 0.216
        shape(deck, metal, (x, -0.005, 0), (0.07, 0.009, 0.06), "box")
        shape(
            deck,
            metal,
            (x + s * 0.018, -0.029, 0),
            (0.021, 0.055, 0.027),
            "box",
            "z",
            -s * 0.53,
        )
        shape(
            deck,
            ink,
            (x - s * 0.015, -0.029, 0),
            (0.026, 0.04, 0.026),
            "tube",
            "z",
            s * 0.22,
        )
        shape(deck, metal, (x - s * 0.019, -0.046, 0), (0.031, 0.005, 0.031), "tube")
        # Cast hanger with tapered shoulders and turned axle ends.
        bm = batch(deck, metal)
        last = None
        for z, r, web in [
            (-91, 5, 0),
            (-75, 5, 0),
            (-73, 10, 0),
            (-62, 11, 0),
            (-39, 12, 3),
            (-22, 12, 11),
            (0, 13, 16),
            (22, 12, 11),
            (39, 12, 3),
            (62, 11, 0),
            (73, 10, 0),
            (75, 5, 0),
            (91, 5, 0),
        ]:
            ring = []
            for j in range(20):
                a = j * pi / 10
                flare = web * max(0, sin(a)) ** 2
                ring.append(
                    bm.verts.new(
                        pt(
                            x + 0.001 * (r * cos(a) - s * flare * 0.48),
                            -0.06 + 0.001 * (r * sin(a) + flare),
                            z * 0.001,
                        )
                    )
                )
            if last:
                for k in range(20):
                    bm.faces.new(
                        (last[k - 1], last[k], ring[k], ring[k - 1])
                    ).smooth = True
            else:
                bm.faces.new(ring)
            last = ring
        bm.faces.new(last)
        for side in (-1, 1):
            for dx in [-0.022, 0.022]:
                shape(
                    deck,
                    ink,
                    (x + dx, 0.0154, side * 0.021),
                    (0.009, 0.001, 0.009),
                    "tube",
                )
                shape(
                    deck,
                    metal,
                    (x + dx, -0.011, side * 0.021),
                    (0.009, 0.008, 0.009),
                    "tube",
                )
            wheel = control(
                "Roller" + str(2 * (s > 0) + (side > 0)), deck, (x, -0.06, side * 0.085)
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
                        bm.faces.new(
                            (last[j - 1], last[j], ring[j], ring[j - 1])
                        ).smooth = True
                last = ring
            shape(wheel, ink, (0, 0, 0), (0.022, 0.031, 0.022), "tube", "x", pi / 2)
            # Silver bearing shield, dark seal and six-sided axle nut.
            shape(
                wheel,
                metal,
                (0, 0, side * 0.016),
                (0.019, 0.003, 0.019),
                "tube",
                "x",
                pi / 2,
            )
            bm = batch(wheel, metal)
            for v in bmesh.ops.create_cone(
                bm, cap_ends=True, segments=6, radius1=0.006, radius2=0.006, depth=0.006
            )["verts"]:
                v.co = pt(v.co.x, v.co.y, side * 0.02 + v.co.z)
            shape(
                wheel,
                ink,
                (0, 0, side * 0.023),
                (0.006, 0.001, 0.006),
                "tube",
                "x",
                pi / 2,
            )
            for j in range(6):
                a = j * pi / 3
                shape(
                    wheel,
                    ink,
                    (0.021 * sin(a), 0.021 * cos(a), side * 0.018),
                    (0.008, 0.0015, 0.0006),
                    "box",
                    "z",
                    -a,
                )
    flush()
    return deck


def tripod(stand):
    graphite, alloy, rubber, bronze = "343b41", "505f69", "101317", "ca8849"

    def tube(start, end, radius, color, taper=1):
        axis = end - start
        rotation = axis.to_track_quat("Z", "Y")
        verts = bmesh.ops.create_cone(
            batch(stand, color),
            cap_ends=True,
            segments=24,
            radius1=radius,
            radius2=radius * taper,
            depth=axis.length,
        )["verts"]
        for v in verts:
            v.co = rotation @ v.co + (start + end) / 2

    # Retractable column, compression collar and panning base.
    def column(lo, hi, radius, color, taper=1):
        tube(pt(0, lo, 3.1), pt(0, hi, 3.1), radius, color, taper)

    column(0.61, 0.94, 0.013, alloy)
    column(0.60, 0.62, 0.018, rubber)
    column(0.718, 0.771, 0.047, graphite, 0.78)
    column(0.77, 0.778, 0.031, bronze)
    column(0.778, 0.806, 0.026, rubber)
    column(0.806, 0.811, 0.024, alloy, 0.8)
    column(0.91, 0.925, 0.014, alloy, 2.2)
    column(0.925, 0.93, 0.031, bronze)
    column(0.93, 0.953, 0.032, graphite, 0.87)
    tube(pt(-0.02, 0.942, 3.1), pt(-0.048, 0.942, 3.1), 0.007, metal)
    tube(pt(-0.04, 0.942, 3.1), pt(-0.057, 0.942, 3.1), 0.014, rubber)

    for i in range(3):
        angle = 2 * pi * i / 3
        radial = pt(cos(angle), 0, sin(angle))
        tangent = pt(-sin(angle), 0, cos(angle))
        hinge = pt(0, 0.744, 3.1) + radial * 0.047
        foot = pt(0, 0.016, 3.1) + radial * 0.414
        tube(hinge - tangent * 0.024, hinge + tangent * 0.024, 0.026, graphite)
        tube(hinge - tangent * 0.025, hinge + tangent * 0.025, 0.014, alloy)
        tube(hinge - tangent * 0.026, hinge + tangent * 0.026, 0.008, rubber)

        def section(start, end, radius, color, taper=1, hinge=hinge, foot=foot):
            tube(hinge.lerp(foot, start), hinge.lerp(foot, end), radius, color, taper)

        section(0, 0.36, 0.017, graphite)
        section(0.33, 0.68, 0.014, alloy)
        section(0.65, 1, 0.011, graphite)
        section(0.018, 0.062, 0.022, rubber, 0.88)
        for t, r in [(0.32, 0.021), (0.64, 0.018)]:
            section(t, t + 0.006, r, bronze)
            section(t + 0.006, t + 0.052, r, rubber, 0.93)
            section(t + 0.052, t + 0.059, r * 0.93, alloy, 0.82)
            for k in range(4):
                u = t + 0.011 + k * 0.01
                section(u, u + 0.003, r * 1.025, graphite)
        section(0.94, 0.965, 0.014, alloy)
        section(0.965, 1, 0.016, rubber, 1.23)
        tube(foot - pt(0, 0.016, 0), foot, 0.022, rubber, 0.92)


def mounted_phone(stand, lens):
    # Landscape phone in millimetres, relative to the main camera's front glass.
    phone = control("Phone", stand)
    phone.location = lens.location
    phone.rotation_euler = (
        lens.rotation_euler.to_matrix() @ Matrix.Rotation(-pi / 2, 3, "X")
    ).to_euler()
    phone.scale = (0.001,) * 3

    def slab(color, x, y, z, w, h, d, radius):
        bm = batch(phone, color)
        rings = []
        for depth in (z - d / 2, z + d / 2):
            ring = []
            for i, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
                for j in range(9):
                    angle = (i + j / 8) * pi / 2
                    ring.append(
                        bm.verts.new(
                            pt(
                                x + sx * (w / 2 - radius) + radius * cos(angle),
                                y + sy * (h / 2 - radius) + radius * sin(angle),
                                depth,
                            )
                        )
                    )
            bm.faces.new(ring)
            rings.append(ring)
        a, b = rings
        for i in range(len(a)):
            bm.faces.new([a[i - 1], a[i], b[i], b[i - 1]])

    def disc(color, x, y, z, diameter, depth):
        shape(phone, color, (x, y, z), (diameter, depth, diameter), "disc", "x", pi / 2)

    black, titanium, frost = "101317", "a4abb2", "d9d6cb"
    slab(titanium, 54, -20, 9, 164, 79, 8.5, 13)
    slab(frost, 54, -20, 4.65, 162, 77, 0.6, 12)
    slab(titanium, -5, -2, 3.65, 42, 40, 2, 10)
    for x, y in [(0, 0), (-16, 8), (-16, -10)]:
        disc(metal, x, y, 1.6, 16, 2.8)
        disc(black, x, y, 0.3, 14, 0.6)
        disc("33465c", x, y, 0.08, 8, 0.2)
        disc(black, x, y, 0, 5, 0.1)
        disc("a7cee4", x - 1.5, y + 2, -0.06, 1.6, 0.1)
    disc("fff1cd", 0, 12, 2.5, 6, 0.5)
    disc(ink, 0, -13, 2.5, 6, 0.5)
    for x, width in [(6, 7), (22, 12), (37, 12)]:
        shape(phone, metal, (x, 19.8, 9), (width, 1, 3), "box")

    # Black glass, camera cutout, capture control and a 16:9 video surface.
    slab(black, 54, -20, 13.3, 162, 77, 0.8, 12)
    slab("253140", 54, -20, 13.75, 157, 73, 0.2, 10)
    slab(black, -17, -20, 14, 5, 23, 0.4, 2.4)
    disc(frost, 121, -20, 14, 15, 0.4)
    disc(black, 121, -20, 14.3, 13, 0.3)
    slab("ff392c", 121, -20, 14.6, 8, 8, 0.5, 2)
    mesh = bpy.data.meshes.new("Viewfinder")
    corners = [(0, 0), (1, 0), (1, 1), (0, 1)]
    mesh.from_pydata(
        [pt(-10 + 120 * u, -53.75 + 67.5 * v, 14) for u, v in corners],
        [],
        [(0, 1, 2, 3)],
    )
    uv = mesh.uv_layers.new()
    for i, pair in enumerate(corners):
        uv.data[i].uv = pair
    mesh.materials.append(material("4d7282"))
    link(bpy.data.objects.new("Viewfinder", mesh), phone)

    # Offset the jaws from the camera island and leave the display clear.
    slab(ink, 34, -20, -1, 24, 91, 9, 4)
    for y in (22.5, -62.5):
        slab(ink, 34, y, 8, 30, 7, 24, 3)
        slab(black, 34, y, 17, 26, 10, 5, 2)
    slab(metal, 34, -74, 10, 22, 18, 19, 3)
    # Tilt head with a recessed fastener and a ridged tension dial.
    slab("343b41", 16, -94, 13, 76, 26, 42, 10)
    slab("505f69", 16, -94, -8, 72, 22, 1, 8)
    for z, diameter, depth, color in [
        (13, 36, 48, "343b41"),
        (-12, 31, 3, "ca8849"),
        (-14, 28, 2, black),
        (-15, 16, 2, metal),
        (-16, 9, 2, "343b41"),
        (38, 29, 3, "ca8849"),
        (45, 28, 12, black),
        (51, 22, 1, "505f69"),
        (52, 16, 1, "343b41"),
    ]:
        disc(color, 34, -88, z, diameter, depth)
    for i in range(24):
        angle = pi * i / 12
        disc("343b41", 34 + 13.8 * cos(angle), -88 + 13.8 * sin(angle), 45, 1.6, 10)
    for i in range(5):
        slab(metal, -10 + 5 * i, -94, -9, 1, 6 if i == 2 else 3, 0.5, 0.4)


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
                for k in ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg"][
                    digit
                ]:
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
                        (
                            x + (n - 0.5) * 0.177 + dx * 0.059,
                            2.36 + dy * 0.127,
                            z + 0.311,
                        ),
                        (0.11 if dx == 0 else 0.024, 0.024 if dx == 0 else 0.12, 0.008),
                        "box",
                    )
        for side in (-1, 1):
            shape(
                room, "5c6061", (x + side * 1.5, 0.071, -9.6), (1.6, 0.142, 0.25), "box"
            )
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
    mounted_phone(stand, scene.objects["Lens"])
    tripod(stand)
    flush()
    for name in ["Bands", "Beams", "Piers", "Base"]:
        obj = scene.objects[name]
        mod = obj.modifiers.new("Painted edge", "BEVEL")
        mod.width = 0.014
        mod.segments = 2
