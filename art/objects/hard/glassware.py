"""Fluted tumbler, the everyday glass of Brazilian kitchens, empty or with water or milk."""

import math

from . import finish, kit, outline

FLUTES = 12
HEIGHT, RIM, FOOT = 8.8, 3.45, 2.45
WALL = 0.21


def _outer(z):
    """Radius of the outside: narrow foot, straight flare."""
    return FOOT + (RIM - FOOT) * (z / HEIGHT) ** 0.92


def _inner(z):
    return _outer(z) - WALL


def _flute(angle, z):
    """Flat facets that fade into the smooth band where one drinks."""
    fade = 1 - min(1, max(0, (z - 5.4) / 1.1)) ** 2 * (3 - 2 * min(1, max(0, (z - 5.4) / 1.1)))
    fade *= min(1, z / 0.35)
    facet = math.cos(math.pi / FLUTES) / math.cos((angle % (outline.TAU / FLUTES)) - math.pi / FLUTES)
    return 1 + (facet * 1.028 - 1) * fade


def _shell():
    outside = [(0, 0.12), (1.7, 0.10, 0.1), (1.95, 0.0, 0.08), (FOOT - 0.02, 0.0, 0.14)]
    outside += [(_outer(z), z) for z in [0.35 + 0.18 * i for i in range(47)]]
    lip = [(RIM, HEIGHT, 0.10), (RIM - WALL + 0.03, HEIGHT, 0.09)]
    return outline.rounded(outside + lip, steps=6)


def _inside():
    wall = [(_inner(z), z) for z in [HEIGHT - 0.35 - 0.2 * i for i in range(36)]]
    return [*wall, (_inner(1.25) - 0.02, 1.25), (_inner(1.0) - 0.16, 0.98), (1.7, 0.84), (0.9, 0.80), (0, 0.79)]


def build(collection, content=None, level=0.72, upside_down=False):
    """`content` is None, "water" or "milk"; `level` goes from 0 to 1. Upside down it covers
    whatever is under it, and is always empty."""
    piece = kit.Assembly(collection, "tumbler")
    outside = _shell()
    shell = kit.join(
        "tumbler",
        [
            kit.lathe("outside", outside, segments=288, warp=_flute, wear=False),
            kit.lathe("inside", [outside[-1], *_inside()], segments=288, wear=False),
        ],
    )
    kit.weld(shell)
    clear = finish.glass(
        tint=(0.70, 0.86, 0.80), depth=0.10, wavy=0.006, shade=(0.90, 0.93, 0.91), focus=1.2, streaks=0.35
    )
    piece.add("glass", shell, clear)
    if upside_down:
        piece.body.rotation_euler.x = math.pi
        piece.body.location.z = HEIGHT * kit.CM
    elif content:
        top = 0.82 + (HEIGHT - 1.1) * level
        grow = 0.012  # overlaps the glass, so there is no film of air between them
        body = [
            (0, 0.785),
            (0.9, 0.79),
            (1.7, 0.83),
            (_inner(1.0) - 0.16 + grow, 0.97),
            (_inner(1.25) - 0.02 + grow, 1.24),
        ]
        steps = 24
        body += [(_inner(z) + grow, z) for z in (1.3 + (top - 1.3) * i / steps for i in range(1, steps + 1))]
        edge = _inner(top)
        body += [
            (edge - 0.02, top + 0.055),
            (edge - 0.09, top + 0.018),
            (edge - 0.22, top),
            (edge * 0.5, top),
            (0, top),
        ]
        liquid = kit.lathe("liquid", body, segments=192, wear=False)
        piece.add(content, kit.smooth(liquid, 180), finish.water() if content == "water" else finish.milk())
    return piece.root
