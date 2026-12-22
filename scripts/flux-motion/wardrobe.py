"""Original repeat print and panelled low-tops, authored in local garment space."""

import itertools
from math import atan2, cos, pi, sin

import bpy
import numpy as np


def print_material(mat):
    # A seamless half-metre swatch. Branching clusters sit on a marbled ground.
    rng = np.random.default_rng(413)
    size = 512
    y, x = np.mgrid[:size, :size]

    def field(n):
        grid = rng.standard_normal((n, n))
        u, v = x * n / size, y * n / size
        i, j = u.astype(int), v.astype(int)
        a, b = u - i, v - j
        return (1 - b) * ((1 - a) * grid[j, i] + a * grid[j, (i + 1) % n]) + b * (
            (1 - a) * grid[(j + 1) % n, i] + a * grid[(j + 1) % n, (i + 1) % n]
        )

    grain = field(164)
    ground = field(10) + 0.67 * field(41) + 0.29 * grain
    palette = np.array(
        [[45, 33, 40], [70, 48, 46], [99, 68, 56], [84, 84, 54], [141, 104, 57]], dtype=float
    )
    rgb = palette[np.digitize(ground, [-1, -0.28, 0.45, 1.12])]

    def leaf(cx, cy, a, length, width, tint):
        dy, dx = np.mgrid[-13:14, -13:14]
        i = (int(cx) + dx) % size
        j = (int(cy) + dy) % size
        along = dx * cos(a) + dy * sin(a)
        across = dy * cos(a) - dx * sin(a)
        mask = (along / length) ** 2 + (across / width) ** 2 < 1 + 0.24 * grain[j, i]
        rgb[j[mask], i[mask]] = tint

    blooms = [(203, 114, 64), (173, 84, 69), (176, 127, 124), (213, 164, 92), (152, 93, 123)]
    for _ in range(430):
        cx, cy = rng.uniform(0, size, 2)
        angle = rng.uniform(0, 2 * pi)
        for k in range(5):
            a = angle + (-1) ** k * 0.8
            leaf(cx, cy, a, 9, 3.8, [(130, 127, 73), (68, 86, 56), (157, 141, 81)][k % 3])
            cx += 5 * cos(angle)
            cy += 5 * sin(angle)
            angle += 0.22
        tint = blooms[rng.integers(len(blooms))]
        for k in range(5):
            a = angle + k * 2 * pi / 5
            leaf(cx + 5 * cos(a), cy + 5 * sin(a), a, rng.uniform(3, 6), 3, tint)
        leaf(cx, cy, angle, 2.4, 2.4, (234, 191, 113))
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb * (1 + 0.14 * grain[:, :, None]) / 255, 0, 1)
    image = bpy.data.images.new("WoodlandBloom", width=size, height=size, alpha=False)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.location = (-460, 280)
    tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])


def wrap_print(mesh):
    uv = mesh.uv_layers.new(name="Cloth")
    span = mesh.vertices
    circumference = 2.2 if mesh.name.startswith("Jacket") else 1.15
    for polygon in mesh.polygons:
        angles = [atan2(span[i].co.x, -span[i].co.y) / (2 * pi) for i in polygon.vertices]
        seam = max(angles) - min(angles) > 0.5
        for idx, u in zip(polygon.loop_indices, angles, strict=True):
            z = span[mesh.loops[idx].vertex_index].co.z
            uv.data[idx].uv = ((u + int(seam and u < 0)) * circumference, z * 2)


