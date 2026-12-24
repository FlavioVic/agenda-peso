"""What is printed on a dial or a rule: marks and characters, as flat meshes."""

import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from . import meshes

TYPEFACE = Path(__file__).parents[3] / "src/design/fonts/asap-400.ttf"


def ticks(name, spans, width, z):
    """Printed marks as hairline quads: `spans` is a list of ((x1, y1), (x2, y2)[, width])."""
    verts, faces = [], []
    for span in spans:
        a, b = Vector(span[0]), Vector(span[1])
        w = (span[2] if len(span) > 2 else width) / 2
        side = (b - a).normalized().orthogonal() * w
        k = len(verts)
        verts += [(*(a - side), z), (*(a + side), z), (*(b + side), z), (*(b - side), z)]
        faces.append((k, k + 1, k + 2, k + 3))
    mesh = meshes.from_data(name, verts, faces)
    if mesh.polygons and mesh.polygons[0].normal.z < 0:
        mesh.flip_normals()
    return mesh


def dial_ticks(count, outer, major=5, long=0.5, short=0.28, wide=0.05, thin=0.025, start=0.0, sweep=360.0):
    """Spans for a round dial, clockwise from 12 o'clock plus `start` degrees."""
    spans = []
    full = abs(sweep - 360) < 1e-6
    for i in range(count if full else count + 1):
        a = math.radians(90 - start - sweep * i / count)
        big = i % major == 0
        inner = outer - (long if big else short)
        c, s = math.cos(a), math.sin(a)
        spans.append(((outer * c, outer * s), (inner * c, inner * s), wide if big else thin))
    return spans


def lettering(text, size, at=(0, 0, 0)):
    """Printed characters, `size` tall, centred on `at`, in the typeface of the product."""
    curve = bpy.data.curves.new("lettering", "FONT")
    curve.body, curve.size = text, size
    curve.font = bpy.data.fonts.load(str(TYPEFACE), check_existing=True)
    curve.align_x, curve.align_y = "CENTER", "CENTER"
    curve.fill_mode = "FRONT"
    holder = bpy.data.objects.new("lettering", curve)
    mesh = bpy.data.meshes.new_from_object(holder)
    bpy.data.objects.remove(holder)
    bpy.data.curves.remove(curve)
    mesh.materials.clear()
    mesh.transform(Matrix.Translation(at))
    return mesh
