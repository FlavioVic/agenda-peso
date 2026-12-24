"""A pear lying on its side, stem towards +X. Origin at the contact with the table."""

import math

import numpy as np
from scipy.interpolate import CubicSpline

from . import _kit as k

# (height, radius) in cm, from the bottom of the calyx cavity to the bottom of the stem cavity.
PROFILE = [
    (0.75, 0.0),
    (0.62, 0.3),
    (0.2, 0.75),
    (0.0, 1.35),
    (0.35, 2.35),
    (1.35, 3.2),
    (2.6, 3.52),
    (3.9, 3.3),
    (5.2, 2.62),
    (6.5, 1.92),
    (7.7, 1.5),
    (8.7, 1.2),
    (9.35, 0.82),
    (9.55, 0.45),
    (9.45, 0.22),
    (9.3, 0.0),
]


def _skin(seed):
    s = k.Shader("pear.skin")
    off = s.stretch((1, 1, 1), offset=(seed * 3.1, seed * 1.7, 0))
    mottle = s.noise(9, 5, 0.6, vector=off)
    grain = s.noise(85, 4, 0.6, vector=off)
    ripe = s.add(s.attr("ripe"), s.math("MULTIPLY_ADD", mottle, 0.7, -0.35))
    color = s.ramp(ripe, [(0.0, (0.13, 0.165, 0.032)), (0.45, (0.27, 0.245, 0.05)), (1.0, (0.44, 0.3, 0.07))])
    blush = s.math("MULTIPLY_ADD", s.noise(16, 6, 0.65, vector=off), 0.55, -0.28)
    blush = s.step(s.add(s.attr("blush"), blush), 0.35, 1.0, 0, 0.82)
    color = s.mix(blush, color, s.mix(mottle, (0.3, 0.06, 0.028), (0.4, 0.13, 0.04)))
    color = s.hsv(color, v=s.step(grain, 0.25, 0.75, 0.86, 1.1))

    # Lenticels: uneven dots, each with its own size; some are missing.
    warped = s.warp(0.006, 60)
    dist = s.voronoi(66, warped)
    cell = s.node("SeparateColor", {0: s.voronoi(66, warped, out="Color")})
    size = s.step(cell.outputs[0], 0.0, 1.0, 0.06, 0.33)
    dot = s.math("SUBTRACT", 1.0, s.step(s.math("DIVIDE", dist, s.add(size, 0.001)), 0.45, 1.0))
    halo = s.math("SUBTRACT", 1.0, s.step(dist, 0.05, 0.4))
    color = s.mix(s.mul(halo, 0.16), color, (0.5, 0.45, 0.1))
    color = s.mix(s.mul(dot, s.step(cell.outputs[1], 0, 1, 0.3, 0.8)), color, (0.12, 0.062, 0.018))

    net = s.noise(48, 8, 0.72, 0.6, vector=off)
    russet = s.step(s.add(s.attr("russet"), s.math("MULTIPLY_ADD", net, 3.4, -1.9)), 0.35, 0.9)
    color = s.mix(s.mul(russet, 0.85), color, s.ramp(net, [(0.3, (0.12, 0.06, 0.02)), (0.7, (0.28, 0.16, 0.055))]))

    # Handling marks: thin scratches and one dull bruise.
    scratch = s.noise(5, 2, 0.4, 0.3, vector=s.stretch((1, 9, 9), rotation=(0.3, 0.5, 0.2)))
    scratch = s.math("SUBTRACT", 1.0, s.step(s.math("ABSOLUTE", s.math("SUBTRACT", scratch, 0.5)), 0.0, 0.006))
    scratch = s.mul(scratch, s.step(s.noise(4, 2, vector=off), 0.55, 0.65))
    color = s.mix(s.mul(scratch, 0.5), color, (0.14, 0.075, 0.02))
    color = s.mix(s.mul(s.attr("bruise"), 0.55), color, (0.2, 0.1, 0.025))

    rough = s.add(s.step(mottle, 0.3, 0.7, 0.4, 0.55), s.math("ADD", s.mul(russet, 0.3), s.mul(dot, 0.2)))
    height = s.add(s.math("MULTIPLY_ADD", grain, 0.35, 0.0), s.add(s.mul(dot, 0.5), s.mul(russet, s.mul(net, 0.8))))
    s.set(
        Base_Color=color,
        Roughness=rough,
        Normal=s.bump(height, 0.3, 0.006),
        Specular_IOR_Level=0.42,
        Coat_Weight=0.12,
        Coat_Roughness=0.3,
    )
    s.scatter(0.55, (1.0, 0.72, 0.22), 0.055)
    return s.mat


def _bark():
    s = k.Shader("pear.stem")
    lines = s.noise(14, 6, 0.65, vector=s.stretch((1.2, 12, 12)))
    s.set(
        Base_Color=s.ramp(
            lines, [(0.3, (0.035, 0.018, 0.008)), (0.55, (0.12, 0.062, 0.024)), (0.8, (0.26, 0.17, 0.07))]
        ),
        Roughness=0.72,
        Normal=s.bump(lines, 0.6, 0.012),
    )
    return s.mat


