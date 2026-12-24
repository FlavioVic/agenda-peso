"""Stethoscope laid in a loop: metal ear tubes, rubber hose and a steel chest piece."""

import numpy as np
from mathutils import Matrix, Vector

from . import finish, kit, meshes, metals, outline, solids
from .wear import mark

RADIUS = 0.56
# One arm of the Y, from the end of the hose to where the rubber lets go of the steel.
ARM = [(0.22, 0.55, 0.66), (0.62, 1.35, 0.60), (1.10, 2.15, 0.55), (1.62, 3.05, 0.5)]


def _chest_piece(piece, at, turn):
    """Diaphragm up: the pale disc with a dark ring is what everyone knows from the picture."""
    steel, black = metals.steel(brushed="round", shine=0.62), finish.plastic(tone=(0.02, 0.02, 0.021), rough=0.3)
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
    piece.add("drum", solids.lathe("drum", drum, segments=224), steel, parent=head)
    rim = outline.rounded(
        [(1.80, 1.98), (2.06, 1.98, 0.04), (2.05, 2.16, 0.07), (1.92, 2.22, 0.05), (1.80, 2.17, 0.03), (1.80, 1.98)],
        steps=6,
    )
    piece.add("rim", solids.lathe("rim", rim, segments=224), black, parent=head)
    disc = outline.rounded([(1.88, 2.10), (1.64, 2.135, 0.03), (1.58, 2.115, 0.03), (0.9, 2.12), (0, 2.12)])
    piece.add(
        "diaphragm",
        solids.lathe("diaphragm", disc, segments=192),
        finish.plastic(tone=(0.40, 0.395, 0.37), rough=0.3, wear=0.8),
        parent=head,
    )
    stem = solids.lathe(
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
    piece.add("stem", stem, metals.steel(shine=0.7), parent=head, matrix=kit.pose((0.7, 0, 1.12), (0, 90, 0)))


def _ear(piece, path, side):
    tube = outline.resample(outline.spline(path, 20), 0.15)
    piece.add("ear-tube", solids.rod("ear-tube", tube, 0.30, sides=28), metals.chrome(age=0.5))
    end, before = tube[-1], tube[-6]
    aim = end - before
    aim /= np.linalg.norm(aim)
    matrix = Matrix.Translation(end - aim * 0.35) @ Vector(aim).to_track_quat("Z", "Y").to_matrix().to_4x4()
    tip = solids.lathe(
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


def _hose(way, fork):
    """Hose and both arms of the Y in one moulding: there is no joint to be seen."""
    x, y = fork
    # The trunk goes on as a web between the arms, and each arm grows out of it.
    path = outline.resample(outline.spline([*way, (x, y + 0.55, 0.66), (x + 0.03, y + 1.15, 0.60)], 24), 0.18)
    path[:, 2] = np.maximum(path[:, 2], RADIUS)
    along = 0.18 * np.arange(len(path))
    left = along[-1] - along
    # The rubber closes over the steel stem and swells just after it. It thickens again to divide.
    grip = 1 - 0.24 * np.exp(-along / 0.09) + 0.06 * np.exp(-(((along - 0.5) / 0.22) ** 2))
    grip += 0.12 * np.exp(-(((left - 1.9) / 0.9) ** 2)) - 0.62 * np.exp(-((left / 0.95) ** 2))
    parts, lines = [solids.tube("hose", path, RADIUS * grip, sides=28)], [path]
    start = path[left > 2.6][-1]
    for side in (-1, 1):
        branch = [start, (x + 0.06 * side, y - 0.35, 0.80), *((u * side + x + 0.03 * v, y + v, z) for u, v, z in ARM)]
        branch = outline.resample(outline.spline(branch, 16), 0.12)
        parts.append(solids.tube("arm", branch, lambda t: 0.30 + 0.20 * min(1, t / 0.38) - 0.04 * t, sides=28))
        lines.append(branch)
    hose = meshes.moulded(meshes.join("hose", parts), voxel=0.055, rounds=30)
    return _handled(hose, np.concatenate(lines), fork)


def _handled(mesh, line, fork):
    """Polished on the outside of every bend, dusty in the crotch of the Y and near the stem."""
    points = np.array([v.co for v in mesh.vertices])
    ahead, behind = np.roll(line, -5, axis=0), np.roll(line, 5, axis=0)
    inward = (ahead + behind) / 2 - line
    inward[np.linalg.norm(ahead - behind, axis=1) > 3] = 0  # where one line ends and the next begins
    inward[:5] = inward[-5:] = 0
    near = np.array([np.argmin(((line - p) ** 2).sum(1)) for p in points])
    outside = -((points - line[near]) * inward[near]).sum(1) / (RADIUS * 0.10)
    crotch = np.array((fork[0], fork[1] + 1.3, 0.75))
    hidden = np.exp(-(((points - crotch) / (0.42, 0.7, 0.8)) ** 2).sum(1)) + np.exp(-((points - line[0]) ** 2).sum(1))
    return mark(mesh, edge=np.clip(outside, 0, 1), cavity=np.clip(hidden, 0, 1))


def build(collection):
    piece = kit.Assembly(collection, "stethoscope")
    r = RADIUS

    # The hose leaves the chest piece, goes round once and climbs over itself to the fork. Where it
    # crosses itself it clears by more than a voxel, or the moulding would weld the two.
    way = [
        (5.88, -4.52, 1.12),
        (4.5, -4.42, 1.0),
        (1.9, -5.6, r),
        (-1.5, -7.4, r),
        (-5.6, -7.3, r),
        (-8.6, -4.0, r),
        (-8.2, 0.6, r),
        (-4.6, 3.3, r),
        (0.2, 2.7, r),
        (2.9, 0.0, r),
        (2.2, -3.0, r),
        (-0.7, -4.2, r),
        (-3.4, -2.8, r),
        (-3.8, -0.3, r + 0.1),
        (-2.6, 1.9, r * 2.3),
        (-1.5, 3.7, r * 3 + 0.16),
        (-1.0, 5.6, r * 1.3),
    ]
    piece.add("hose", _hose(way, (-0.95, 5.6)), finish.rubber(tone=(0.0040, 0.0150, 0.0122), used=1.0))
    _chest_piece(piece, at=(8.6, -4.9, 0), turn=(0, 0, 172))

    x = -0.7
    for side in (-1, 1):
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
        (x - 2.45, 10.1, 0.62),
        (x - 1.3, 9.0, 0.66),
        (x, 8.62, 0.68),
        (x + 1.3, 9.0, 0.66),
        (x + 2.45, 10.1, 0.62),
    ]
    band = outline.resample(outline.spline(spring, 16), 0.12)
    piece.add(
        "spring",
        solids.tube("spring", band, 1.0, section=outline.rounded_rect(0.09, 0.42, 0.04, steps=3)),
        metals.steel(shine=0.5),
    )
    piece.body.location = (-0.2 * kit.CM, -4.4 * kit.CM, 0)
    return piece.settle()
