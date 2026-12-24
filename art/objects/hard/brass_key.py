"""Old lever-lock key in brass, for the sign-in scene."""

import math

from mathutils import Matrix

from . import kit, meshes, metals, outline, solids
from .wear import mark_wear


def build(collection, length=8.4):
    """Lies along X, bow to the left. The bit lies flat on the table side."""
    piece = kit.Assembly(collection, "brass-key")
    brass = metals.brass(turned=False, age=0.62)
    z = 0.50

    # Bow: a flattened ring pinched at the stem, as cast keys have.
    ring = [
        (
            -length / 2 - 0.62 + 1.42 * math.cos(a) - 0.16 * math.cos(2 * a),
            1.62 * math.sin(a) * (1 + 0.10 * math.cos(a)),
            z,
        )
        for a in (outline.TAU * i / 144 for i in range(144))
    ]
    bow = solids.tube("bow", ring, 1.0, closed=True, section=outline.superellipse(0.50, 0.62, 2.6, 28))
    piece.add("bow", mark_wear(meshes.smooth(bow, 180)), brass)

    r = 0.36
    stem = outline.rounded(
        [
            (0, 0.0),
            (0.42, 0.0, 0.1),
            (0.50, 0.22, 0.1),
            (0.40, 0.42, 0.06),
            (0.46, 0.55, 0.05),
            (0.54, 0.72, 0.08),
            (0.46, 0.90, 0.05),
            (0.42, 1.0, 0.05),
            (0.50, 1.14, 0.06),
            (0.42, 1.30, 0.05),
            (r, 1.42, 0.2),
            (r, length - 0.75),
            (r, length - 0.35, 0.03),
            (r + 0.05, length - 0.30, 0.03),
            (r + 0.05, length - 0.12, 0.03),
            (r - 0.02, length - 0.06, 0.03),
            (r - 0.05, length + 0.18, 0.08),
            (0.20, length + 0.20, 0.04),
            (0.17, length + 0.1),
            (0.16, length - 0.6),
            (0, length - 0.6),
        ],
        steps=6,
    )
    piece.add(
        "stem",
        solids.lathe("stem", stem, segments=96),
        brass,
        matrix=Matrix.Translation((-length / 2 + 0.52, 0, z)) @ Matrix.Rotation(math.pi / 2, 4, "Y"),
    )

    # Bit: a plate with the cuts of the wards.
    s = length / 2 - 1.55
    bit = [
        (s, -0.1),
        (s, -1.95, 0.05),
        (s + 0.42, -1.95, 0.03),
        (s + 0.42, -1.45, 0.03),
        (s + 0.62, -1.45, 0.03),
        (s + 0.62, -1.95, 0.03),
        (s + 1.02, -1.95, 0.03),
        (s + 1.02, -1.18, 0.03),
        (s + 1.20, -1.18, 0.03),
        (s + 1.20, -1.95, 0.03),
        (s + 1.62, -1.95, 0.05),
        (s + 1.62, -0.98, 0.03),
        (s + 1.40, -0.98, 0.03),
        (s + 1.40, -0.78, 0.03),
        (s + 1.62, -0.78, 0.03),
        (s + 1.62, -0.1),
    ]
    plate = solids.plate(
        "bit", [outline.rounded(bit, closed=True, steps=4)], 0.30, 0.05, grid=0.2, steps=3, base=z - 0.15
    )
    piece.add("bit", plate, brass)
    return piece.settle()
