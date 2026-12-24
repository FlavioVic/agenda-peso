"""Reading glasses folded and left face up: the temples show through the lenses."""

import math

import numpy as np

from . import clear, finish, kit, meshes, metals, outline, solids

LENS_X = 3.32  # centre of each lens


def _lens(scale=0.0):
    """Soft rounded shape, fuller towards the outer top. `scale` grows it outwards."""
    pts = [
        (-2.42, 0.35),
        (-1.9, 1.62),
        (0.0, 2.02),
        (1.75, 1.78),
        (2.48, 0.62),
        (2.18, -0.92),
        (0.95, -1.92),
        (-0.85, -1.86),
        (-2.02, -0.98),
    ]
    ring = outline.spline(pts, 12, closed=True)
    if scale:
        away = np.roll(ring, -1, axis=0) - np.roll(ring, 1, axis=0)
        away /= np.linalg.norm(away, axis=1, keepdims=True)
        ring = ring + scale * np.stack([-away[:, 1], away[:, 0]], axis=1)
    return ring


def _front():
    """One outline around both rims, the bridge and the end pieces."""
    half = [
        (0.0, 0.98),
        (0.55, 1.02),
        (1.0, 1.42),
        (1.7, 2.12),
        (3.3, 2.46),
        (5.1, 2.24),
        (6.0, 1.84),
        (6.82, 1.62),
        (6.95, 1.22),
        (6.55, 0.86),
        (6.18, 0.42),
        (5.92, -0.98),
        (4.55, -2.32),
        (2.35, -2.28),
        (0.98, -1.28),
        (0.62, -0.22),
        (0.38, 0.22),
        (0.0, 0.34),
    ]
    right = outline.spline(half, 10)
    left = right[::-1] * np.array([-1, 1])
    ring = np.concatenate([right, left[1:-1]])
    return ring[::-1]


def _wrap(co):
    """Base curve of the front: the ends drop towards the table."""
    co[:, 2] -= 0.0085 * co[:, 0] ** 2
    return co


def build(collection):
    piece = kit.Assembly(collection, "glasses")
    acetate = finish.acetate()
    metal = metals.chrome(age=0.5)
    height = 1.30
    front = piece.group("front", at=(0, 0, height), turn=(-3.5, 0, 0))
    holes = [_lens() + np.array((LENS_X, 0)), _lens()[::-1] * np.array((-1, 1)) - np.array((LENS_X, 0))]
    rim = meshes.bend(solids.plate("rim", [_front(), *holes], 0.42, 0.17, grid=(0.35, None), steps=7), _wrap)
    piece.add("rim", meshes.smooth(rim, 45), acetate, parent=front)
    for side in (1, -1):
        shape = _lens(-0.03) * np.array((side, 1)) + np.array((LENS_X * side, 0))
        lens = solids.plate("lens", [shape[::side]], 0.16, 0.02, grid=0.4, base=0.10, wear=False)
        lens = meshes.bend(lens, lambda co, middle=LENS_X * side: _bulge(_wrap(co), middle))
        piece.add("lens", meshes.smooth(lens, 60), clear.pane(tint=(0.955, 0.965, 0.955), haze=0.8), parent=front)
        pin = solids.lathe("pin", outline.rounded([(0, 0), (0.10, 0), (0.10, 0.03, 0.02), (0, 0.035)]), segments=24)
        for dx in (0.0, 0.30):
            piece.add(
                "pin", pin, metal, at=(side * (6.28 + dx), 1.36 - dx * 0.25, 0.425 - 0.0085 * 6.4**2), parent=front
            )

    _temple(piece, acetate, metal, side=1, z=0.62, slope=-0.055)
    _temple(piece, acetate, metal, side=-1, z=0.24, slope=0.035)
    return piece.settle()


def _bulge(co, x):
    d = (co[:, 0] - x) ** 2 + co[:, 1] ** 2
    co[:, 2] += 0.10 * (1 - d / 6.0)
    return co


def _temple(piece, acetate, metal, side, z, slope):
    """Folded arm: starts at the hinge, crosses behind the lenses and hooks at the tip."""
    start = 6.55 * side
    run = [(0, 1.36), (3.5, 1.32), (7.0, 1.20), (9.6, 1.02), (11.0, 0.62), (12.2, -0.18), (13.1, -1.15)]
    path = [(start - side * x, y + slope * x, z + 0.012 * math.sin(x)) for x, y in run]
    path = outline.resample(outline.spline(path, 16), 0.12)
    section = outline.rounded_rect(2.0, 0.62, 0.26, steps=4)

    def width(t):
        base = 0.29 if t > 0.6 else 0.29 + 0.10 * (0.6 - t) / 0.6
        end = min(1, max(0.12, math.sqrt(max(0.0, 1 - max(0, (t - 0.975) / 0.025) ** 2))))
        return base * end

    piece.add("temple", solids.tube("temple", path, width, section=section, up=(0, 0, 1)), acetate)
    knuckle = solids.rod(
        "hinge",
        outline.resample([(start + 0.12 * side, 1.05, z + 0.1), (start + 0.12 * side, 1.62, z + 0.1)], 0.1),
        0.17,
        sides=16,
    )
    piece.add("hinge", knuckle, metal)