def low_top(foot, batch, shape, pt):
    # Stations run from the padded heel to the lifted toe. Dimensions below are mm.
    suede = "432c2c"
    panel = "583a36"
    white = "fbf9f2"
    gum = "c58a40"
    stations = [
        (-147, 5, 85),
        (-141, 39, 95),
        (-123, 54, 102),
        (-87, 57, 96),
        (-53, 55, 99),
        (-23, 56, 113),
        (1, 58, 121),
        (28, 61, 103),
        (60, 64, 80),
        (89, 64, 67),
        (116, 58, 62),
        (135, 43, 59),
        (147, 17, 54),
        (149, 4, 50),
    ]

    def section(color, profile):
        bm = batch(foot, color)
        last = None
        for z, w, h in stations:
            kick = max(0, z - 95) ** 2 * 0.003
            ring = [
                bm.verts.new(pt(side * w * 0.001, (height(h) + kick) * 0.001, z * 0.001))
                for side, height in profile
            ]
            if last:
                for i in range(len(ring)):
                    face = bm.faces.new((last[i - 1], last[i], ring[i], ring[i - 1]))
                    face.smooth = True
            else:
                bm.faces.new(ring)
            last = ring
        bm.faces.new(last)

    section(
        gum,
        [
            (-0.95, lambda h: 0),
            (0.95, lambda h: 0),
            (1.04, lambda h: 4),
            (1.04, lambda h: 26),
            (0.99, lambda h: 31),
            (-0.99, lambda h: 31),
            (-1.04, lambda h: 26),
            (-1.04, lambda h: 4),
        ],
    )
    section(
        "e1ab5b",
        [
            (s * w, lambda h, y=y: y)
            for s in [1, -1]
            for w, y in (
                [(1.045, 25), (1.045, 29), (0.99, 33)]
                if s == 1
                else [(0.99, 33), (1.045, 29), (1.045, 25)]
            )
        ],
    )
    section(
        suede,
        [
            (s * w, lambda h, f=f: 31 + (h - 31) * f)
            for s in [1, -1]
            for w, f in (
                [(0.99, 0), (0.97, 0.48), (0.82, 0.83), (0.52, 1)]
                if s == 1
                else [(0.52, 1), (0.82, 0.83), (0.97, 0.48), (0.99, 0)]
            )
        ],
    )

    def edge(z, y, side, extra):
        for (z0, w0, h0), (z1, w1, h1) in itertools.pairwise(stations):
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0)
                f = (y - 31) / (h0 + (h1 - h0) * t - 31)
                w = (w0 + (w1 - w0) * t) * (0.99 - 0.042 * f - 0.39 * max(0, f - 0.48))
                return pt(side * (w + extra) * 0.001, y * 0.001, z * 0.001)
        raise ValueError(z)

    def ribbon(side, color, path, width, extra):
        bm = batch(foot, color)
        prev = None
        for z, y in path:
            pair = [bm.verts.new(edge(z, y + d, side, extra)) for d in (-width / 2, width / 2)]
            if prev:
                bm.faces.new((*prev, *reversed(pair)))
            prev = pair

    stripe = [
        (-85, 54),
        (-69, 55),
        (-49, 59),
        (-33, 65),
        (-20, 69),
        (-11, 69),
        (1, 66),
        (23, 60),
        (42, 55),
        (55, 55),
    ]
    for side in (-1, 1):
        ribbon(side, white, stripe, 11, 1.8)
        for z in range(-48, 18, 12):
            ribbon(side, "211814", [(z, 49), (z + 2, 49)], 2, 1.8)
            ribbon(side, "211814", [(z + 5, 43), (z + 7, 43)], 2, 1.8)
        ribbon(
            side,
            panel,
            [(-124, 81), (-87, 73), (-53, 79), (-23, 89), (1, 93), (28, 79), (60, 66), (86, 57)],
            9,
            1.5,
        )
        for path in [
            [(63, 58), (79, 49), (102, 47), (116, 48), (132, 50)],
            [(-124, 81), (-87, 73), (-53, 79), (-23, 89), (1, 93), (28, 79), (60, 66), (86, 57)],
            [(-63, 34), (-76, 43), (-91, 58), (-76, 72)],
            [(9, 34), (25, 41), (46, 46), (60, 55)],
        ]:
            for (a, b), (c, d) in itertools.pairwise(path):
                n = max(1, int(((c - a) ** 2 + (d - b) ** 2) ** 0.5 / 5))
                for i in range(n):
                    ribbon(
                        side,
                        "dbbf9e",
                        [(a + (c - a) * t / n, b + (d - b) * t / n) for t in (i, i + 0.72)],
                        1.25,
                        2.6,
                    )
    shape(foot, panel, (0, 0.098, 0.021), (0.078, 0.028, 0.141), "oval", "x", 0.49)
    for i in range(5):
        shape(
            foot,
            white,
            (0, 0.122 - 0.0105 * i, 0.002 + 0.016 * i),
            (0.091 - 0.003 * i, 0.008, 0.009),
            "oval",
            "x",
            0.5,
        )
    shape(foot, "302628", (0, 0.099, -0.078), (0.107, 0.043, 0.125))


def grain_material(mat, color, strength):
    """Tileable albedo variation fixed to the rest mesh, including during skinning."""
    rng = np.random.default_rng(int(color, 16))
    y, x = np.mgrid[:128, :128]
    noise = rng.standard_normal(x.shape)
    if color == "d9a971":
        noise = 0.42 * noise + 0.65 * np.sin(y * pi / 3 + 0.9 * np.sin(x * pi / 32))
    if color == "61604d":
        noise = (
            0.6 * noise
            + 0.38 * np.sin((x + y) * pi / 2)
            + 0.55 * np.sin(x * pi / 16 + np.sin(y * pi / 32))
        )
    data = np.ones((*x.shape, 4), dtype=np.float32)
    data[:, :, :3] = np.clip(
        (1 + strength * noise[:, :, None]) * np.array(list(bytes.fromhex(color))) / 255, 0, 1
    )
    image = bpy.data.images.new("Grain_" + color, width=128, height=128, alpha=False)
    image.pixels.foreach_set(data.ravel())
    image.pack()
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.location = (-460, 280)
    tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])


def grain_uv(mesh, scale):
    uv = mesh.uv_layers.new(name="Grain")
    for loop in mesh.loops:
        p = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = ((p.x + 0.65 * p.y) * scale, (p.z - 0.76 * p.y) * scale)
