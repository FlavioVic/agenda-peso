"""Cotton skipping rope wound in loose loops, with turned wooden handles."""

import itertools
import math

import numpy as np
from mathutils import Matrix, Vector
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.spatial import cKDTree

from . import finish, kit, outline, solids

ROPE = 0.40


def _strands(lobes=3, count=42):
    """Section of a laid rope: three strands pressed together."""
    out = []
    for i in range(count):
        a = outline.TAU * i / count
        near = min(abs(((a - outline.TAU * k / lobes) + math.pi) % outline.TAU - math.pi) for k in range(lobes))
        # distance to the outline of a circle of radius .54 centred at .46
        out.append((0.46 * math.cos(near) + math.sqrt(max(0.0, 0.54**2 - (0.46 * math.sin(near)) ** 2)), a))
    return [(r * math.cos(a), r * math.sin(a)) for r, a in out]


def _handle():
    # half-round end, waist, palm swell, shoulder ring and the nose where the rope comes out
    curve = [
        (0.62, 0.02),
        (1.02, 0.16),
        (1.22, 0.55),
        (1.17, 1.05),
        (1.01, 1.75),
        (0.99, 2.7),
        (1.12, 4.2),
        (1.22, 6.0),
        (1.16, 7.6),
        (1.02, 9.0),
        (1.03, 9.45),
        (1.18, 9.80),
        (1.21, 10.10),
        (1.10, 10.38),
        (0.96, 10.75),
        (0.80, 11.10),
        (0.52, 11.30),
        (0.44, 11.18),
    ]
    shape = [(0.0, 0.0), (0.35, 0.0)] + [tuple(p) for p in outline.spline(curve, 8)]
    dense = []
    for (r1, z1), (r2, z2) in itertools.pairwise(shape):
        steps = max(1, int(abs(z2 - z1) / 0.12))
        dense += [(r1 + (r2 - r1) * k / steps, z1 + (z2 - z1) * k / steps) for k in range(steps)]
    dense.append(shape[-1])
    # two turned grooves near the front
    grooved = [(r - 0.05 * sum(math.exp(-(((z - g) / 0.05) ** 2)) for g in (8.55, 8.85)), z) for r, z in dense]
    return solids.lathe("handle", grooved, segments=128)


def build(collection, loops=4):
    piece = kit.Assembly(collection, "jump-rope")
    wood, rope = (
        finish.wood(light=(0.355, 0.200, 0.092), dark=(0.165, 0.080, 0.033), axis="z", worn=0.5, shine=0.6, fine=0.8),
        finish.cotton(),
    )

    # Two handles side by side; the rope leaves one, winds and comes back to the other.
    grips = [((-7.6, -8.2, 1.21), 16), ((-5.3, -11.2, 1.21), 29)]
    ends = []
    handle = _handle()
    for at, heading in grips:
        aim = (
            Matrix.Translation(at)
            @ Matrix.Rotation(math.radians(heading), 4, "Z")
            @ Matrix.Rotation(math.pi / 2, 4, "Y")
        )
        piece.add("handle", handle, wood, matrix=aim)
        ends.append((aim @ Vector((0, 0, 10.9)), Matrix.Rotation(math.radians(heading), 4, "Z") @ Vector((1, 0, 0))))

    points = []
    (start, out), (finish_at, back) = ends
    points += [tuple(start), tuple(start + out * 1.8 + Vector((0, 0, -0.35)))]
    wind = 9
    for k in range(loops * wind + 4):
        a = math.radians(-38) + outline.TAU * k / wind
        lap = k / wind
        rx = 7.7 + 0.75 * math.sin(lap * 2.3 + 0.4) - 0.35 * lap
        ry = 6.5 + 0.65 * math.cos(lap * 2.9) - 0.30 * lap
        cx, cy = 0.9 + 0.55 * math.sin(lap * 3.7), 2.9 + 0.5 * math.cos(lap * 2.7 + 1)
        points.append((cx + rx * math.cos(a), cy + ry * math.sin(a), ROPE))
    points += [tuple(finish_at + back * 2.4 + Vector((0, 0, -0.5))), tuple(finish_at + back * 0.9), tuple(finish_at)]
    path = outline.resample(outline.spline(points, 14), 0.16)
    path = _pile(path, ROPE)
    turns = len(path) * 0.16 / 2.3
    piece.add("rope", solids.tube("rope", path, ROPE, section=_strands(), twist=outline.TAU * turns), rope)
    piece.body.location = (0, 1.0 * kit.CM, 0)
    return piece.settle()


def _pile(path, radius):
    """Lifts the later lap wherever it crosses an earlier one, with a slope a rope can follow."""
    path = path.copy()
    height = path[:, 2].copy()
    for _ in range(3):
        tree = cKDTree(path[:, :2])
        for i, near in enumerate(tree.query_ball_point(path[:, :2], radius * 1.9)):
            below = [j for j in near if j < i - 14]
            if below:
                d = np.linalg.norm(path[below, :2] - path[i, :2], axis=1)
                need = height[below] + np.sqrt(np.maximum(0, (1.94 * radius) ** 2 - d**2))
                height[i] = max(height[i], need.max())
        height = np.maximum(height, gaussian_filter1d(maximum_filter1d(height, 5), 5) - 0.02)
        height = np.maximum(gaussian_filter1d(height, 2.2), path[:, 2])
    path[:, 2] = height
    return path
