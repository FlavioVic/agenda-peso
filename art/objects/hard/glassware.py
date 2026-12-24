"""Fluted tumbler, the everyday glass of Brazilian kitchens, with milk someone has started on."""

import math
import random

import numpy as np
from mathutils import Matrix

from . import clear, kit, meshes, outline, solids

FLUTES = 12
HEIGHT, RIM, FOOT = 8.8, 3.45, 2.45
WALL = 0.24
MILK_TOP = 6.0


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
    lip = [(RIM, HEIGHT, 0.11), (RIM - WALL + 0.02, HEIGHT, 0.10)]
    return outline.rounded(outside + lip, steps=6)


def _inside():
    wall = [(_inner(z), z) for z in [HEIGHT - 0.35 - 0.2 * i for i in range(36)]]
    return [*wall, (_inner(1.25) - 0.02, 1.25), (_inner(1.0) - 0.16, 0.98), (1.7, 0.84), (0.9, 0.80), (0, 0.79)]


def _glass():
    outside = _shell()
    shell = meshes.join(
        "tumbler",
        [
            solids.lathe("outside", outside, segments=288, warp=_flute, wear=False),
            solids.lathe("inside", [outside[-1], *_inside()], segments=288, wear=False),
        ],
    )
    return meshes.weld(shell)


def _milk():
    """Fills the glass up to `MILK_TOP` and climbs the wall a little, as any liquid does."""
    grow = 0.012  # overlaps the glass, so there is no film of air between them
    foot = [(0, 0.785), (0.9, 0.79), (1.7, 0.83), (_inner(1.0) - 0.16 + grow, 0.97), (_inner(1.25) - 0.02 + grow, 1.24)]
    wall = [(_inner(z) + grow, z) for z in np.linspace(1.3, MILK_TOP, 25)]
    edge = _inner(MILK_TOP)
    top = [(edge - 0.02, 0.075), (edge - 0.07, 0.032), (edge - 0.15, 0.010), (edge - 0.28, 0), (edge * 0.5, 0), (0, 0)]
    profile = foot + wall + [(r, MILK_TOP + rise) for r, rise in top]
    return meshes.smooth(solids.lathe("milk", profile, segments=192, wear=False), 180)


def _film():
    """What the milk leaves on the wall it has just come down from."""
    band = [(_inner(z) - 0.004, z) for z in np.linspace(MILK_TOP + 0.03, HEIGHT - 0.30, 30)]
    return meshes.smooth(solids.lathe("film", band[::-1], segments=288, wear=False), 180)


def _bubbles(seed=3):
    """The last pour left a few, gathered against the wall on one side."""
    rng = random.Random(seed)
    dome = [(math.sin(a), math.cos(a)) for a in np.linspace(0, math.pi / 2, 9)]
    drop = solids.lathe("bubbles", dome[::-1], segments=24, wear=False)
    places = []
    for _ in range(22):
        size = 0.035 + 0.075 * rng.random() ** 2
        angle, radius = rng.gauss(3.9, 0.30), _inner(MILK_TOP) - size * 0.9 - 0.02 - 0.16 * rng.random() ** 2
        where = (radius * math.cos(angle), radius * math.sin(angle), MILK_TOP + 0.004)
        places.append(Matrix.Translation(where) @ Matrix.Scale(size, 4))
    return meshes.smooth(meshes.join("bubbles", [drop] * len(places), places), 180)


def build(collection):
    piece = kit.Assembly(collection, "tumbler")
    glass = clear.glass(
        tint=(0.70, 0.86, 0.80), depth=0.10, wavy=0.006, shade=(0.90, 0.93, 0.91), focus=1.2, streaks=0.35
    )
    piece.add("glass", _glass(), glass)
    piece.add("milk", _milk(), clear.milk())
    piece.add("film", _film(), clear.milk_film(low=MILK_TOP, high=HEIGHT - 0.5))
    piece.add("bubbles", _bubbles(), clear.pane(tint=(0.80, 0.79, 0.76), haze=0.0, gloss=0.10))
    return piece.root
