"""Everyday stoneware: dinner plate, small plate, bowl, cup with saucer."""

import math

import numpy as np

from . import finish, kit, outline
from .wear import mark_wear

# Height, in cm, at which food or liquid sits in each piece, and the usable radius there.
FLOOR = {
    "plate": (0.72, 8.6),
    "small-plate": (0.62, 6.0),
    "bowl": (0.75, 3.2),
    "cup": (0.85, 2.4),
    "saucer": (0.55, 2.9),
}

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
    "bowl": [
        (0, 0.35),
        (2.9, 0.35, 0.1),
        (3.1, 0.0, 0.1),
        (3.55, 0.0, 0.12),
        (3.75, 0.42, 0.25),
        (6.2, 2.2, 2.6),
        (7.4, 5.6, 1.5),
        (7.5, 6.1, 0.14),
        (7.2, 6.14, 0.13),
        (6.95, 5.4, 1.2),
        (5.75, 2.5, 2.4),
        (3.2, 0.80, 1.6),
        (0, 0.72),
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
    return kit.lathe(name, outline.rounded(SHAPES[name], steps=9), segments=288, warp=_thrown(seed))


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
    strap = kit.tube("handle", path, width, section=outline.superellipse(0.62, 1.12, 2.5, sides), up=(0, 1, 0))
    return kit.bend(strap, lambda co: _seat(co, sides))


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


def build(collection, kind="plate", seed=1):
    """`kind`: "plate" (26 cm), "small-plate" (19), "bowl" (15), "cup" (with saucer) or "saucer"."""
    piece = kit.Assembly(collection, kind)
    clay = finish.glaze()
    if kind != "cup":
        piece.add(kind, _turned(kind, seed), clay)
        return piece.root
    piece.add("saucer", _turned("saucer", seed + 3), clay)
    cup = piece.group("cup", at=(0, 0, 0.42), turn=(0, 0, -28))
    piece.add("cup", _turned("cup", seed), clay, parent=cup)
    piece.add("handle", mark_wear(_handle()), clay, parent=cup)
    return piece.root
