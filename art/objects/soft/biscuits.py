"""Two round pressed biscuits and a few crumbs. No brand, no words."""

import math

import numpy as np

from . import _baked as baked
from . import _kit as k

RADIUS, THICK = 0.3, 0.062


def _biscuit_material():
    s = k.Shader("biscuit")
    bake = s.attr("bake")
    fine = s.noise(75, 6, 0.7)
    t = s.add(
        bake, s.add(s.math("MULTIPLY_ADD", s.noise(9, 5, 0.6), 0.8, -0.4), s.math("MULTIPLY_ADD", fine, 0.3, -0.15))
    )
    t = s.add(t, s.math("MULTIPLY_ADD", s.random(), 0.24, -0.12))
    color = s.ramp(
        t,
        [(0.0, (0.62, 0.42, 0.2)), (0.45, (0.53, 0.3, 0.11)), (0.8, (0.34, 0.145, 0.038)), (1.0, (0.17, 0.06, 0.016))],
    )
    s.set(
        Base_Color=color,
        Roughness=s.step(s.noise(14, 4), 0.35, 0.65, 0.42, 0.62),
        Specular_IOR_Level=0.35,
        Normal=s.bump(s.add(fine, s.mul(s.noise(24, 4), 0.8)), 0.24, 0.005),
    )
    s.scatter(0.2, (1.0, 0.65, 0.35), 0.012)
    return s.mat


def biscuit(collection, material, seed=0):
    """Pressed biscuit: scalloped rim, a ring of beads and a grid of pricks."""
    n, m = 480, 150
    a = np.linspace(0, k.TAU, n, endpoint=False)
    rim = RADIUS * (1 + 0.011 * np.abs(np.sin(a * 17)) - 0.006)
    q = np.concatenate([np.linspace(0, 0.93, m - 40), np.linspace(0.93, 1, 41)[1:]])
    Q = np.broadcast_to(q, (n, m))
    x, y = np.cos(a)[:, None] * rim[:, None] * Q, np.sin(a)[:, None] * rim[:, None] * Q
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, c=4: k.fbm(flat * f, c, seed=seed + o).reshape(x.shape)
    r = np.hypot(x, y)
    shoulder = np.sqrt(np.maximum(1 - k.smoothstep(0.94, 1.0, Q) ** 2 * 0.9, 0))
    top = THICK * shoulder + 0.003 * noise(3.5, 0) + 0.0012 * noise(20, 1)
    frame = np.exp(-(((r - 0.236) / 0.007) ** 2))
    beads = np.exp(-(((r - 0.262) / 0.009) ** 2)) * (0.5 + 0.5 * np.cos(a * 46))[:, None]
    top += 0.0045 * frame + 0.0045 * beads
    pricks = np.zeros_like(x)
    spots = (
        [(0, 0)]
        + [(0.085 * math.cos(g), 0.085 * math.sin(g)) for g in np.arange(6) * k.TAU / 6 + 0.2]
        + [(0.168 * math.cos(g), 0.168 * math.sin(g)) for g in np.arange(12) * k.TAU / 12]
    )
    for px, py in spots:
        pricks = np.maximum(pricks, np.exp(-((((x - px) ** 2 + (y - py) ** 2) / 0.0075**2) ** 1.5)))
    top -= 0.016 * pricks
    bake = 0.24 + 0.55 * k.smoothstep(0.78, 1.0, Q) + 0.2 * frame + 0.18 * beads + 0.25 * noise(4, 3) - 0.1 * pricks
    P = np.stack([x, y, top], -1)
    faces = k.grid_faces(n, m, close_u=True)
    skirt = np.stack([np.cos(a) * rim, np.sin(a) * rim, np.zeros(n)], 1)
    # Close the side down to the table.
    i = np.arange(n)
    j = (i + 1) % n
    last = i * m + m - 1
    side = np.stack([last, j * m + m - 1, n * m + j, n * m + i], 1)
    bake = np.clip(np.append(bake.ravel(), np.full(n, 0.6)), 0, 1)
    verts = np.concatenate([P.reshape(-1, 3), skirt])
    return k.mesh_object(collection, "biscuit", verts, np.concatenate([faces, side]), material, {"bake": bake})


def build(collection, seed=4):
    """One leans on the other, for the side of a cup."""
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "biscuits")
    dough = _biscuit_material()
    low, high = biscuit(collection, dough, 7), biscuit(collection, dough, 8)
    low.parent = high.parent = root
    low.location, low.rotation_euler.z = (-0.17, 0.12, 0), 0.4
    high.location, high.rotation_euler = (0.17, -0.12, 0.03), (0, math.radians(6.5), -0.62)
    n = 80
    g, q = rng.uniform(0, k.TAU, n), np.abs(rng.normal(0, 1, n))
    spots = np.stack([0.10 + 0.17 * q * np.cos(g), -0.36 + 0.12 * q * np.sin(g)], 1)
    baked.crumbs(
        collection,
        "biscuits.crumbs",
        spots,
        ((0.36, 0.18, 0.055), (0.68, 0.46, 0.22)),
        0.040,
        seed,
        flake=0.2,
        parent=root,
    )
    return root
