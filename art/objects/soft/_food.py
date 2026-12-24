"""Shapes poured, laid or spread over a pile: outlines, polar grids and what is under them."""

import numpy as np
from scipy.ndimage import map_coordinates

from . import _kit as k


def sheet(collection, name, pile, z, inside, material, attrs=None, parent=None):
    """Height field mesh over the cells of `pile` where `inside` holds."""
    n = pile.n
    quads = k.grid_faces(n, n)
    keep = inside.ravel()[quads].all(1)
    quads = quads[keep]
    used, new = np.unique(quads, return_inverse=True)
    P = np.stack([pile.x, pile.y, z], -1).reshape(-1, 3)[used]
    attrs = {key: v.ravel()[used] for key, v in (attrs or {}).items()}
    return k.mesh_object(collection, name, P, new.reshape(-1, 4), material, attrs, parent=parent)


def outline(size, turn=0.0, wobble=0.12, rough=0.03, seed=0, n=640):
    """Closed curve of a spill: radius for each of `n` angles, from an ellipse with noise."""
    a = np.linspace(0, k.TAU, n, endpoint=False)
    c, s = np.cos(a - turn) / size[0], np.sin(a - turn) / size[1]
    ring = np.stack([np.cos(a), np.sin(a), a * 0 + seed * 1.37], 1)
    return a, (1 + wobble * k.fbm(ring * 1.3, 3, seed=seed) + rough * k.fbm(ring * 7, 3, seed=seed + 1)) / np.hypot(
        c, s
    )


def disc(center, edge, rings, power=0.8):
    """Points of a polar grid that fills an outline, finer towards the rim. Also the share of the radius."""
    a, r = edge
    q = np.linspace(0, 1, rings) ** power
    Q = np.broadcast_to(q, (len(a), rings))
    x = center[0] + np.cos(a)[:, None] * r[:, None] * q
    y = center[1] + np.sin(a)[:, None] * r[:, None] * q
    return x, y, Q


def inside_share(pile, center, edge):
    """For each cell of the pile, its distance from the centre as a share of the outline radius."""
    a, r = edge
    dx, dy = pile.x - center[0], pile.y - center[1]
    g = np.mod(np.arctan2(dy, dx), k.TAU)
    return np.hypot(dx, dy) / np.interp(g, np.append(a, k.TAU), np.append(r, r[0]))


def sample(pile, field, x, y):
    i, j = (x - pile.cx + pile.half) / pile.cell, (y - pile.cy + pile.half) / pile.cell
    return map_coordinates(field, [i.ravel(), j.ravel()], order=1, mode="nearest").reshape(np.shape(x))
