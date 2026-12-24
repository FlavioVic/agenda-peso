"""Mesh helpers in centimetres."""

import math

import bpy

from .camera import CM


def shade_smooth(mesh) -> None:
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))


def lathe(collection, name: str, profile_cm, material, segments=128, subdivisions=2):
    """Spin a (radius, height) profile around Z. Repeat a point to keep a crease after smoothing."""
    rows = len(profile_cm)
    vertices, faces = [], []
    for i in range(segments):
        angle = 2 * math.pi * i / segments
        vertices += [
            (max(r, 0.0005) * CM * math.cos(angle), max(r, 0.0005) * CM * math.sin(angle), z * CM)
            for r, z in profile_cm
        ]
        following = (i + 1) % segments
        faces += [
            (i * rows + j, following * rows + j, following * rows + j + 1, i * rows + j + 1) for j in range(rows - 1)
        ]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    shade_smooth(mesh)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if subdivisions:
        smooth = obj.modifiers.new("smooth", "SUBSURF")
        smooth.levels = smooth.render_levels = subdivisions
    return obj


def rounded_box(collection, name: str, size_cm, material, radius_cm=0.3, segments=5):
    x, y, z = (s * CM / 2 for s in size_cm)
    corners = [(sx * x, sy * y, sz * z + z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(corners, [], faces)
    mesh.materials.append(material)
    shade_smooth(mesh)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    bevel = obj.modifiers.new("bevel", "BEVEL")
    bevel.width, bevel.segments = radius_cm * CM, segments
    bevel.harden_normals = True
    return obj


def put(obj, x_cm=0.0, y_cm=0.0, z_cm=0.0, turn_deg=0.0):
    """Place a root object on the table."""
    obj.location = (x_cm * CM, y_cm * CM, z_cm * CM)
    obj.rotation_euler[2] = math.radians(turn_deg)
    return obj
