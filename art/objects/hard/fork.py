"""Table fork in plain stainless steel, scratched by years of drawers."""

import math

import numpy as np
from mathutils import Matrix

from . import kit, meshes, metals, outline, solids
from .wear import mark_wear


def _step(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _handle_curve(x):
    """Side view of the handle: rests near its end, rises to the neck."""
    return 0.10 + 1.25 * _step((x - 1.5) / 9.5) - 0.55 * _step((x - 10.0) / 4.5)


def mesh():
    """20 cm long, along X, handle to the left, lowest point at zero."""
    neck = [
        (0.0, 0.30),
        (0.12, 0.62),
        (0.55, 0.90),
        (1.8, 0.86),
        (5.0, 0.60),
        (8.5, 0.38),
        (11.4, 0.34),
        (12.8, 0.50),
        (13.9, 1.02),
        (14.9, 1.26),
        (15.6, 1.28),
    ]
    lower = outline.spline([(x, -w) for x, w in neck], 12)
    tines = []
    centres = (-1.05, -0.35, 0.35, 1.05)
    for i, y in enumerate(centres):
        tip = 20.0 - 0.10 * abs(i - 1.5)
        low, high = (-1.28 if i == 0 else y - 0.20), (1.28 if i == 3 else y + 0.20)
        tines += [
            (18.4, y - 0.155),
            (tip - 0.25, y - 0.085),
            (tip - 0.05, y - 0.05),
            (tip, y),
            (tip - 0.05, y + 0.05),
            (tip - 0.25, y + 0.085),
            (18.4, y + 0.155),
        ]
        if i == 0:
            tines.insert(-7, (16.4, low + 0.02))
        if i < 3:
            gap = (y + centres[i + 1]) / 2
            slot = (
                [(16.2, y + 0.20)]
                + [
                    (15.55 - 0.15 * math.cos(a), gap + 0.15 * math.sin(a))
                    for a in np.linspace(-math.pi / 2, math.pi / 2, 9)
                ]
                + [(16.2, centres[i + 1] - 0.20)]
            )
            tines += slot
        else:
            tines.append((16.4, high - 0.02))
    upper = outline.spline([(x, w) for x, w in neck], 12)[::-1]
    ring = [tuple(p) for p in lower] + tines + [tuple(p) for p in upper]
    flat = solids.plate("fork", [ring], 0.20, 0.075, grid=(0.22, 0.30), steps=4)

    def shape(co):
        x, y, z = co.T
        head = _step((x - 12.4) / 2.2)
        curve = _handle_curve(x) + 0.95 * _step((x - 15.5) / 5.5) - 0.62 * _step((x - 13.0) / 3.0)
        dish = head * 0.13 * (y / 1.2) ** 2
        ridge = (1 - head) * 0.05 * np.maximum(0, 1 - (y / 0.8) ** 2) * (z > 0.1)
        thin = 1 - 0.35 * _step((x - 15.0) / 4.0)
        return np.stack([x - 10.0, y, curve + dish + ridge + z * thin], axis=1)

    meshes.smooth(meshes.bend(flat, shape), 50)
    lowest = min(v.co.z for v in flat.vertices)
    flat.transform(Matrix.Translation((0, 0, -lowest)))
    return mark_wear(flat)


def build(collection):
    piece = kit.Assembly(collection, "fork")
    piece.add("fork", mesh(), metals.steel(brushed="long", shine=0.52, tint=(0.70, 0.685, 0.66)))
    return piece.root
