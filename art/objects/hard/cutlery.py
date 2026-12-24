"""Fork, knife and spoon in plain stainless steel, scratched by years of drawers."""

import math

import numpy as np

from . import finish, kit, outline
from .wear import mark_wear

HANDLE = [(0.0, 0.74), (0.35, 1.02), (1.6, 1.0), (4.5, 0.78), (8.0, 0.50), (10.5, 0.40)]


def _sides(half):
    """Closed outline from (x, half width) pairs."""
    line = outline.spline(half, 14)
    return np.concatenate([line * np.array([1, -1]), line[::-1]])


def _step(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def _handle_curve(x):
    """Side view of the handle: rests near its end, rises to the neck."""
    return 0.10 + 1.25 * _step((x - 1.5) / 9.5) - 0.55 * _step((x - 10.0) / 4.5)


def _fork():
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
    mesh = kit.plate("fork", [ring], 0.20, 0.075, grid=(0.22, 0.30), steps=4)

    def shape(co):
        x, y, z = co.T
        head = _step((x - 12.4) / 2.2)
        curve = _handle_curve(x) + 0.95 * _step((x - 15.5) / 5.5) - 0.62 * _step((x - 13.0) / 3.0)
        dish = head * 0.13 * (y / 1.2) ** 2
        ridge = (1 - head) * 0.05 * np.maximum(0, 1 - (y / 0.8) ** 2) * (z > 0.1)
        thin = 1 - 0.35 * _step((x - 15.0) / 4.0)
        return np.stack([x - 10.0, y, curve + dish + ridge + z * thin], axis=1)

    return kit.bend(mesh, shape)


def _spoon():
    half = [
        (0.0, 0.30),
        (0.12, 0.62),
        (0.55, 0.90),
        (1.8, 0.86),
        (5.0, 0.60),
        (8.5, 0.38),
        (11.6, 0.33),
        (12.8, 0.55),
        (13.8, 1.45),
        (15.4, 2.08),
        (17.2, 1.92),
        (18.5, 1.18),
        (19.05, 0.42),
        (19.12, 0.12),
    ]
    mesh = kit.plate("spoon", [_sides(half)], 0.17, 0.07, grid=(0.20, 0.20), steps=4)

    def shape(co):
        x, y, z = co.T
        reach = np.sqrt(((x - 15.95) / 3.25) ** 2 + (y / 2.12) ** 2)
        bowl = -0.82 * np.clip(1 - reach**2, 0, 1) ** 0.85
        rise = 0.42 * _step((x - 12.0) / 1.8)
        ridge = (1 - _step((x - 11.0) / 1.5)) * 0.05 * np.maximum(0, 1 - (y / 0.8) ** 2) * (z > 0.08)
        return np.stack(
            [x - 9.5, y, _handle_curve(x) * (1 - 0.55 * _step((x - 11) / 3)) + rise + bowl + ridge + z + 0.02], axis=1
        )

    return kit.bend(mesh, shape)


def _knife():
    back = outline.spline(
        [
            (0.0, 0.36),
            (0.15, 0.68),
            (0.6, 0.88),
            (3.0, 0.86),
            (8.0, 0.70),
            (9.6, 0.62),
            (10.6, 0.78),
            (13.0, 0.86),
            (17.5, 0.80),
            (20.6, 0.42),
            (21.7, -0.20),
        ],
        12,
    )
    edge = outline.spline(
        [
            (21.7, -0.20),
            (21.2, -0.62),
            (19.5, -0.98),
            (15.0, -1.08),
            (11.2, -0.98),
            (10.2, -0.66),
            (9.4, -0.62),
            (8.0, -0.70),
            (3.0, -0.86),
            (0.6, -0.88),
            (0.15, -0.68),
            (0.0, -0.36),
        ],
        12,
    )
    edge = np.array([(x, y + (0.022 * abs(math.sin(x * 16)) if 14.5 < x < 20.6 else 0)) for x, y in edge])
    ring = np.concatenate([back, edge[1:]])[::-1]
    mesh = kit.plate("knife", [ring], 0.42, 0.15, grid=(0.4, 0.14), steps=4)

    def shape(co):
        x, y, z = co.T
        blade = _step((x - 9.8) / 1.0)
        towards = np.clip((y + 1.08) / 1.7, 0, 1)
        flat = 0.05 + 0.11 * towards
        body = (z - 0.21) * (1 - blade + blade * flat / 0.21)
        return np.stack([x - 10.8, y, 0.21 + 0.10 * blade + body], axis=1)

    return kit.bend(mesh, shape)


def build(collection, kind="fork"):
    """`kind`: "fork" (20 cm), "spoon" (19) or "knife" (22). Lies along X, handle to the left."""
    piece = kit.Assembly(collection, kind)
    mesh = {"fork": _fork, "spoon": _spoon, "knife": _knife}[kind]()
    kit.smooth(mesh, 50)
    mark_wear(mesh)
    lowest = min(v.co.z for v in mesh.vertices)
    piece.add(kind, mesh, finish.steel(brushed="long", shine=0.52, tint=(0.70, 0.685, 0.66)), at=(0, 0, -lowest))
    return piece.root
