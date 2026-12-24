"""Closed steel lunch box, the "marmita" taken to work: lid clamps, elastic band, fork under it."""

import math

import numpy as np
from mathutils import Matrix

from . import finish, fork, kit, metals, outline, solids

LENGTH, WIDTH, HEIGHT = 17.5, 12.0, 5.2
LID_TOP = HEIGHT + 0.30
FORK_Y, FORK_SCALE = 3.55, 0.80
BAND_X, BAND_WIDTH = -3.3, 2.3


def build(collection):
    """The long side runs along X."""
    piece = kit.Assembly(collection, "lunchbox")
    marks = (("seed", 5), ("count", 13), ("reach", (7.0, 4.6)), ("width", 0.022))
    sheet = metals.steel(brushed="long", shine=0.40, uneven=0.0, scored=marks)
    box = outline.rounded(
        [(1.1, 0.0), (0.55, 0.0, 0.4), (0.28, 0.45, 0.3), (0.16, HEIGHT - 1.05), (0.16, HEIGHT - 1.0)], steps=8
    )
    piece.add("box", solids.loft("box", LENGTH, WIDTH, 2.9, box), sheet)
    # A lid is convex and turns down over the box. With a sunken middle it reads as a baking tray.
    dome = [(0.95 + 0.30 * i, HEIGHT + 0.06 + 0.24 * (1 - (1 - i / 14) ** 2)) for i in range(15)]
    lid = outline.rounded(
        [
            (0.02, HEIGHT - 1.20),
            (-0.14, HEIGHT - 1.20, 0.05),
            (-0.14, HEIGHT - 1.02, 0.05),
            (0.0, HEIGHT - 0.95, 0.05),
            (0.0, HEIGHT - 0.55, 0.40),
            (0.50, HEIGHT - 0.02, 0.45),
            *dome,
        ],
        steps=8,
    )
    piece.add("lid", solids.loft("lid", LENGTH, WIDTH, 2.9, lid), sheet)
    for side in (-1, 1):
        _clamp(piece, side)
    steel = metals.steel(brushed="long", shine=0.52, tint=(0.70, 0.685, 0.66))
    laid = Matrix.Translation((0.1, FORK_Y, LID_TOP - 0.04)) @ Matrix.Rotation(math.radians(-2), 4, "Z")
    piece.add("fork", fork.mesh(), steel, matrix=laid @ Matrix.Scale(FORK_SCALE, 4))
    piece.add("band", _band(), finish.webbing(centre=BAND_X, half=BAND_WIDTH / 2))
    return piece.root


def _band():
    """Goes round the box and climbs over the handle of the fork."""
    out, low = WIDTH / 2 - 0.08, HEIGHT - 0.35
    side = [(-out + 0.4, 0.10), (-out + 0.02, 0.5), (-out + 0.02, low)]
    over = [(y, _lid_height(y)) for y in np.linspace(-out + 0.75, out - 0.75, 40)]
    line = [*side, *over, *[(-y, z) for y, z in side[::-1]]]
    path = outline.resample([(BAND_X, y, z + 0.06) for y, z in outline.spline(line, 6)], 0.12)
    # Held by the fork, so its long side stays level along X while it bends over the corners.
    ribbon = outline.rounded_rect(BAND_WIDTH, 0.13, 0.05, steps=3)
    return solids.tube("band", path, 1.0, section=ribbon, up=(0, -1, 0))


def _lid_height(y):
    away = abs(y - FORK_Y)
    tent = 0.86 * max(0.0, 1 - max(0.0, away - 0.45) / 2.6) ** 1.25
    return LID_TOP - 0.02 + tent - 0.22 * (abs(y) / (WIDTH / 2)) ** 4


def _clamp(piece, side):
    """Sprung strap on the short side, folded over the lid and pressed shut."""
    metal, wire = metals.steel(shine=0.22, uneven=0.4), metals.steel(shine=0.5)
    edge = LENGTH / 2
    profile = [
        (edge + 0.16, 1.7),
        (edge + 0.34, 2.6),
        (edge + 0.30, 4.0),
        (edge + 0.22, HEIGHT - 0.35),
        (edge - 0.25, HEIGHT + 0.22),
        (edge - 0.95, HEIGHT + 0.34),
        (edge - 1.55, HEIGHT + 0.30),
        (edge - 1.95, HEIGHT + 0.52),
    ]
    path = [(side * x, 0, z) for x, z in outline.spline(profile, 14)]
    strap = solids.tube("clamp", path, 1.0, section=outline.rounded_rect(3.4, 0.14, 0.06, steps=4), up=(side, 0, 0))
    piece.add("clamp", strap, metal)
    for x, z, half in ((edge + 0.42, 2.6, 2.15), (edge - 0.98, HEIGHT + 0.46, 1.95)):
        ends = [(side * x, -half, z), (side * x, half, z)]
        piece.add("pin", solids.rod("pin", outline.resample(ends, 0.2), 0.13, sides=16), wire)
    for y in (-1.95, 1.95):
        arm = [(side * (edge + 0.42), y, 2.6), (side * (edge + 0.52), y, 4.6), (side * (edge + 0.1), y, HEIGHT + 0.42)]
        arm.append((side * (edge - 0.98), y, HEIGHT + 0.46))
        piece.add("arm", solids.rod("arm", outline.resample(outline.spline(arm, 12), 0.1), 0.12, sides=16), wire)