def build(collection, seed=3, bend=0.55, ripe=0.45):
    rng = np.random.default_rng(seed)
    pts = np.array(PROFILE) * k.CM
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    nv, nu = 260, 300
    t = np.linspace(0, s[-1], nv)
    curve = CubicSpline(s, pts)(t)
    z, r = curve[:, 0], np.maximum(curve[:, 1], 1e-5)
    a = np.linspace(0, k.TAU, nu, endpoint=False)
    A, Z = np.meshgrid(a, z, indexing="ij")
    R = np.broadcast_to(r, A.shape)
    ca, sa = np.cos(A), np.sin(A)
    up = Z / 0.955
    unit = np.stack([ca * R, sa * R, Z], -1).reshape(-1, 3)
    # Fruit is never a solid of revolution: three soft lobes, one fuller shoulder, dents.
    lobes = 0.028 * np.cos(3 * A + 1.1 + up * 1.4) * k.smoothstep(0.0, 0.3, up) + 0.035 * np.cos(A - 0.6) * np.sin(
        np.clip(up, 0, 1) * math.pi
    )
    lumps = k.fbm(unit * 2.1 + seed, 3, seed=seed).reshape(A.shape) * 0.06
    dents = k.fbm(unit * 7.5 + seed, 3, seed=seed + 5).reshape(A.shape) * 0.012
    R = R * (1 + lobes + lumps + dents)
    # The rim around the calyx puckers.
    R = R * (1 + 0.05 * np.cos(5 * A + 0.4) * np.exp(-(((up - 0.01) / 0.08) ** 2)))
    x = R * ca + bend * k.CM * np.sin(up * 2.6 - 0.5) * k.smoothstep(0.2, 1, up) * 1.6
    y = R * sa + 0.18 * k.CM * np.sin(up * 4)
    P = np.stack([x, y, Z], -1)

    facing = np.cos(A - 2.0)
    n1 = k.fbm(unit * 3 + 9, 3, seed=seed).reshape(A.shape)
    blush = np.clip(0.42 + 0.62 * facing + 0.35 * n1, 0, 1) * k.smoothstep(0.0, 0.25, up) * k.smoothstep(1.05, 0.6, up)
    russet = 1.05 * np.exp(-(((1 - up) / 0.11) ** 2)) + 0.9 * np.exp(-(((up + 0.03) / 0.06) ** 2))
    tone = np.clip(ripe + 0.22 * (0.5 - up) + 0.25 * facing + 0.2 * n1, 0, 1)
    spot = P - np.array([0.22, 0.2, 0.3])
    bruise = np.exp(-((np.linalg.norm(spot, axis=-1) / 0.05) ** 2)) * (0.7 + 0.6 * n1)
    attrs = {
        "blush": blush.ravel(),
        "russet": russet.ravel(),
        "ripe": tone.ravel(),
        "bruise": np.clip(bruise, 0, 1).ravel(),
    }

    # Lay it down: the axis becomes +X, the neck drops until belly and neck both touch.
    P = P.reshape(-1, 3)
    pitch = math.radians(9)
    lay = lambda q: np.stack(
        [
            q[:, 2] * math.cos(pitch) + q[:, 0] * math.sin(pitch),
            q[:, 1],
            -q[:, 2] * math.sin(pitch) + q[:, 0] * math.cos(pitch),
        ],
        1,
    )
    body = lay(P)
    shift = np.array([-(body[:, 0].min() + body[:, 0].max()) / 2, 0, -body[:, 2].min() - 0.004])
    root = k.empty(collection, "pear")
    k.mesh_object(
        collection, "pear.body", body + shift, k.grid_faces(nu, nv, close_u=True), _skin(seed), attrs, parent=root
    )

    top = np.array([bend * k.CM * math.sin(2.1) * 1.6, 0.18 * k.CM * math.sin(4), 0.0])
    u = np.linspace(0, 1, 40)
    stem = np.stack(
        [top[0] + 0.03 * u + 0.13 * u**2, top[1] + 0.05 * np.sin(u * 2.2), 0.915 + 0.27 * u - 0.05 * u**3], 1
    )
    thick = (
        0.0155
        + 0.014 * np.exp(-(((1 - u) / 0.12) ** 2))
        + 0.016 * np.exp(-((u / 0.2) ** 2))
        + 0.0012 * rng.normal(size=40)
    )
    v, f = k.tube(stem, thick, 20)
    v += 0.0016 * k.fbm(v * 60, 3, seed=2)[:, None] * rng.normal(size=(1, 3))
    k.mesh_object(collection, "pear.stem", lay(v) + shift, f, _bark(), parent=root)

    sepals = []
    for i in range(5):
        g = k.TAU * i / 5 + rng.normal(0, 0.15)
        w = np.linspace(0, 1, 9)
        line = np.stack(
            [(0.012 + 0.05 * w) * math.cos(g), (0.012 + 0.05 * w) * math.sin(g), 0.06 - 0.055 * w + 0.03 * w**2], 1
        )
        sepals.append(k.tube(line, 0.009 * (1 - w**2) + 0.001, 6))
    v, f = k.join(sepals)
    k.mesh_object(collection, "pear.calyx", lay(v) + shift, f, _bark(), parent=root)
    return root
