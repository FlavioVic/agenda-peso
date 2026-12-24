"""Home vegetable soup: carrot, potato, green beans in a thick golden broth.

Origin at the centre of the liquid surface, 4.2 cm above the table in the bowl of the crockery set;
`radius` is the inside of the bowl there.
"""
import math

import numpy as np
from scipy.ndimage import gaussian_filter

from . import _food as food
from . import _kit as k


def _vegetable(name, stops, scatter, depth=0.03):
    s = k.Shader(name)
    t = s.add(s.mul(s.random(), 0.6), s.mul(s.noise(18, 5, 0.6), 0.5))
    color = s.ramp(t, stops)
    fine = s.noise(75, 5, 0.65)
    s.set(Base_Color=s.hsv(color, v=s.step(fine, 0.3, 0.7, 0.88, 1.08)), Roughness=s.step(s.noise(22, 3), 0.35, 0.65, 0.34, 0.6),
          Coat_Weight=0.25, Coat_Roughness=0.12, Normal=s.bump(s.add(fine, s.noise(20, 4)), 0.2, 0.006))
    s.scatter(0.8, scatter, depth)
    return s.mat


def _cubes(collection, material, size, seed, variants=5):
    """Knife-cut pieces whose corners went soft in the pot."""
    rng = np.random.default_rng(seed)
    v0, f = k.cube_sphere(18)
    out = []
    for i in range(variants):
        p = rng.uniform(4.5, 7.5)
        v = v0 / (np.abs(v0) ** p).sum(1, keepdims=True) ** (1 / p)
        v = v + np.roll(v, 1, 1) * rng.normal(0, 0.2, 3)
        v *= 1 + 0.13 * k.fbm(v0 * 1.7 + 5 * i, 3, seed=seed + i)[:, None]
        out.append(k.mesh_object(collection, "piece", v * np.array(size) / 2 * rng.uniform(0.82, 1.12, 3), f, material))
    return out


def _broth_material():
    s = k.Shader("soup.broth")
    cloud = s.noise(9, 6, 0.65, 0.9)
    d = s.math("DIVIDE", s.attr("depth"), 0.12)
    color = s.ramp(s.add(d, s.math("MULTIPLY_ADD", cloud, 1.1, -0.55)), [(0.0, (0.46, 0.2, 0.04)), (0.5, (0.41, 0.165, 0.028)), (1.0, (0.34, 0.115, 0.018))])
    pulp = s.noise(90, 5, 0.72)
    color = s.mix(s.step(pulp, 0.48, 0.7, 0, 0.75), color, (0.56, 0.27, 0.06))
    # Eyes of oil: flat discs with a bright rim.
    eye, rims = 0.0, 0.0
    for scale, keep in ((13, 0.62), (27, 0.55)):
        warped = s.warp(0.008, 20)
        dist = s.voronoi(scale, warped)
        pick = s.node("SeparateColor", {0: s.voronoi(scale, warped, out="Color")})
        size = s.step(pick.outputs[1], 0, 1, 0.1, 0.34)
        on = s.step(pick.outputs[0], keep, keep + 0.02)
        q = s.math("DIVIDE", dist, size)
        eye = s.math("MAXIMUM", eye, s.mul(on, s.step(q, 1.0, 0.86)))
        rims = s.math("MAXIMUM", rims, s.mul(on, s.mul(s.step(q, 0.72, 0.92), s.step(q, 1.06, 0.95))))
    color = s.mix(s.mul(eye, 0.42), color, (0.34, 0.12, 0.012))
    color = s.mix(s.mul(rims, 0.4), color, (0.74, 0.45, 0.14))
    s.set(Base_Color=color, Roughness=s.mix(eye, s.step(cloud, 0.3, 0.7, 0.12, 0.24), (0.05,) * 3), Specular_IOR_Level=0.5,
          Normal=s.bump(s.add(s.mul(s.add(s.noise(26, 5), s.mul(pulp, 0.5)), s.math("SUBTRACT", 1.0, eye)), s.mul(eye, 0.55)), 0.16, 0.007))
    s.scatter(0.7, (1.0, 0.45, 0.12), 0.04)
    return s.mat


