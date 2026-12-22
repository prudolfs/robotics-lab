"""Planar underside print, drawn in the orientation of the supplied Baker deck."""

import bpy
import numpy as np

RED = "e4261a"


def paint(mat):
    # Work in the reference's vertical coordinates, with the nose at the top.
    x, y = np.mgrid[384:640, 1005:23:-1]
    data = np.ones((*x.shape, 4), dtype=np.float32)
    rgb = data[:, :, :3]
    rgb[:] = (232, 33, 21)
    paper = (237, 247, 245)
    ink = (14, 17, 20)

    def polygon(color, points):
        inside = np.zeros(x.shape, dtype=bool)
        a, b = points[-1]
        for c, d in points:
            if b != d:
                inside ^= ((b > y) != (d > y)) & (x < a + (y - b) * (c - a) / (d - b))
            a, b = c, d
        rgb[inside] = color

    cards = [
        [(399, 750), (631, 753), (621, 904), (392, 899)],
        [(401, 588), (619, 569), (632, 729), (414, 749)],
        [(400, 424), (618, 414), (626, 561), (408, 571)],
        [(388, 269), (607, 269), (605, 404), (385, 401)],
        [(410, 120), (620, 127), (618, 267), (405, 259)],
    ]
    for card in cards:
        polygon((145, 21, 12), [(a + 6, b - 9) for a, b in card])
    for card in cards:
        polygon(paper, card)
    # Block lettering with individually cut counters and skewed baselines.
    polygon(
        ink,
        [
            (408, 897),
            (407, 813),
            (412, 786),
            (424, 767),
            (441, 760),
            (474, 759),
            (495, 767),
            (505, 778),
            (511, 796),
            (522, 770),
            (538, 757),
            (570, 755),
            (592, 760),
            (604, 776),
            (606, 813),
            (600, 897),
            (561, 898),
            (561, 882),
            (463, 882),
            (460, 898),
        ],
    )
    polygon(paper, [(464, 834), (466, 819), (474, 812), (487, 813), (497, 819), (499, 831)])
    polygon(paper, [(525, 834), (526, 817), (534, 809), (549, 809), (559, 814), (564, 829)])
    polygon(
        ink,
        [
            (418, 631),
            (606, 581),
            (618, 614),
            (619, 646),
            (584, 646),
            (584, 666),
            (620, 673),
            (621, 725),
            (422, 710),
            (423, 684),
        ],
    )
    polygon(paper, [(478, 666), (548, 653), (548, 669)])
    polygon(
        ink,
        [
            (406, 438),
            (502, 459),
            (600, 420),
            (607, 476),
            (536, 500),
            (610, 497),
            (617, 551),
            (422, 566),
            (415, 511),
            (485, 505),
            (413, 487),
        ],
    )
    polygon(
        ink,
        [
            (394, 386),
            (399, 283),
            (436, 282),
            (437, 324),
            (472, 324),
            (476, 284),
            (514, 286),
            (512, 324),
            (559, 326),
            (561, 281),
            (599, 282),
            (594, 391),
        ],
    )
    polygon(
        ink,
        [
            (416, 243),
            (419, 171),
            (425, 144),
            (439, 130),
            (456, 126),
            (484, 126),
            (499, 133),
            (510, 152),
            (519, 141),
            (533, 133),
            (554, 132),
            (607, 138),
            (604, 186),
            (527, 180),
            (521, 191),
            (605, 203),
            (602, 257),
        ],
    )
    polygon(paper, [(451, 188), (455, 177), (468, 175), (484, 177), (493, 190)])
    # Broken rail scratches across the graphic and rubbed wood on the kicks.
    rng = np.random.default_rng(705)
    scuff = rng.random(x.shape)
    wear = np.maximum(0, (abs(y - 514) - 439) / 52) ** 2
    for _ in range(68):
        center = rng.normal(514, 56)
        line = y - center - (x - 512) * rng.normal(0, 0.15)
        mask = (abs(line) < rng.uniform(0.4, 2.1)) & (
            abs(x - rng.uniform(410, 610)) < rng.uniform(12, 82)
        )
        wear[mask] += rng.uniform(0.14, 0.64)
    # Four crescent-shaped wheel bites and grime around the mounting plates.
    axle = abs(y - 514) - 250
    edge = abs(x - 512) - 98
    bite = np.exp(-((axle / 24) ** 2 + ((edge + axle**2 / 46) / 5) ** 2))
    wear += bite * 0.82
    rgb[:] *= (1 - 0.24 * np.exp(-((axle / 48) ** 2 + ((x - 512) / 46) ** 2)))[:, :, None]
    wear = np.clip(wear * (scuff + 0.3), 0, 1)[:, :, None]
    rgb[:] = rgb * (1 - wear) + wear * (215, 165, 104)
    rgb[:] = np.clip(rgb + (scuff[:, :, None] - 0.5) * 12, 0, 255) / 255
    tex = bpy.data.images.new("BakerRed", width=x.shape[1], height=x.shape[0], alpha=False)
    tex.pixels.foreach_set(data.ravel())
    tex.pack()
    tree = mat.node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = tex
    node.extension = "EXTEND"
    node.location = (-460, 280)
    tree.links.new(node.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])


def unwrap(mesh):
    uv = mesh.uv_layers.new(name="Deck")
    for loop in mesh.loops:
        v = mesh.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (0.5 + v.x / 0.848, 0.5 + v.y / 0.21)
