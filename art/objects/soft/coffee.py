"""Milky coffee: the liquid only, for the cup of the crockery. Origin on the surface, `RADIUS` wide."""

import numpy as np
from scipy.spatial import cKDTree

from . import _food as food
from . import _kit as k

RADIUS = 0.388


def _material():
    s = k.Shader("coffee")
    foam, wall = s.attr("foam"), s.attr("wall")
    swirl = s.noise(5.5, 5, 0.55, 1.6)
    fine = s.noise(38, 5, 0.6, 0.8)
    color = s.ramp(
        s.add(swirl, s.math("MULTIPLY_ADD", fine, 0.2, -0.1)),
        [(0.3, (0.13, 0.057, 0.024)), (0.55, (0.175, 0.083, 0.037)), (0.75, (0.25, 0.13, 0.064))],
    )
    color = s.mix(foam, color, (0.44, 0.285, 0.17))
    color = s.mix(s.mul(wall, 0.75), color, (0.62, 0.49, 0.36))
    s.set(
        Base_Color=color,
        Roughness=s.add(0.055, s.mul(foam, 0.32)),
        Specular_IOR_Level=0.45,
        Normal=s.bump(s.mul(fine, foam), 0.2, 0.004),
    )
    s.scatter(0.55, (1.0, 0.6, 0.35), 0.02)
    return s.mat


def build(collection, radius=RADIUS, seed=3, bubbles=900, parent=None):
    """Liquid disc of `radius` units (inner radius of the cup at the fill line)."""
    rng = np.random.default_rng(seed)
    n, rings = 900, 330
    a = np.linspace(0, k.TAU, n, endpoint=False)
    x, y, Q = food.disc((0, 0), (a, np.full(n, radius)), rings, 0.6)
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(x.shape)
    ring = k.fbm(np.stack([np.cos(a), np.sin(a), a * 0], 1) * 1.4, 3, seed=seed)[:, None]
    # Bubbles gather on the side the spoon left them, thin out, and a few drift inside.
    band = np.clip(0.055 + 0.13 * ring, 0.008, 0.2)
    g = rng.uniform(0, k.TAU, bubbles * 4)
    local = np.interp(g, a, band[:, 0], period=k.TAU)
    r = radius - 0.002 - np.abs(rng.normal(0, 1, len(g))) * local * 0.75
    loose = rng.random(len(g)) < 0.012
    r[loose] = radius * rng.random(loose.sum()) ** 0.5
    size = 0.0035 + 0.02 * rng.random(len(g)) ** 5 + 0.004 * rng.random(len(g))
    size *= np.where(loose, 0.55, 1)
    r = np.minimum(np.abs(r), radius - size)
    spots = np.stack([r * np.cos(g), r * np.sin(g)], 1)
    kept = np.zeros((0, 3))
    for p, br in zip(spots, size):
        if len(kept) == bubbles:
            break
        if not ((kept[:, :2] - p) ** 2 < (0.86 * (br + kept[:, 2:])) ** 2).all(1).any():
            kept = np.vstack([kept, [*p, br]])
    dist, near = cKDTree(kept[:, :2]).query(np.stack([x.ravel(), y.ravel()], 1), k=6)
    br = kept[near, 2]
    d = dist / br
    height = (np.sqrt(np.maximum(1 - d**2, 0)) * br * 0.62).max(1).reshape(x.shape)
    wall = np.exp(-(((d - 0.95) / 0.16) ** 2)).max(1).reshape(x.shape)
    froth = k.smoothstep(1.5, 0.35, (radius - radius * Q) / np.maximum(band, 0.01)) * np.clip(
        0.75 + 0.8 * noise(9, 2), 0, 1
    )
    islands = k.smoothstep(0.2, 0.55, noise(4.2, 5) + 0.35 * noise(15, 6)) * 0.6
    foam = np.clip(np.maximum(froth, islands), 0, 1)
    climb = 0.016 * np.exp(-(radius * (1 - Q)) / 0.014)
    z = climb + height + 0.003 * foam + 0.0008 * noise(3, 9)
    return k.mesh_object(
        collection,
        "coffee",
        np.stack([x, y, z], -1).reshape(-1, 3),
        k.grid_faces(n, rings, close_u=True),
        _material(),
        {"foam": foam.ravel(), "wall": np.clip(wall, 0, 1).ravel()},
        parent=parent,
    )
