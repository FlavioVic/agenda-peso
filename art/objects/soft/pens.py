"""Fountain pen, its cap beside it, and a pencil that has been sharpened by hand. Both lie along X, point to -X."""

import math

import numpy as np

from . import _kit as k


def _resin():
    s = k.Shader("pen.resin")
    broad = s.noise(5, 6)
    rub = s.noise(1, 4, 0.6, vector=s.stretch((3, 70, 70)))
    s.set(
        Base_Color=s.mix(broad, (0.004, 0.0045, 0.0055), (0.008, 0.008, 0.0095)),
        Roughness=s.step(s.add(s.mul(broad, 0.6), s.mul(rub, 0.4)), 0.35, 0.65, 0.09, 0.26),
        Coat_Weight=0.4,
        Coat_Roughness=0.05,
        Normal=s.bump(rub, 0.04, 0.001),
    )
    return s.mat


def _brass():
    s = k.Shader("pen.brass")
    film = s.noise(8, 6, 0.6)
    s.set(
        Base_Color=s.mix(film, (0.62, 0.42, 0.18), (0.44, 0.285, 0.12)),
        Metallic=1.0,
        Roughness=s.step(film, 0.3, 0.7, 0.18, 0.36),
    )
    return s.mat


def _turned(collection, name, profile, material, parent, sides=72, dense=8):
    """`profile` is (x, radius) in cm along the body; corners stay crisp because they are repeated."""
    x, r = np.array(profile, float).T * k.CM
    t = np.arange(len(x))
    fine = np.linspace(0, len(x) - 1, (len(x) - 1) * dense + 1)
    path = np.stack([np.interp(fine, t, x), fine * 0, fine * 0], 1)
    path[:, 0] += np.arange(len(fine)) * 1e-7
    v, f = k.tube(path, np.maximum(np.interp(fine, t, r), 1e-4), sides, caps=False)
    ob = k.mesh_object(collection, name, v, f, material, parent=parent)
    m = ob.modifiers.new("edges", "EDGE_SPLIT")
    m.split_angle = math.radians(50)
    return ob


