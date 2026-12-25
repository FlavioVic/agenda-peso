"""French roll along X, one lengthwise slash. Origin where it touches the table."""

import math

import numpy as np

from . import _baked as baked
from . import _kit as k

CRUST_CRUMBS = ((0.30, 0.12, 0.028), (0.62, 0.38, 0.15))


def _crust_material():
    s = k.Shader("crust")
    bake, torn = s.attr("bake"), s.attr("torn")
    broad = s.noise(6, 7, 0.68)
    fine = s.noise(60, 6, 0.7)
    t = s.add(bake, s.math("MULTIPLY_ADD", broad, 1.5, -0.75))
    t = s.add(t, s.math("MULTIPLY_ADD", fine, 0.5, -0.25))
    crust = s.ramp(
        t,
        [
            (0.0, (0.64, 0.40, 0.155)),
            (0.32, (0.54, 0.265, 0.068)),
            (0.6, (0.38, 0.145, 0.029)),
            (0.85, (0.185, 0.058, 0.013)),
            (1.0, (0.06, 0.02, 0.008)),
        ],
    )
    # The crust crackles as it cools: a wide net of cracks, a finer one inside it, broken up by patches.
    where = s.warp(0.030, 14)
    wide = s.step(s.voronoi(17, where, feature="DISTANCE_TO_EDGE"), 0.045, 0.012)
    thin = s.mul(s.step(s.voronoi(44, where, feature="DISTANCE_TO_EDGE"), 0.075, 0.015), 0.55)
    crack = s.mul(s.math("MAXIMUM", wide, thin), s.step(s.noise(6, 4, 0.6), 0.42, 0.60))
    crust = s.mix(s.mul(crack, 0.09), crust, (0.66, 0.41, 0.165))
    fibre = s.noise(20, 7, 0.7, 0.7, vector=s.stretch((1.6, 0.55, 1)))
    crumb = s.ramp(
        s.add(s.mul(fibre, 0.9), s.math("MULTIPLY_ADD", bake, 0.5, -0.12)),
        [
            (0.25, (0.76, 0.58, 0.33)),
            (0.5, (0.68, 0.44, 0.185)),
            (0.75, (0.45, 0.205, 0.052)),
            (1.0, (0.18, 0.058, 0.014)),
        ],
    )
    color = s.mix(torn, crust, crumb)
    rough = s.mix(torn, s.step(s.noise(11, 6, 0.6), 0.35, 0.65, 0.34, 0.54), (0.78,) * 3)
    rough = s.mix(s.step(bake, 0.6, 0.95), rough, (0.66,) * 3)
    pits = s.step(s.noise(34, 3, 0.5), 0.3, 0.42)
    height = s.add(
        s.add(s.mul(fine, 0.3), s.mul(pits, 0.5)), s.add(s.mul(torn, s.mul(fibre, 1.6)), s.mul(crack, -0.35))
    )
    s.set(
        Base_Color=color,
        Roughness=rough,
        Normal=s.bump(height, 0.35, 0.008),
        Specular_IOR_Level=s.step(bake, 0.45, 0.8, 0.45, 0.2),
        Coat_Weight=s.mul(s.math("SUBTRACT", 1.0, torn), 0.10),
        Coat_Roughness=0.24,
    )
    s.scatter(s.mul(torn, 0.3), (1.0, 0.7, 0.42), 0.006)
    return s.mat


