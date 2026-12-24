"""Everyday stoneware: dinner plate, small plate, cup with saucer."""

import itertools
import math

import numpy as np

from . import finish, kit, meshes, outline, solids
from .wear import mark, mark_wear

# Height, in cm, at which food or liquid sits in each piece, and the usable radius there.
FLOOR = {
    "plate": (0.72, 8.6),
    "small-plate": (0.62, 6.0),
    "cup": (0.85, 2.4),
    "saucer": (0.55, 2.9),
}

# Where the lip was knocked, in degrees, and half the width of the chip.
CHIPS = {"plate": (152, 0.50), "small-plate": (28, 0.38)}
CROWDED = 0.86  # how far the points of the round are drawn towards the chip, where the edge is broken

# Marks of cutlery on the well: how far they reach, and how many show at reading distance.
CUTS = {"plate": (7.6, 26), "small-plate": (5.4, 15), "saucer": (2.6, 4)}

SHAPES = {
    "plate": [
        (0, 0.28),
        (7.2, 0.28, 0.1),
        (7.5, 0.0, 0.1),
        (7.95, 0.0, 0.12),
        (8.3, 0.34, 0.3),
        (10.0, 1.12, 1.2),
        (12.9, 1.92, 0.16),
        (13.0, 2.16, 0.12),
        (12.7, 2.22, 0.14),
        (9.9, 1.50, 1.2),
        (8.9, 0.78, 0.9),
        (6.0, 0.72),
        (0, 0.70),
    ],
    "small-plate": [
        (0, 0.24),
        (5.0, 0.24, 0.1),
        (5.25, 0.0, 0.1),
        (5.65, 0.0, 0.1),
        (5.95, 0.30, 0.3),
        (7.3, 0.98, 0.9),
        (9.4, 1.62, 0.14),
        (9.5, 1.84, 0.11),
        (9.22, 1.89, 0.12),
        (7.2, 1.32, 0.9),
        (6.3, 0.66, 0.7),
        (4.0, 0.62),
        (0, 0.61),
    ],
    "cup": [
        (0, 0.35),
        (1.9, 0.35, 0.08),
        (2.05, 0.0, 0.08),
        (2.4, 0.0, 0.1),
        (2.55, 0.4, 0.2),
        (3.7, 1.7, 1.3),
        (4.1, 4.6, 2.0),
        (4.3, 6.2, 0.12),
        (4.03, 6.25, 0.11),
        (3.78, 4.6, 2.0),
        (3.38, 1.9, 1.2),
        (2.2, 0.86, 0.6),
        (0, 0.80),
    ],
    "saucer": [
        (0, 0.2),
        (3.8, 0.2, 0.08),
        (4.0, 0.0, 0.08),
        (4.35, 0.0, 0.1),
        (4.6, 0.25, 0.2),
        (7.4, 1.35, 1.0),
        (7.5, 1.56, 0.10),
        (7.24, 1.61, 0.10),
        (5.0, 0.86, 1.0),
        (3.6, 0.55, 0.25),
        (3.05, 0.50, 0.1),
        (2.9, 0.42, 0.1),
        (0, 0.42),
    ],
}


def _thrown(seed, amount=0.0035):
    """No hand-made plate is a perfect circle."""

    def warp(angle, z):
        return 1 + amount * (
            math.sin(2 * angle + seed) + 0.6 * math.sin(3 * angle + seed * 2.7) + 0.3 * math.sin(5 * angle + seed * 0.7)
        )

    return warp


def _turned(name, seed):
    line = outline.rounded(SHAPES[name], steps=9)
    if name not in CHIPS:
        return solids.lathe(name, line, segments=288, warp=_thrown(seed))
    lip = max(r for r, _ in line)
    near = [
        outline.resample([a, b], 0.045 if min(a[0], b[0]) > lip - 1.6 else 9.0) for a, b in itertools.pairwise(line)
    ]
    # Long faces beside the broken edge would drag its shading across the whole rim.
    line = [tuple(p) for part in near for p in part[:-1]] + [line[-1]]
    where = math.radians(CHIPS[name][0])

    def crowd(co):
        angle, radius = np.arctan2(co[:, 1], co[:, 0]), np.hypot(co[:, 0], co[:, 1])
        angle = angle - CROWDED * np.sin(angle - where)
        return np.stack([radius * np.cos(angle), radius * np.sin(angle), co[:, 2]], axis=1)

    return _chipped(meshes.bend(solids.lathe(name, line, segments=720, warp=_thrown(seed)), crowd), name)


