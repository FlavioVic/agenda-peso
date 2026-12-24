"""A banana lying on its side, just ripe. Origin at the middle, on the table."""

import math

import numpy as np

from . import _kit as k


def _peel_material():
    s = k.Shader("banana.peel")
    green, dark, rib = s.attr("green"), s.attr("dark"), s.attr("rib")
    broad = s.noise(5, 5, 0.6)
    fibre = s.noise(
        1,
        5,
        0.6,
        vector=s.node("CombineXYZ", {0: s.mul(s.attr("along"), 7), 1: s.mul(s.attr("around"), 60), 2: 0.0}).outputs[0],
    )
    color = s.mix(broad, (0.62, 0.36, 0.035), (0.7, 0.45, 0.065))
    color = s.mix(
        s.step(s.add(green, s.math("MULTIPLY_ADD", broad, 0.6, -0.3)), 0.25, 0.9, 0, 0.75), color, (0.3, 0.33, 0.05)
    )
    color = s.hsv(color, v=s.step(fibre, 0.3, 0.7, 0.9, 1.05))
    # Sugar spots: small, uneven, clustered, some run together along the ribs.
    spots = 0.0
    for scale, size in ((30, 0.3), (62, 0.3), (120, 0.32)):
        v = s.warp(0.012, 45)
        pick = s.node("SeparateColor", {0: s.voronoi(scale, v, out="Color")})
        big = s.step(pick.outputs[0], 0.35, 1.0, 0.0, size)
        spots = s.math("MAXIMUM", spots, s.step(s.math("DIVIDE", s.voronoi(scale, v), s.add(big, 0.001)), 1.0, 0.72))
    where = s.step(s.add(s.noise(6, 4, 0.6), s.mul(rib, 0.16)), 0.44, 0.64)
    spots = s.mul(spots, where)
    color = s.mix(s.mul(spots, 0.88), color, (0.085, 0.032, 0.01))
    bruise = s.step(s.noise(8, 6, 0.7, 1.0, vector=s.stretch((1, 1, 1), offset=(3, 1, 0))), 0.6, 0.7)
    color = s.mix(s.mul(bruise, 0.5), color, (0.26, 0.12, 0.025))
    line = s.mul(rib, s.step(s.noise(14, 6, 0.7), 0.47, 0.62))
    color = s.mix(s.mul(line, 0.6), color, (0.16, 0.065, 0.015))
    end = s.step(s.add(dark, s.math("MULTIPLY_ADD", s.noise(28, 6, 0.7), 1.0, -0.5)), 0.3, 0.75)
    color = s.mix(end, color, s.mix(fibre, (0.018, 0.011, 0.007), (0.08, 0.045, 0.022)))
    s.set(
        Base_Color=color,
        Roughness=s.add(s.step(broad, 0.3, 0.7, 0.36, 0.5), s.mul(s.add(spots, end), 0.15)),
        Specular_IOR_Level=0.4,
        Normal=s.bump(s.add(s.mul(fibre, 0.5), s.mul(end, s.mul(fibre, 2.0))), 0.14, 0.006),
    )
    s.scatter(0.3, (1.0, 0.7, 0.2), 0.03)
    return s.mat


def build(collection, seed=4):
    root = k.empty(collection, "banana")
    nu, nv = 520, 260
    t = np.linspace(0, 1, nu)
    # Arc in the table plane, tighter near the stem.
    turn = np.radians(-50 + 104 * t + 9 * np.sin(t * math.pi * 1.5))
    step = 1.86 / nu
    cx, cy = np.cumsum(np.cos(turn)) * step, np.cumsum(np.sin(turn)) * step
    radius = k.spline(
        [
            (0, 0.018),
            (0.012, 0.045),
            (0.04, 0.062),
            (0.1, 0.118),
            (0.2, 0.158),
            (0.42, 0.176),
            (0.62, 0.166),
            (0.74, 0.132),
            (0.815, 0.078),
            (0.86, 0.053),
            (0.95, 0.047),
            (0.985, 0.058),
            (0.997, 0.054),
            (1, 0.01),
        ],
        t,
    )
    a = np.linspace(0, k.TAU, nv, endpoint=False)
    T, A = np.meshgrid(t, a, indexing="ij")
    twist = 0.35 + 0.25 * T
    ribs = np.abs(np.cos(2.5 * (A + twist))) ** 7
    flat = np.stack([T * 6, np.cos(A), np.sin(A) + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=3: k.fbm(flat * f, m, seed=seed + o).reshape(T.shape)
    body = np.sin(np.clip((T - 0.03) / 0.8, 0, 1) * math.pi) ** 0.5
    R = radius[:, None] * (1 + 0.085 * ribs * (0.4 + 0.6 * body) - 0.03 + 0.035 * noise(0.6, 0) + 0.012 * noise(2.6, 1))
    nx, ny = -np.sin(turn), np.cos(turn)
    x = cx[:, None] + nx[:, None] * R * np.cos(A)
    y = cy[:, None] + ny[:, None] * R * np.cos(A)
    lift = k.spline([(0, 0.13), (0.15, 0.03), (0.5, 0.0), (0.8, 0.06), (1, 0.17)], t)
    z = R * np.sin(A) * 0.97 + lift[:, None]
    # Its own weight flattens the belly a little.
    low = (z - 0.0).min()
    z = z - low
    z = np.where(z < 0.018, 0.018 * (z / 0.018) ** 2 * 0.5 + 0.004, z) - 0.004
    P = np.stack([x - (x.min() + x.max()) / 2, y - (y.min() + y.max()) / 2, z], -1).reshape(-1, 3)
    dark = np.maximum(k.smoothstep(0.045, 0.0, T), 0.95 * k.smoothstep(0.955, 0.99, T)) + 0.18 * k.smoothstep(
        0.86, 0.95, T
    )
    green = 0.9 * k.smoothstep(0.7, 0.9, T) + 0.55 * k.smoothstep(0.14, 0.02, T)
    k.mesh_object(
        collection,
        "banana.peel",
        P,
        k.grid_faces(nu, nv, close_v=True, flip=True),
        _peel_material(),
        {
            "dark": dark.ravel(),
            "green": green.ravel(),
            "rib": (ribs * body).ravel(),
            "along": (T * 6).ravel(),
            "around": np.abs(np.mod(A / k.TAU * 2, 2) - 1).ravel(),
        },
        parent=root,
    )
    return root
