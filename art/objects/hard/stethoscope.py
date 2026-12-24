"""Stethoscope laid in a loop: metal ear tubes, rubber hose and a steel chest piece."""

import numpy as np
from mathutils import Matrix, Vector

from . import finish, kit, outline


def _chest_piece(piece, at, turn):
    """Diaphragm up: the pale disc with a dark ring is what everyone knows from the picture."""
    steel, black = finish.steel(brushed="round", shine=0.62), finish.plastic(tone=(0.02, 0.02, 0.021), rough=0.3)
    head = piece.group("head", at=at, turn=turn)
    drum = outline.rounded(
        [
            (0, 0.02),
            (1.30, 0.0, 0.12),
            (1.52, 0.45, 0.2),
            (0.86, 1.05, 0.3),
            (0.90, 1.35, 0.2),
            (1.9, 1.62, 0.25),
            (2.30, 1.70, 0.10),
            (2.38, 1.90, 0.10),
            (2.28, 2.06, 0.08),
            (1.9, 2.10),
        ],
        steps=8,
    )
    piece.add("drum", kit.lathe("drum", drum, segments=224), steel, parent=head)
    rim = outline.rounded(
        [(1.80, 1.98), (2.06, 1.98, 0.04), (2.05, 2.16, 0.07), (1.92, 2.22, 0.05), (1.80, 2.17, 0.03), (1.80, 1.98)],
        steps=6,
    )
    piece.add("rim", kit.lathe("rim", rim, segments=224), black, parent=head)
    disc = outline.rounded([(1.88, 2.10), (1.64, 2.135, 0.03), (1.58, 2.115, 0.03), (0.9, 2.12), (0, 2.12)])
    piece.add(
        "diaphragm",
        kit.lathe("diaphragm", disc, segments=192),
        finish.plastic(tone=(0.40, 0.395, 0.37), rough=0.3, wear=0.8),
        parent=head,
    )
    stem = kit.lathe(
        "stem",
        outline.rounded(
            [
                (0, 0),
                (0.44, 0, 0.05),
                (0.44, 1.0, 0.05),
                (0.34, 1.1, 0.05),
                (0.34, 1.42, 0.04),
                (0.42, 1.5, 0.05),
                (0.42, 1.72, 0.05),
                (0.33, 1.8),
                (0.33, 2.8),
                (0, 2.8),
            ]
        ),
        segments=64,
    )
    piece.add("stem", stem, finish.steel(shine=0.7), parent=head, matrix=kit.pose((0.7, 0, 1.12), (0, 90, 0)))


def _ear(piece, path, side):
    tube = outline.resample(outline.spline(path, 20), 0.15)
    piece.add("ear-tube", kit.rod("ear-tube", tube, 0.30, sides=28), finish.chrome(age=0.5))
    end, before = tube[-1], tube[-6]
    aim = end - before
    aim /= np.linalg.norm(aim)
    matrix = Matrix.Translation(end - aim * 0.35) @ Vector(aim).to_track_quat("Z", "Y").to_matrix().to_4x4()
    tip = kit.lathe(
        "ear-tip",
        [
            (0.28, -0.02),
            *(
                tuple(p)
                for p in outline.spline(
                    [(0.42, 0.02), (0.60, 0.34), (0.61, 0.66), (0.44, 1.02), (0.20, 1.20), (0.11, 1.12)], 9
                )
            ),
        ],
        segments=64,
    )
    piece.add("ear-tip", tip, finish.rubber(tone=(0.02, 0.019, 0.019)), matrix=matrix)


def build(collection):
    piece = kit.Assembly(collection, "stethoscope")
    hose = finish.rubber(tone=(0.0040, 0.0150, 0.0122))
    r = 0.56

    # The hose leaves the chest piece, goes round once and climbs over itself to the fork.
    way = [
        (6.05, -3.88, 1.12),
        (4.7, -3.55, 1.0),
        (2.2, -4.7, r),
        (-1.2, -7.6, r),
        (-5.6, -7.4, r),
        (-8.6, -4.0, r),
        (-8.2, 0.6, r),
        (-4.4, 3.4, r),
        (0.4, 2.6, r),
        (3.6, -0.6, r + 0.1),
        (3.4, -4.4, r * 3 + 0.02),
        (0.2, -5.6, r + 0.2),
        (-3.0, -3.8, r),
        (-3.9, -1.2, r),
        (-2.6, 1.5, r * 2.2),
        (-1.5, 3.6, r * 3),
        (-1.0, 5.6, r * 1.3),
    ]
    path = outline.resample(outline.spline(way, 24), 0.18)
    path[:, 2] = np.maximum(path[:, 2], r)
    # The rubber closes over the steel stem and swells just after it.
    along = 0.18 * np.arange(len(path))
    grip = r * (1 - 0.24 * np.exp(-along / 0.09) + 0.06 * np.exp(-(((along - 0.5) / 0.22) ** 2)))
    piece.add("hose", kit.tube("hose", path, grip, sides=36), hose)
    _chest_piece(piece, at=(8.6, -4.9, 0), turn=(0, 0, 158))

    fork = (-1.0, 5.4, r * 1.3)
    for side in (-1, 1):
        branch = [
            fork,
            (-0.95 + 0.35 * side, 6.2, 0.62),
            (-0.8 + 0.95 * side, 7.4, 0.58),
            (-0.7 + 1.55 * side, 8.6, 0.5),
        ]
        branch = outline.resample(outline.spline(branch, 16), 0.12)
        piece.add("branch", kit.tube("branch", branch, lambda t: 0.56 - 0.10 * t, sides=32), hose)
        x = -0.7
        arm = [
            (x + 1.50 * side, 8.4, 0.5),
            (x + 2.6 * side, 10.4, 0.42),
            (x + 3.4 * side, 12.6, 0.42),
            (x + 3.0 * side, 14.6, 0.6),
            (x + 1.7 * side, 15.8, 0.9),
            (x + 1.0 * side, 16.2, 1.0),
        ]
        _ear(piece, arm, side)
    spring = [
        (-0.7 - 2.45, 10.1, 0.62),
        (-0.7 - 1.3, 9.0, 0.66),
        (-0.7, 8.62, 0.68),
        (-0.7 + 1.3, 9.0, 0.66),
        (-0.7 + 2.45, 10.1, 0.62),
    ]
    band = outline.resample(outline.spline(spring, 16), 0.12)
    piece.add(
        "spring",
        kit.tube("spring", band, 1.0, section=outline.rounded_rect(0.09, 0.42, 0.04, steps=3)),
        finish.steel(shine=0.5),
    )
    piece.body.location = (-0.2 * kit.CM, -4.4 * kit.CM, 0)
    return piece.settle()