def _chipped(mesh, name):
    """A shell-shaped bite out of the lip, as a tap on the sink takes: raw clay inside."""
    where, size = CHIPS[name]
    co = np.array([v.co for v in mesh.vertices])
    angle, radius = np.arctan2(co[:, 1], co[:, 0]), np.hypot(co[:, 0], co[:, 1])
    lip, rim = co[:, 2].max(), radius.max()
    along = (np.remainder(angle - math.radians(where) + math.pi, outline.TAU) - math.pi) * rim
    # Everything inside a flat ball that hangs over the lip is pushed back onto its skin.
    across, up = radius - rim - 0.34 * size, co[:, 2] - lip - 0.42 * size
    reach = np.array([size * 1.06, size * 1.05, size * 0.98])
    ragged = 1 + 0.07 * np.sin(along * 8 / size + 0.6) + 0.045 * np.sin(along * 17 / size + across * 9 / size)
    away = np.sqrt((along / reach[0]) ** 2 + (across / reach[1]) ** 2 + (up / reach[2]) ** 2) / ragged
    push = np.where(away < 1, 1 / np.maximum(away, 0.2) - 1, 0)
    along, across, up = along * push, across * push, up * push
    out, side = np.stack([np.cos(angle), np.sin(angle)]), np.stack([-np.sin(angle), np.cos(angle)])
    co[:, :2] += (out * across + side * along).T
    co[:, 2] += up
    mesh.vertices.foreach_set("co", co.reshape(-1))
    mesh.update()
    return mark(meshes.smooth(mesh, 32), chip=np.clip((1.0 - away) * 40, 0, 1))


def _handle():
    way = [
        (4.12, 0, 4.92),
        (4.85, 0, 5.22),
        (5.95, 0, 4.95),
        (6.35, 0, 3.75),
        (5.75, 0, 2.55),
        (4.55, 0, 1.95),
        (3.70, 0, 1.78),
    ]
    path = outline.resample(outline.spline(way, 18), 0.09)

    def width(t):
        return 1 + 0.42 * math.exp(-t / 0.055) + 0.36 * math.exp(-(1 - t) / 0.055)

    sides = 40
    strap = solids.tube("handle", path, width, section=outline.superellipse(0.62, 1.12, 2.5, sides), up=(0, 1, 0))
    return meshes.bend(strap, lambda co: _seat(co, sides))


def _seat(co, sides):
    """Both ends follow the round wall and stop halfway into it, as clay pressed on clay."""
    profile = outline.rounded(SHAPES["cup"], steps=9)
    lip = max(range(len(profile)), key=lambda i: profile[i][1])
    outside, inside = np.array(profile[: lip + 1]), np.array(profile[lip:][::-1])
    for end in (slice(0, sides), slice(-sides, None)):
        y, z = co[end, 1], co[end, 2]
        middle = (np.interp(z, outside[:, 1], outside[:, 0]) + np.interp(z, inside[:, 1], inside[:, 0])) / 2
        co[end, 0] = np.sqrt(middle**2 - y**2)
    return co


def _glaze(kind):
    reach, count = CUTS[kind]
    side = reach * 0.7
    return finish.glaze(
        scored=(("seed", 7), ("count", count), ("reach", (side, side)), ("width", 0.030), ("heading", (62, 38)))
    )


def build(collection, kind="plate", seed=1):
    """`kind`: "plate" (26 cm), "small-plate" (19), "cup" (with saucer) or "saucer"."""
    piece = kit.Assembly(collection, kind)
    if kind != "cup":
        piece.add(kind, _turned(kind, seed), _glaze(kind))
        return piece.root
    clay = finish.glaze()
    piece.add("saucer", _turned("saucer", seed + 3), clay)
    cup = piece.group("cup", at=(0, 0, 0.42), turn=(0, 0, -28))
    piece.add("cup", _turned("cup", seed), clay, parent=cup)
    piece.add("handle", mark_wear(_handle()), clay, parent=cup)
    return piece.root