def build(collection, radius=0.648, seed=9):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "soup")
    bed = -0.098
    pile = k.Pile((0, 0), radius * 1.02, 0.0065, lambda x, y: x * 0 + bed + 0.04 * np.clip(np.hypot(x, y) / radius, 0, 1) ** 4)
    kinds = [
        ("carrot", 40, (0.1, 0.092, 0.075), _vegetable("carrot", [(0.2, (0.6, 0.15, 0.012)), (0.8, (0.72, 0.24, 0.022))], (1.0, 0.4, 0.08))),
        ("potato", 36, (0.125, 0.11, 0.095), _vegetable("potato", [(0.2, (0.66, 0.42, 0.13)), (0.8, (0.74, 0.52, 0.2))], (1.0, 0.86, 0.6), 0.016)),
        ("green-bean", 24, (0.17, 0.058, 0.054), _vegetable("green-bean", [(0.2, (0.075, 0.12, 0.02)), (0.8, (0.14, 0.18, 0.035))], (0.8, 1.0, 0.25), 0.02)),
    ]
    order = [i for i, kind in enumerate(kinds) for _ in range(kind[1])]
    rng.shuffle(order)
    got = [[] for _ in kinds]
    for i in order:
        _, _, size, _ = kinds[i]
        best = None
        for _ in range(4):
            r, g = radius * 0.86 * rng.random() ** 0.5, rng.uniform(0, k.TAU)
            h = pile.height(r * math.cos(g), r * math.sin(g))
            if best is None or h < best[0]:
                best = (h, r * math.cos(g), r * math.sin(g))
        item = pile.drop(best[1], best[2], rng.uniform(0, k.TAU), size[0] * 1.15, size[1] * 1.15, size[2], sink=0.3, max_tilt=0.4)
        if item:
            got[i].append(item)
    for (name, _, size, material), items in zip(kinds, got):
        pts, xs, ys, zs = (np.array(v) for v in zip(*items))
        k.instance(collection, f"soup.{name}", _cubes(collection, material, size, seed + len(name)), pts, k.basis_euler(xs, ys, zs),
                   rng.uniform(0.85, 1.1, len(pts)), parent=root, seed=seed)

    a = np.linspace(0, k.TAU, 640, endpoint=False)
    edge = (a, np.full(640, radius))
    q = food.inside_share(pile, (0, 0), edge)
    ground = pile.ground.copy()
    pile.ground = np.full_like(ground, bed)
    level = np.zeros_like(q)
    body = gaussian_filter(pile.h, 0.012 / pile.cell)
    surface = gaussian_filter(np.maximum(level, np.minimum(body - 0.006, 0.03)), 0.7)
    x, y, Q = food.disc((0, 0), edge, 230, 0.7)
    z = food.sample(pile, surface, x, y) + 0.016 * np.exp(-(radius * (1 - Q)) / 0.013)
    z += 0.0025 * k.fbm(np.stack([x, y, x * 0], -1).reshape(-1, 3) * 6, 3, seed=seed).reshape(x.shape)
    solid = food.sample(pile, gaussian_filter(pile.h, 0.03 / pile.cell), x, y)
    k.mesh_object(collection, "soup.broth", np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(640, 230, close_u=True), _broth_material(),
                  {"depth": np.clip(z - np.minimum(solid, z - 0.004), 0, 0.12).ravel()}, parent=root)
    pile.h = np.maximum(pile.h, surface)

    # Chives and pepper, thrown by hand.
    s = k.Shader("chive")
    s.set(Base_Color=s.ramp(s.random(), [(0, (0.03, 0.085, 0.012)), (0.7, (0.07, 0.15, 0.02)), (1, (0.2, 0.27, 0.07))]), Roughness=0.35, Coat_Weight=0.3, Coat_Roughness=0.1)
    s.scatter(0.4, (0.7, 1.0, 0.2), 0.01)
    protos = []
    for i in range(6):
        n = 26
        t = np.linspace(0, k.TAU, n, endpoint=False)
        rr, h = rng.uniform(0.016, 0.027), rng.uniform(0.012, 0.03)
        squash = rng.uniform(0.6, 1)
        prof = np.array([(1, -0.5), (1, 0.5), (0.8, 0.5), (0.8, -0.5)])
        v = np.stack([np.outer(np.cos(t), prof[:, 0] * rr), np.outer(np.sin(t), prof[:, 0] * rr * squash), np.tile(prof[:, 1] * h, (n, 1))], -1)
        protos.append(k.mesh_object(collection, "c", v.reshape(-1, 3), k.grid_faces(n, 4, close_u=True, close_v=True), s.mat, smooth=False))
    n = 60
    g, r = rng.uniform(0, k.TAU, n), radius * 0.9 * rng.random(n) ** 0.6
    px, py = r * np.cos(g) * 0.8 + 0.04, r * np.sin(g) * 0.8 - 0.03
    tilt = np.where(rng.random((n, 1)) < 0.35, 1.5, 0.2) * rng.normal(0, 1, (n, 2))
    k.instance(collection, "soup.chives", protos, np.stack([px, py, pile.height(px, py) + 0.008], 1), np.column_stack([tilt, rng.uniform(0, k.TAU, n)]),
               rng.uniform(0.75, 1.15, n), parent=root, seed=seed)
    n = 70
    g, r = rng.uniform(0, k.TAU, n), radius * 0.9 * rng.random(n) ** 0.5
    px, py = r * np.cos(g), r * np.sin(g)
    pepper = food.crumb_objects(collection, food.crumb_material((0.012, 0.009, 0.007), (0.07, 0.045, 0.028)), seed, flake=0.2, size=0.007)
    k.instance(collection, "soup.pepper", pepper, np.stack([px, py, pile.height(px, py) + 0.001], 1), rng.uniform(0, 6, (n, 3)), rng.uniform(0.4, 1.1, n), parent=root, seed=seed)
    return root
