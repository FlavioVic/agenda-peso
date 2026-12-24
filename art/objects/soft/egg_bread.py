"""French roll cut open: the toasted half carries a fried egg, the other shows its crust.

Origin at the centre, on the well of the small plate.
"""

import math

import numpy as np
from scipy.ndimage import distance_transform_edt

from . import _baked as baked
from . import _egg
from . import _food as food
from . import _kit as k
from .french_roll import CRUST_CRUMBS
from .french_roll import build as roll

LENGTH, WIDTH, TALL = 1.24, 0.62, 0.24


def _toast_material():
    s = k.Shader("toast")
    crust, seared, pore = s.attr("crust"), s.attr("seared"), s.attr("pore")
    fine, broad = s.noise(65, 7, 0.7), s.noise(6, 6, 0.65)
    crumb = s.hsv(s.mix(broad, (0.66, 0.5, 0.27), (0.74, 0.6, 0.37)), v=s.step(fine, 0.28, 0.72, 0.84, 1.06))
    crumb = s.mix(s.mul(pore, 0.55), crumb, (0.5, 0.31, 0.12))
    # The griddle only touches what stands out, and butter darkens it in patches.
    heat = s.add(seared, s.add(s.math("MULTIPLY_ADD", broad, 1.7, -0.85), s.math("MULTIPLY_ADD", fine, 0.5, -0.25)))
    crumb = s.mix(s.step(heat, 0.2, 0.75, 0, 0.85), crumb, (0.44, 0.2, 0.05))
    crumb = s.mix(s.step(heat, 0.75, 1.25, 0, 0.8), crumb, (0.18, 0.06, 0.014))
    shell = s.ramp(
        s.add(s.mul(broad, 0.8), s.mul(fine, 0.25)),
        [(0.3, (0.5, 0.27, 0.085)), (0.55, (0.36, 0.155, 0.038)), (0.8, (0.18, 0.06, 0.015))],
    )
    color = s.mix(crust, crumb, shell)
    butter = s.mul(s.step(s.noise(8, 5, 0.6), 0.5, 0.66), s.math("SUBTRACT", 1.0, crust))
    s.set(
        Base_Color=color,
        Roughness=s.mix(s.math("MAXIMUM", s.mul(crust, 0.8), butter), (0.88,) * 3, (0.42,) * 3),
        Specular_IOR_Level=0.4,
        Normal=s.bump(s.add(fine, s.mul(broad, 0.3)), 0.45, 0.007),
    )
    s.scatter(0.5, (1.0, 0.82, 0.55), 0.013)
    return s.mat


def _half(collection, material, name, seed, parent):
    """One half, cut face up. Returns its outline and the height of the face."""
    rng = np.random.default_rng(seed)
    n = 760
    a = np.linspace(0, k.TAU, n, endpoint=False)
    around = np.stack([np.cos(a), np.sin(a), a * 0 + seed], 1)
    p = 2.6
    edge = (np.abs(np.cos(a) / (LENGTH / 2)) ** p + np.abs(np.sin(a) / (WIDTH / 2)) ** p) ** (-1 / p)
    edge = edge * (1 + 0.05 * k.fbm(around * 1.2, 3, seed=seed) + 0.012 * k.fbm(around * 7, 3, seed=seed + 1))
    q = np.concatenate([np.linspace(0, 0.94, 230) ** 0.75, np.linspace(0.956, 1.0, 26)])
    Q = np.broadcast_to(q, (n, len(q)))
    x, y = np.cos(a)[:, None] * edge[:, None] * Q, np.sin(a)[:, None] * edge[:, None] * Q
    flat = np.stack([x, y, x * 0], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f + seed, m, seed=seed + o).reshape(x.shape)
    sizes = ((0.12, 0.42, 0.45), (0.055, 0.7, 0.5), (0.024, 0.8, 0.6), (0.012, 0.55, 0.6))
    pore = baked.air_pockets(flat, (-LENGTH / 2, -WIDTH / 2), (LENGTH / 2, WIDTH / 2), sizes, rng, seed, 1.0).reshape(
        x.shape
    )
    rim = k.smoothstep(0.965, 0.985, Q + 0.022 * noise(5, 2) + 0.01 * noise(22, 8))
    pore = pore * (1 - k.smoothstep(0.9, 0.96, Q))
    face = 0.024 * noise(2.4, 3) + (0.012 * noise(9, 4) + 0.010 * noise(40, 5, 5)) * (1 - rim) - 0.014 * pore
    z = (
        TALL
        + face
        - 0.018 * k.smoothstep(0.6, 0.93, Q) * (1 - rim)
        + 0.004 * rim
        - 0.03 * k.smoothstep(0.985, 1.0, Q) ** 2
    )
    seared = np.clip(0.42 + 14 * face - 0.5 * pore + 0.25 * k.smoothstep(0.55, 0.95, Q), 0, 1.2)
    b = np.linspace(0, 1, 60)[1:]
    hx = (1 + 0.012 * np.sin(np.minimum(b * 2.2, 1) * math.pi)) * np.sqrt(np.maximum(1 - b**3.2, 0)) + 1e-4
    hull = np.stack(
        [np.cos(a)[:, None] * edge[:, None] * hx, np.sin(a)[:, None] * edge[:, None] * hx, z[:, -1:] * (1 - b)], -1
    )
    P = np.concatenate([np.stack([x, y, z], -1), hull], 1)
    pad = lambda A, v: np.concatenate([A, np.full((n, len(b)), float(v))], 1).ravel()
    ob = k.mesh_object(
        collection,
        name,
        P.reshape(-1, 3),
        k.grid_faces(n, P.shape[1], close_u=True),
        material,
        {"crust": pad(rim, 1), "seared": pad(seared, 0), "pore": pad(np.clip(pore, 0, 1), 0)},
        parent=parent,
    )
    return ob, (a, edge)


