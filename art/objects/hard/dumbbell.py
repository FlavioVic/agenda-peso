"""Small hexagonal dumbbell, hammered black paint and a plated grip."""

import math

from mathutils import Matrix

from . import finish, kit, outline
from .wear import mark_wear


def _head(flat, length):
    """Hexagonal block along Z with chamfered faces, standing on one of its sides."""
    apothem = flat / 2
    corner = apothem / math.cos(math.pi / 6)

    def ring(scale):
        pts = [
            (
                corner * scale * math.cos(math.radians(30 + 60 * k)),
                corner * scale * math.sin(math.radians(30 + 60 * k)),
                0.42,
            )
            for k in range(6)
        ]
        return outline.rounded(pts, closed=True, steps=10)

    verts, faces = [], []
    levels = outline.rounded(
        [
            (apothem * r, z, f)
            for r, z, f in (
                (0.40, 0.0, 0),
                (0.84, 0.0, 0.12),
                (1.0, 0.60, 0.25),
                (1.0, length - 0.60, 0.25),
                (0.84, length, 0.12),
                (0.40, length, 0),
            )
        ],
        steps=8,
    )
    n = len(ring(1))
    for r, z in levels:
        verts += [(x, y, z) for x, y in ring(r / apothem)]
    for a in range(len(levels) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((a * n + i, a * n + j, (a + 1) * n + j, (a + 1) * n + i))
    faces += [tuple(range(n))[::-1], tuple(range((len(levels) - 1) * n, len(levels) * n))]
    mesh = kit._mesh("head", verts, faces)
    return mark_wear(mesh)


def build(collection, flat=5.6, block=4.0, grip=9.6):
    """Lies along X, resting on a flat side of the hexagon."""
    piece = kit.Assembly(collection, "dumbbell")
    iron, plated = finish.cast_iron(), finish.chrome(age=0.9)
    lay = Matrix.Rotation(math.pi / 2, 4, "Y")
    head = _head(flat, block)
    for at in (-grip / 2 - block, grip / 2):
        piece.add("head", head, iron, matrix=Matrix.Translation((at, 0, flat / 2)) @ lay)

    half = grip / 2 + 0.1

    def knurl(angle, z):
        if abs(z) > half - 1.5:
            return 1
        return 1 + 0.012 * max(0, math.cos(angle * 48 + z * 26)) * max(0, math.cos(angle * 48 - z * 26))

    shape = [
        (1.30 + 0.17 * math.exp(-((z / 2.6) ** 2)) + 0.12 * math.exp(-(((half - abs(z)) / 0.35) ** 2)), z)
        for z in (-half + 2 * half * i / 260 for i in range(261))
    ]
    bar = kit.lathe("grip", shape, segments=288, warp=knurl)
    piece.add("grip", bar, plated, matrix=Matrix.Translation((0, 0, flat / 2)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))
    return piece.root
