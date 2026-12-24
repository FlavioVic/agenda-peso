"""The one-kilo brass weight: squat turned body, thin neck and a knob that shows in the shadow."""

import numpy as np

from . import kit, meshes, metals, outline, solids

RADIUS, BODY, HEIGHT = 2.6, 4.5, 8.0

# Where it was dropped once: angle on the shoulder, width and depth of the dent.
DENTS = [(2.30, 0.20, 0.060), (2.50, 0.10, 0.022), (5.1, 0.11, 0.024)]


def _profile():
    r, body, total = RADIUS, BODY, HEIGHT
    return outline.rounded(
        [
            (0, 0.08),
            (r * 0.74, 0.08, 0.06),
            (r * 0.79, 0.0, 0.06),
            (r - 0.02, 0.0, 0.10),
            # The foot stands out from the leaning side, so there is always a rim of brass on the page.
            (r, 0.52, 0.14),
            (r - 0.16, 0.66, 0.10),
            (r - 0.30, body - 0.94, 0.03),
            (r - 0.36, body - 0.90, 0.02),
            (r - 0.36, body - 0.82, 0.02),
            (r - 0.30, body - 0.78, 0.03),
            (r - 0.32, body, 0.26),
            (r * 0.73, body + 0.05, 0.05),
            (r * 0.71, body - 0.03, 0.04),
            (r * 0.665, body - 0.03, 0.04),
            (r * 0.645, body + 0.05, 0.05),
            (0.86, body + 0.09, 0.10),
            (0.54, body + 0.42, 0.40),
            (0.52, total - 1.95, 0.22),
            (0.88, total - 1.62, 0.22),
            (1.12, total - 0.98, 0.40),
            (0.96, total - 0.22, 0.34),
            (0.52, total, 0.20),
            (0.40, total - 0.035, 0.04),
            (0, total - 0.035),
        ],
        steps=8,
    )


def _dented(co):
    angle, radius = np.arctan2(co[:, 1], co[:, 0]) % outline.TAU, np.hypot(co[:, 0], co[:, 1])
    edge = RADIUS - 0.32
    for where, width, depth in DENTS:
        along = (angle - where) * edge
        near = np.exp(
            -((along / width) ** 2) - ((radius - edge) / (width * 0.9)) ** 2 - ((co[:, 2] - BODY) / width) ** 2
        )
        co[:, 0] -= np.cos(where) * depth * near
        co[:, 1] -= np.sin(where) * depth * near
        co[:, 2] -= 0.8 * depth * near
    return co


def build(collection, age=0.35):
    piece = kit.Assembly(collection, "weight")
    body = meshes.bend(solids.lathe("weight", _profile(), segments=320), _dented)
    piece.add("body", body, metals.turned_brass(age=age))
    return piece.root
