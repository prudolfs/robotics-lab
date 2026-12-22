"""Bake local self-shadowing into the moving parts of the skater GLB."""

from math import cos, sin, sqrt

from mathutils import Vector
from mathutils.bvhtree import BVHTree


def shade_parts(parent):
    # Only include parts that share a rigid transform. A hand should never
    # leave a permanent shadow on a trouser leg after the pose changes.
    meshes = [child.data for child in parent.children if child.type == "MESH"]
    for child in parent.children:
        if child.type != "MESH":
            shade_parts(child)
    if not meshes:
        return
    points, faces = [], []
    for mesh in meshes:
        base = len(points)
        points.extend(v.co for v in mesh.vertices)
        faces.extend([base + i for i in f.vertices] for f in mesh.polygons)
    tree = BVHTree.FromPolygons(points, faces)
    reach = 0.032 if parent.name.startswith(("Head", "Sneaker", "Board", "Roller")) else 0.082
    # Cosine-weighted hemisphere, fixed spiral for reproducible exports.
    directions = []
    for i in range(24):
        r = sqrt((i + 0.5) / 24)
        directions.append(Vector((r * cos(2.4 * i), r * sin(2.4 * i), sqrt(1 - r * r))))
    for mesh in meshes:
        colors = mesh.color_attributes.new(name="Contact", type="BYTE_COLOR", domain="POINT")
        for vertex in mesh.vertices:
            normal = vertex.normal
            rotation = normal.to_track_quat("Z", "Y")
            start = vertex.co + normal * 0.00045
            shade = 0
            for direction in directions:
                distance = tree.ray_cast(start, rotation @ direction, reach)[3]
                if distance is not None:
                    shade += 1 - distance / reach
            amount = max(0.28, 1 - shade / 24)
            colors.data[vertex.index].color = (amount, amount, amount, 1)