def fountain_pen(collection):
    root = k.empty(collection, "fountain_pen")
    resin, brass = _resin(), _brass()
    body = k.empty(collection, "pen", root)
    body.location = (0, 0, 0.066)
    _turned(
        collection,
        "pen.grip",
        [
            (-5.2, 0.0),
            (-5.2, 0.33),
            (-5.12, 0.41),
            (-4.95, 0.42),
            (-4.6, 0.385),
            (-3.6, 0.43),
            (-3.3, 0.455),
            (-3.3, 0.47),
        ],
        resin,
        body,
    )
    _turned(
        collection,
        "pen.ring",
        [(-3.3, 0.4), (-3.3, 0.49), (-3.27, 0.51), (-3.13, 0.51), (-3.1, 0.49), (-3.1, 0.4)],
        brass,
        body,
    )
    _turned(
        collection,
        "pen.barrel",
        [
            (-3.1, 0.52),
            (-3.05, 0.56),
            (-1.5, 0.61),
            (0.8, 0.625),
            (3.0, 0.6),
            (5.2, 0.53),
            (6.2, 0.44),
            (6.55, 0.36),
            (6.68, 0.24),
            (6.7, 0.0),
        ],
        resin,
        body,
    )
    _turned(
        collection,
        "pen.tail",
        [(6.0, 0.44), (6.0, 0.475), (6.05, 0.48), (6.15, 0.472), (6.18, 0.46), (6.18, 0.43)],
        brass,
        body,
    )

    # Nib: a bent leaf with a slit and a breather hole.
    nu, nv = 150, 91
    u, v = np.linspace(0, 1, nu), np.linspace(-1, 1, nv)
    U, V = np.meshgrid(u, v, indexing="ij")
    half = (
        k.spline([(0, 0.3), (0.2, 0.36), (0.42, 0.355), (0.62, 0.22), (0.85, 0.07), (1, 0.028)], U.ravel()).reshape(
            U.shape
        )
        * k.CM
    )
    arc = 0.4 * k.CM
    ang = V * half / arc
    x = (-5.2 - 2.15 * U) * k.CM
    y = arc * np.sin(ang)
    z = arc * np.cos(ang) - 0.0085 - 0.011 * U**2
    slit = (np.abs(y) < 0.0011) & (U > 0.36)
    hole = np.hypot((U - 0.34) * 0.215, y) < 0.0075
    quads = k.grid_faces(nu, nv)
    quads = quads[~(slit | hole).ravel()[quads].any(1)]
    nib = k.mesh_object(collection, "pen.nib", np.stack([x, y, z], -1).reshape(-1, 3), quads, brass, parent=body)
    m = nib.modifiers.new("thickness", "SOLIDIFY")
    m.thickness, m.offset = 0.0035, -1
    # Closes the slit and the breather hole from below: without it the sun puts a bright dot in the shadow of the nib.
    U, V = np.meshgrid(np.linspace(0.22, 0.97, 60), np.linspace(-1, 1, 9), indexing="ij")
    ang = V * np.where(U < 0.45, 0.012, 0.0045) / arc
    under = arc - 0.0042
    P = np.stack([(-5.2 - 2.15 * U) * k.CM, under * np.sin(ang), arc * np.cos(ang) - 0.0127 - 0.011 * U**2], -1)
    k.mesh_object(collection, "pen.lining", P.reshape(-1, 3), k.grid_faces(60, 9), resin, parent=body)
    _turned(
        collection, "pen.feed", [(-7.0, 0.0), (-6.9, 0.05), (-6.3, 0.16), (-5.2, 0.24)], resin, body
    ).location.z = -0.006
    v0, f = k.cube_sphere(8)
    k.mesh_object(collection, "pen.tip", v0 * 0.0042 + (-0.7355, 0, 0.018), f, brass, parent=body)

    cap = k.empty(collection, "cap", root)
    cap.location, cap.rotation_euler.z = (0.35, 0.36, 0.074), math.radians(-13)
    _turned(
        collection,
        "cap.body",
        [
            (-3.1, 0.5),
            (-3.1, 0.66),
            (-3.04, 0.69),
            (-1.0, 0.7),
            (1.6, 0.68),
            (2.7, 0.62),
            (3.0, 0.54),
            (3.1, 0.4),
            (3.12, 0.0),
        ],
        resin,
        cap,
    )
    _turned(collection, "cap.inside", [(-3.09, 0.5), (-1.5, 0.48), (-1.4, 0.0)], resin, cap)
    for at, wide in ((-2.7, 0.16), (-2.4, 0.05)):
        _turned(
            collection,
            "cap.band",
            [
                (at, 0.6),
                (at, 0.7),
                (at + 0.02, 0.712),
                (at + wide, 0.712),
                (at + wide + 0.02, 0.7),
                (at + wide + 0.02, 0.6),
            ],
            brass,
            cap,
        )
    t = np.linspace(0, 1, 60)
    cx = (2.75 - 4.0 * t) * k.CM
    cz = (
        0.62
        + 0.24 * np.exp(-(((t - 0.12) / 0.13) ** 2))
        + 0.12 * t
        + 0.02
        - 0.045 * np.exp(-(((t - 0.93) / 0.05) ** 2))
    ) * k.CM
    w = (0.13 - 0.045 * t + 0.05 * np.exp(-(((t - 0.94) / 0.05) ** 2))) * k.CM
    section = np.array([(-1, -0.4), (-0.8, 0.5), (0, 0.8), (0.8, 0.5), (1, -0.4)])
    P = np.stack([np.repeat(cx[:, None], 5, 1), np.outer(w, section[:, 0]), cz[:, None] + 0.006 * section[:, 1]], -1)
    k.mesh_object(collection, "cap.clip", P.reshape(-1, 3), k.grid_faces(60, 5, close_v=True), brass, parent=cap)
    return root