def build(collection, seed=5):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "egg_bread")
    material = _toast_material()
    low, outline = _half(collection, material, "egg_bread.bottom", seed, root)
    at, turn = np.array([0.03, -0.3]), 0.1
    low.location, low.rotation_euler.z = (*at, 0.012), turn
    # Crust up: two cut faces side by side look like crackers, the slash says French roll.
    top = roll(collection, length=1.2, seed=11, crumbs=0, cut=0.2)
    top.parent = root
    top.location, top.rotation_euler = (-0.06, 0.37, 0.02), (math.radians(5), 0, math.radians(-7))

    # The egg covers the crust and droops a little past it.
    pile = k.Pile(tuple(at), 0.8, 0.0065, lambda x, y: x * 0)
    angle = np.mod(outline[0] + turn, k.TAU)
    order = np.argsort(angle)
    share = food.inside_share(pile, at, (angle[order], outline[1][order]))
    past = distance_transform_edt(share > 1) * pile.cell
    pile.h = TALL + 0.026 + 0.008 * np.maximum(1 - share, 0) - np.minimum(0.4 * past + 14 * past**2, TALL - 0.02)
    _egg.fried_egg(
        collection,
        pile,
        (at[0] - 0.03, at[1] + 0.01),
        0.36,
        seed=seed + 7,
        yolk=0.185,
        offset=(0.045, 0.0),
        parent=root,
    )

    n = 34
    g, r = rng.uniform(0, k.TAU, n), 0.33 * rng.random(n) ** 0.5
    px, py = at[0] + r * np.cos(g), at[1] + r * np.sin(g)
    ground = np.stack([px, py, _top(root, px, py)], 1)
    baked.crumbs(
        collection,
        "egg_bread.pepper",
        ground,
        ((0.012, 0.009, 0.007), (0.07, 0.045, 0.028)),
        0.015,
        seed,
        flake=0.2,
        parent=root,
    )
    n = 150
    g, r = rng.uniform(0, k.TAU, n), np.minimum(rng.normal(0.58, 0.05, n), 0.63)
    spots = np.stack([np.cos(g) * r, np.sin(g) * r], 1)
    baked.crumbs(collection, "egg_bread.crumbs", spots, CRUST_CRUMBS, 0.042, seed, flake=0.6, parent=root)
    return root


def _top(root, x, y):
    """Highest egg surface under each point."""
    from scipy.spatial import cKDTree

    points = []
    for ob in root.children:
        if ob.name.startswith("egg."):
            co = np.empty(len(ob.data.vertices) * 3, np.float32)
            ob.data.vertices.foreach_get("co", co)
            points.append(co.reshape(-1, 3))
    points = np.concatenate(points)
    _, near = cKDTree(points[:, :2]).query(np.stack([x, y], 1), k=8)
    return points[near, 2].max(1) + 0.001
