"""Steel water bottle lying on its side, with a screw cap and a carrying loop."""

import math

from mathutils import Matrix

from . import finish, kit, metals, outline, solids


def build(collection):
    """Along +X, cap to the right. Rests on the widest part of the body."""
    piece = kit.Assembly(collection, "bottle")
    r = 3.45
    shape = outline.rounded(
        [
            (0, 0.35),
            (2.5, 0.30, 0.2),
            (2.85, 0.0, 0.12),
            (r - 0.05, 0.0, 0.35),
            (r, 0.9),
            (r, 1.35, 0.03),
            (r - 0.05, 1.42, 0.03),
            (r, 1.49, 0.03),
            (r, 13.6, 2.4),
            (2.05, 16.6, 1.5),
            (1.98, 17.4, 0.2),
            (2.14, 17.5, 0.06),
            (2.14, 17.72, 0.06),
            (1.98, 17.8, 0.05),
            (1.98, 18.3),
        ],
        steps=16,
    )
    # Half a turn on its own axis first: the marks are drawn where the unrolled side has no seam.
    lay = Matrix.Translation((-10.4, 0, r)) @ Matrix.Rotation(math.pi / 2, 4, "Y") @ Matrix.Rotation(math.pi, 4, "Z")
    # A bag and a gym floor: a few long rubs around the belly, none of them alike.
    marks = (("seed", 11), ("count", 9), ("reach", (13.0, 3.6)), ("width", 0.020), ("heading", (72, 34)), ("wrap", r))
    steel = metals.steel(brushed="round", shine=0.58, uneven=0.3, scored=marks)
    piece.add("shell", solids.lathe("shell", shape, segments=256), steel, matrix=lay)

    def ribs(angle, z):
        return 1 + 0.014 * max(-0.5, math.cos(angle * 40)) if 0.25 < z < 2.0 else 1

    black = finish.plastic(tone=(0.017, 0.017, 0.018), rough=0.42)
    lid = outline.rounded(
        [
            (0, 0.0),
            (2.32, 0.0, 0.08),
            (2.38, 0.24),
            (2.38, 0.26),
            (2.38, 1.1),
            (2.38, 1.99),
            (2.38, 2.01),
            (2.36, 2.3, 0.28),
            (1.5, 2.42, 0.2),
            (0, 2.42),
        ],
        steps=8,
    )
    piece.add(
        "lid", solids.lathe("lid", lid, segments=480, warp=ribs), black, matrix=lay @ Matrix.Translation((0, 0, 17.95))
    )
    ring = solids.lathe(
        "collar", outline.rounded([(1.9, 0), (2.30, 0, 0.05), (2.30, 0.16, 0.05), (1.9, 0.16)]), segments=192
    )
    piece.add("collar", ring, metals.steel(shine=0.6), matrix=lay @ Matrix.Translation((0, 0, 17.76)))

    loop = outline.spline(
        [
            (9.0, 2.05, r),
            (10.4, 2.25, r - 0.2),
            (12.0, 1.7, r - 0.9),
            (12.7, 0.0, r - 1.3),
            (12.0, -1.7, r - 0.9),
            (10.4, -2.25, r - 0.2),
            (9.0, -2.05, r),
        ],
        20,
    )
    strap = solids.tube(
        "loop", outline.resample(loop, 0.15), 1.0, section=outline.rounded_rect(0.34, 0.95, 0.13, steps=4)
    )
    piece.add("loop", strap, black)
    for side in (-1, 1):
        pin = solids.lathe(
            "pin", outline.rounded([(0, 0), (0.42, 0), (0.42, 0.16, 0.05), (0.2, 0.22, 0.05), (0, 0.2)]), segments=48
        )
        piece.add("pin", pin, metals.steel(shine=0.6), matrix=kit.pose((8.9, 2.42 * side, r), (-90 * side, 0, 0)))
    return piece.root
