"""Three green olives for a saucer: two whole, one cut down to the stone. Origin at the saucer well."""

import numpy as np

from . import _kit as k


def _skin():
    s = k.Shader("olive")
    broad, fine = s.noise(7, 5, 0.6), s.noise(48, 5, 0.65)
    t = s.add(s.mul(s.random(), 0.4), s.math("MULTIPLY_ADD", broad, 0.9, -0.15))
    color = s.ramp(
        t,
        [
            (0.1, (0.085, 0.085, 0.014)),
            (0.45, (0.16, 0.15, 0.024)),
            (0.8, (0.25, 0.21, 0.045)),
            (1.0, (0.24, 0.15, 0.045)),
        ],
    )
    dots = s.mul(s.step(s.voronoi(58, s.warp(0.006, 60)), 0.24, 0.12), 0.35)
    color = s.mix(dots, color, (0.36, 0.33, 0.12))
    bruise = s.step(s.noise(11, 6, 0.65, 0.8), 0.6, 0.7)
    color = s.mix(s.mul(bruise, 0.55), color, (0.11, 0.062, 0.016))
    color = s.mix(s.attr("navel"), color, (0.13, 0.075, 0.028))
    s.set(
        Base_Color=color,
        Roughness=s.step(s.noise(14, 4), 0.35, 0.65, 0.2, 0.4),
        Coat_Weight=0.5,
        Coat_Roughness=0.06,
        Normal=s.bump(s.add(fine, s.mul(broad, 1.5)), 0.14, 0.006),
    )
    s.scatter(0.5, (1.0, 0.9, 0.3), 0.025)
    return s.mat


def _flesh():
    s = k.Shader("olive.flesh")
    fine = s.noise(60, 5, 0.65)
    color = s.mix(s.step(s.noise(9, 4), 0.3, 0.7), (0.52, 0.50, 0.19), (0.62, 0.58, 0.27))
    color = s.mix(s.attr("rim"), color, (0.30, 0.32, 0.075))
    color = s.mix(s.mul(s.attr("near"), 0.6), color, (0.40, 0.29, 0.10))
    s.set(
        Base_Color=color,
        Roughness=s.step(fine, 0.3, 0.7, 0.24, 0.42),
        Coat_Weight=0.35,
        Coat_Roughness=0.10,
        Normal=s.bump(fine, 0.25, 0.004),
    )
    s.scatter(0.6, (1.0, 0.9, 0.35), 0.03)
    return s.mat


def _stone():
    s = k.Shader("olive.stone")
    groove = s.noise(20, 6, 0.65, 0.5, vector=s.stretch((0.35, 1.5, 1.5)))
    color = s.ramp(groove, [(0.3, (0.075, 0.032, 0.012)), (0.55, (0.175, 0.085, 0.033)), (0.8, (0.28, 0.155, 0.066))])
    s.set(Base_Color=color, Roughness=0.42, Coat_Weight=0.25, Coat_Roughness=0.15, Normal=s.bump(groove, 0.7, 0.008))
    return s.mat


def _whole(v, long, wide, seed):
    x = v[:, 0]
    P = np.stack([x * long / 2, v[:, 1] * wide / 2 * (1 - 0.05 * x), v[:, 2] * wide / 2 * (1 - 0.05 * x)], 1)
    P *= 1 + 0.035 * k.fbm(v * 1.3 + 4 * seed, 3, seed=seed)[:, None]
    navel = np.exp(-(((1 - x) / 0.035) ** 2))
    P[:, 0] -= 0.02 * navel
    return P, np.clip(navel * 1.3, 0, 1)


def _cut(collection, skin, root, at, turn, seed, long=0.235, wide=0.182, level=0.022):
    """One side sliced off lengthwise by a small knife: pale flesh around the stone."""
    v, f = k.cube_sphere(64)
    P, navel = _whole(v, long, wide, seed)
    P[:, 2] = np.minimum(P[:, 2], level)
    piece = k.empty(collection, "olive.open", root)
    piece.location, piece.rotation_euler = (*at, 0.087), (0.10, -0.06, turn)
    k.mesh_object(collection, "olive.peel", P, f, skin, {"navel": navel}, parent=piece)
    a = np.linspace(0, k.TAU, 160, endpoint=False)
    q = np.linspace(0, 1, 40)
    # A hair inside the outline: what is left is the thickness of the peel.
    size = 0.985 * np.sqrt(1 - (level / (wide / 2)) ** 2)
    x, y = np.outer(q, np.cos(a)) * long / 2 * size, np.outer(q, np.sin(a)) * wide / 2 * size
    away = np.hypot(x / (0.080 * 0.92), y / (0.039 * 0.92))
    flat = np.stack([x.ravel(), y.ravel(), x.ravel() * 0 + seed], 1)
    z = (
        level
        + 0.004
        + 0.002 * k.fbm(flat * 14, 3, seed=seed).reshape(x.shape)
        + 0.004 * np.exp(-(((away - 1.12) / 0.16) ** 2))
        - 0.005 * q[:, None] ** 12
    )
    attrs = {"rim": np.repeat(k.smoothstep(0.90, 1.0, q), 160), "near": np.exp(-(((away - 1) / 0.25) ** 2)).ravel()}
    k.mesh_object(
        collection,
        "olive.flesh",
        np.stack([x, y, z], -1).reshape(-1, 3),
        k.grid_faces(40, 160, close_v=True, flip=True),
        _flesh(),
        attrs,
        parent=piece,
    )
    v, f = k.cube_sphere(30)
    # Pointed at both ends, ridged lengthwise.
    girth = np.maximum(1 - np.abs(v[:, 0]) ** 2.2, 0) ** 0.5 / np.sqrt(np.maximum(1 - v[:, 0] ** 2, 1e-6))
    girth = np.where(np.abs(v[:, 0]) > 0.999, 0, girth)
    P = np.stack([v[:, 0] * 0.080, v[:, 1] * girth * 0.039, v[:, 2] * girth * 0.039 + level - 0.006], 1)
    P[:, 1:] *= 1 + 0.05 * k.fbm(v * (1, 4, 4), 3, seed=seed)[:, None]
    k.mesh_object(collection, "olive.stone", P, f, _stone(), parent=piece)


def build(collection, seed=3):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "olives")
    skin = _skin()
    v, f = k.cube_sphere(40)
    protos = []
    for i in range(2):
        P, navel = _whole(v, rng.uniform(0.215, 0.245), rng.uniform(0.17, 0.185), seed + i)
        protos.append(k.mesh_object(collection, "olive", P, f, skin, {"navel": navel}))
    # In a loose row: two side by side with a third below would look like a face.
    at = np.array([[-0.21, 0.13, 0.087], [0.015, 0.045, 0.087]])
    turns = np.array([[0.4, 0.1, 1.1], [1.9, -0.62, 2.2]])
    k.instance(collection, "olives.whole", protos, at, turns, picks=np.arange(2), parent=root, seed=seed)
    _cut(collection, skin, root, (0.29, -0.16), 0.55, seed)
    return root