def build(collection, length=1.36, seed=8, crumbs=210, cut=0.0, parent=None):
    """French roll along X with one lengthwise slash whose lip ("pestana") lifts and browns.

    `cut` leaves only what is above that height, as the top half of a roll cut open.
    """
    rng = np.random.default_rng(seed)
    root = parent or k.empty(collection, "french_roll")
    nu, nv = 520, 560
    u = np.sin(np.linspace(-math.pi / 2, math.pi / 2, nu) * 0.999)
    v = np.linspace(-math.radians(42), math.pi + math.radians(42), nv)
    U, V = np.meshgrid(u, v, indexing="ij")
    flat = np.stack([U * 0.7, np.cos(V) * 0.35, np.sin(V) * 0.35 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(U.shape)
    girth = np.maximum(1 - np.abs(U) ** 2.35, 0) ** 0.66 * (1 + 0.05 * U)
    R = 0.345 * girth * (1 + 0.06 * noise(1.8, 0) + 0.018 * noise(6, 1))

    # Signed distance across the slash, 0 at the lip, positive over the torn crumb.
    path = math.pi / 2 - 0.32 - 0.16 * U + 0.05 * np.sin(U * 5) + 0.11 * noise(3.4, 2) + 0.05 * noise(14, 3)
    across = (V - path) * 0.36
    span = np.clip(1 - (np.abs(U + 0.03) / 0.8) ** 2.4, 0, 1)
    width = 0.31 * span**0.75 * (1 + 0.25 * noise(3, 4)) + 1e-4
    q = across / width
    open_ = k.smoothstep(0.0, 0.012, across) * k.smoothstep(1.05, 0.88, q + 0.12 * noise(12, 5)) * (span > 0)
    hollow = (
        -0.05 * span * np.exp(-np.maximum(q, 0) * 3.2) * open_
        + 0.02 * span * np.sin(np.clip(q, 0, 1) * math.pi) * open_
    )
    lip = (
        0.05
        * span**0.7
        * np.exp(-((np.maximum(-across, 0) / 0.055) ** 1.3))
        * (across <= 0.004)
        * (1 + 0.7 * noise(7, 6))
    )
    tear = open_ * ((0.013 * noise(17, 7, 5) + 0.009 * np.abs(noise(9, 8))) * k.smoothstep(1.1, 0.75, q))
    blister = 0.006 * np.maximum(noise(24, 9) - 0.25, 0) * 3 * (1 - open_)
    D = R + (hollow + lip + tear + blister) * np.minimum(girth * 2, 1)
    # Over-roll the lip so that its edge casts a shadow on the crumb.
    Vr = V + 0.1 * (lip / 0.05) * (across <= 0.004) * np.exp(-(np.maximum(-across, 0) / 0.02))
    x = U * length / 2 * (1 + 0.012 * noise(3, 10))
    yy = D * np.cos(Vr) * 1.02 + 0.03 * np.sin(U * 2.2)
    zz = D * np.sin(Vr) * 0.8
    foot = -0.235 * 0.8
    zz = np.maximum(zz, foot + 0.0) - foot
    bake = (
        0.3
        + 0.32 * k.smoothstep(0.0, 0.5, zz)
        + 0.3 * k.smoothstep(0.72, 1.0, np.abs(U))
        + 0.3 * np.clip(lip / 0.05, 0, 1.2) ** 1.8 * (1 + 0.8 * noise(6, 13))
        + 0.25 * noise(2.4, 11)
    )
    bake = np.where(open_ > 0.5, 0.12 + 0.55 * k.smoothstep(0.4, 1.0, q) + 14 * np.maximum(tear, 0), bake)
    zz = np.maximum(zz - cut, 0)
    k.mesh_object(
        collection,
        "roll.crust",
        np.stack([x, yy, zz], -1).reshape(-1, 3),
        k.grid_faces(nu, nv),
        _crust_material(),
        {"bake": np.clip(bake, 0, 1).ravel(), "torn": np.clip(open_, 0, 1).ravel()},
        parent=root,
    )

    g = rng.uniform(0, k.TAU, crumbs)
    d = np.minimum(np.abs(rng.normal(0, 1, crumbs)), 2) * 0.12
    around = np.stack(
        [np.cos(g) * (0.50 + d * 1.6) + np.clip(rng.normal(0, 0.08, crumbs), -0.15, 0.15), np.sin(g) * (0.31 + d)], 1
    )
    if crumbs:
        baked.crumbs(collection, "roll.crumbs", around, CRUST_CRUMBS, 0.050, seed, flake=0.7, parent=root)
    return root
