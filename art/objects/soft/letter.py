"""A sheet folded in three and opened again, with one rule to sign on and no words. Origin at the centre."""

import numpy as np

from . import _kit as k
from . import _paper as paper


def build(collection, seed=2, lift=1.0, size=(1.48, 2.1)):
    """Sheet (A5 by default, `size` in units) opened after being folded in three: the ends still want to close."""
    root = k.empty(collection, "letter")
    wide, tall = size
    x, y = paper.grid(wide, tall, 380, 640)
    third = tall / 6
    crease = np.zeros_like(x)
    bow = lambda d, slope: slope * (np.sqrt(np.maximum(d, 0) ** 2 + 0.02**2) - 0.02) * (1 - 0.17 * np.maximum(d, 0))
    top, low = y - third, -y - third
    skew = 1 + 0.2 * x
    z = lift * (bow(top, 0.36) * skew * (top > 0) + bow(low, 0.24) * (2 - skew) * (low > 0))
    z += 0.05 * np.maximum(1 - (y / third) ** 2, 0) * (1 + 0.4 * x)
    for line in (third, -third):
        near = y - line + 0.004 * paper.waves(x, y * 0, 4, seed)
        crease = np.maximum(
            crease,
            np.exp(-((near / 0.007) ** 2)) * np.clip(0.75 + 0.5 * paper.waves(x, y * 0 + line, 14, seed + 1), 0.15, 1),
        )
        z -= 0.004 * np.exp(-((near / 0.012) ** 2))
    z += 0.010 * paper.waves(x, y, 0.8, seed + 2) + 0.0022 * paper.waves(x, y, 4, seed + 3)
    corner = np.maximum(x / wide * 2 + y / tall * 2 - 1.8, 0)
    z += 0.5 * corner**1.6
    # One rule to sign on.
    ink = 0.62 * (np.abs(y + tall * 0.36) < 0.0042) * (np.abs(x - wide * 0.16) < wide * 0.22)
    z = z - z.min() + 0.002
    paper.sheet(
        collection,
        "letter.sheet",
        x,
        y,
        z,
        paper.let_light_through(paper.stock("letter")),
        root,
        np.clip(crease, 0, 1),
        ink,
    )
    return root