def _pencil_material():
    s = k.Shader("pencil")
    part, end = s.attr("part"), s.attr("end")
    fibre = s.noise(1, 7, 0.7, 0.8, vector=s.stretch((4, 60, 60)))
    paint = s.mix(s.noise(7, 5), (0.018, 0.03, 0.024), (0.03, 0.045, 0.036))
    # Chewed and dropped: the paint is gone in small chips along the edges.
    chip = s.mul(s.step(s.noise(17, 6, 0.7), 0.6, 0.64), s.step(s.attr("ridge"), 0.55, 0.95))
    wood = s.ramp(fibre, [(0.3, (0.36, 0.2, 0.09)), (0.65, (0.56, 0.36, 0.185))])
    lead = s.mix(fibre, (0.011, 0.011, 0.0115), (0.022, 0.022, 0.0225))
    color = s.mix(chip, paint, wood)
    color = s.mix(s.step(part, 0.45, 0.55), color, wood)
    is_lead = s.step(part, 1.45, 1.55)
    color = s.mix(is_lead, color, lead)
    color = s.mix(end, color, s.mix(s.step(end, 1.4, 1.6), wood, lead))
    rough = s.mix(
        s.step(part, 0.45, 0.55), s.step(s.noise(9, 5), 0.3, 0.7, 0.26, 0.46), s.mix(is_lead, (0.75,) * 3, (0.58,) * 3)
    )
    s.set(
        Base_Color=color,
        Roughness=rough,
        Normal=s.bump(s.add(s.mul(fibre, s.step(part, 0.4, 0.6)), s.mul(chip, -0.6)), 0.3, 0.004),
        Specular_IOR_Level=s.step(part, 1.45, 1.55, 0.45, 0.25),
    )
    return s.mat


def pencil(collection, length=1.42, seed=4):
    root = k.empty(collection, "pencil")
    nu, nv = 640, 180
    x = np.concatenate([np.linspace(0, 0.3, 330), np.linspace(0.3, length, nu - 330 + 1)[1:]])
    a = np.linspace(0, k.TAU, nv, endpoint=False)
    X, A = np.meshgrid(x, a, indexing="ij")
    side = math.pi / 3
    across = np.mod(A, side) - side / 2
    ridge = np.abs(across) / (side / 2)
    hexa = 0.0345 / np.cos(across)
    hexa = np.minimum(hexa, 0.0382)
    flat = np.stack([X * 8, np.cos(A) * 1.2, np.sin(A) * 1.2 + seed], -1).reshape(-1, 3)
    n = k.fbm(flat, 4, seed=seed).reshape(X.shape)
    cone = 0.0045 + X * 0.158 + 0.0009 * np.cos(A * 9 + n * 5) * k.smoothstep(0.03, 0.08, X)
    R = np.minimum(cone, hexa)
    cut = cone < hexa
    part = np.where(cut, 1.0, 0.0) + np.where(cut & (R < 0.0125 + 0.0012 * n), 1.0, 0.0)
    P = np.stack([X - length / 2, R * np.cos(A), R * np.sin(A) + 0.0345], -1)
    faces = k.grid_faces(nu, nv, close_v=True)
    ring = P[-1]
    disc = np.stack([ring[None] * q + ring.mean(0)[None, None] * (1 - q) for q in (1.0, 0.97, 0.34, 0.33, 0.001)])[:, 0]
    verts = np.concatenate([P.reshape(-1, 3), disc.reshape(-1, 3)])
    extra = k.grid_faces(5, nv, close_v=True) + nu * nv
    ends = np.concatenate([np.zeros(nu * nv), np.repeat([1.0, 1.0, 1.0, 2.0, 2.0], nv)])
    k.mesh_object(
        collection,
        "pencil.body",
        verts,
        np.concatenate([faces, extra]),
        _pencil_material(),
        {
            "part": np.concatenate([part.ravel(), np.zeros(5 * nv)]),
            "ridge": np.concatenate([ridge.ravel(), np.zeros(5 * nv)]),
            "end": ends,
        },
        parent=root,
    )
    return root


def build(collection, kind="fountain_pen"):
    return {"fountain_pen": fountain_pen, "pencil": pencil}[kind](collection)
