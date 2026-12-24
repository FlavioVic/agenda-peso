"""Rice, beans, shredded collard greens and a fried egg.

Origin at the centre of the plate well, 0.72 cm above the table for the dinner plate of the crockery set.
"""
import math

import numpy as np
from scipy.ndimage import gaussian_filter

from . import _egg, _food as food
from . import _kit as k

# Distance from the centre and height above the well, on the upper face of the dinner plate.
WELL = [(0.0, 0.0), (0.6, 0.0), (0.8, 0.004), (0.85, 0.006), (0.89, 0.012), (0.92, 0.029), (0.94, 0.044), (0.97, 0.065), (0.99, 0.077),
        (1.05, 0.095), (1.13, 0.115), (1.2, 0.133), (1.27, 0.15), (1.4, 0.15)]


def plate_floor(x, y, well=WELL):
    return k.spline(well, np.minimum(np.hypot(x, y), well[-1][0]).ravel()).reshape(np.shape(x))


def _mound(x, y, center, size, height, turn, seed, power=2.2):
    """Soft heap with an uneven outline; zero outside."""
    c, s = math.cos(turn), math.sin(turn)
    u, v = ((x - center[0]) * c + (y - center[1]) * s) / size[0], (-(x - center[0]) * s + (y - center[1]) * c) / size[1]
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    wobble = k.fbm(flat * 2.6, 3, seed=seed).reshape(np.shape(x))
    d = np.hypot(u, v) * (1 + 0.24 * wobble)
    lumps = k.fbm(flat * 5.5, 3, seed=seed + 1).reshape(np.shape(x))
    return height * np.maximum(1 - np.maximum(d, 0) ** power, 0) ** 0.75 * (1 + 0.32 * lumps), d


def _greens_material():
    s = k.Shader("greens")
    veins = s.noise(22, 6, 0.65, 0.8)
    color = s.ramp(s.attr("strip"), [(0.0, (0.009, 0.024, 0.006)), (0.5, (0.02, 0.046, 0.009)), (0.85, (0.042, 0.078, 0.013)), (0.97, (0.075, 0.105, 0.022)), (1.0, (0.16, 0.18, 0.06))])
    color = s.mix(s.step(veins, 0.5, 0.72, 0, 0.5), color, s.hsv(color, s=0.85, v=2.1))
    color = s.mix(s.mul(s.attr("rib"), 0.45), color, (0.11, 0.14, 0.045))
    s.set(Base_Color=color, Roughness=s.step(s.noise(26, 3), 0.35, 0.65, 0.3, 0.58), Coat_Weight=0.22, Coat_Roughness=0.16,
          Normal=s.bump(veins, 0.5, 0.008), Specular_IOR_Level=0.45)
    glow = s.node("BsdfTranslucent", {"Color": s.hsv(color, s=1.05, v=2.2)}).outputs[0]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: 0.28, 1: s.bsdf.outputs[0], 2: glow}).outputs[0])
    return s.mat


def greens(collection, pile, center, size, count=430, seed=7, parent=None):
    """Thin cut ribbons, lying in loose bundles, each laid along the height field."""
    rng = np.random.default_rng(seed)
    parts, tone, rib = [], [], []
    n = 34
    soft = lambda sigma: gaussian_filter(rng.normal(0, 1, n + 16), sigma)[8:-8]
    while len(parts) < count:
        length = 0.25 + 0.6 * rng.random() ** 1.3
        width = rng.uniform(0.017, 0.034)
        g, q = rng.uniform(0, k.TAU), rng.random() ** 0.55
        x, y = center[0] + size[0] * q * math.cos(g), center[1] + size[1] * q * math.sin(g)
        grain = 2.6 * k.perlin(np.array([[x * 2.6, y * 2.6, seed + rng.normal(0, 0.12)]]), 3)[0] + 0.3
        heading = grain + rng.normal(0, 0.45) + rng.choice([0, math.pi]) + np.cumsum(soft(3)) * rng.uniform(0.25, 0.85)
        step = length / n
        px, py = np.cumsum(np.cos(heading)) * step, np.cumsum(np.sin(heading)) * step
        px, py = px + x - px.mean(), py + y - py.mean()
        if (np.hypot((px - center[0]) / size[0], (py - center[1]) / size[1]) > 1.12).mean() > 0.12:
            continue
        under = np.maximum.reduce([pile.height(px + dx, py + dy) for dx, dy in ((0, 0), (0.011, 0), (-0.011, 0), (0, 0.011), (0, -0.011))])
        z = np.maximum(gaussian_filter(under, 2.4) + np.maximum(soft(4) * 0.05, -0.006), under * 0.98) + 0.003
        path = np.stack([px, py, z], 1)
        tan = np.gradient(path, axis=0)
        tan /= np.linalg.norm(tan, axis=1, keepdims=True)
        side = np.cross(tan, [0, 0, 1.0])
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        up = np.cross(side, tan)
        twist = rng.normal(0, 0.45) + np.cumsum(soft(3)) * 0.35
        half = width / 2 * (1 + 0.3 * soft(1.6)) * np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 1.5 + 0.55, 0, 1)
        across = side * np.cos(twist)[:, None] + up * np.sin(twist)[:, None]
        lift = -side * np.sin(twist)[:, None] + up * np.cos(twist)[:, None]
        fold = rng.normal(0, 0.5)
        ruffle = [soft(1.2) * 0.9 for _ in range(2)]
        rows = []
        for e in (-1, -0.5, 0, 0.5, 1):
            wave = ruffle[0] * max(-e, 0) ** 2 + ruffle[1] * max(e, 0) ** 2
            rows.append(path + across * (half * e)[:, None] + lift * (half * (fold * (abs(e) - 0.4) + wave))[:, None])
        v = np.stack(rows, 1).reshape(-1, 3)
        v[:, 2] = np.maximum(v[:, 2], pile.height(v[:, 0], v[:, 1]) + 0.0008)
        parts.append((v, k.grid_faces(n, 5)))
        tone.append(np.full(len(v), rng.random()))
        rib.append(np.tile([0, 0, 1.0 if rng.random() < 0.3 else 0.0, 0, 0], n))
        i0 = np.clip(((px - pile.cx + pile.half) / pile.cell).astype(int), 1, pile.n - 2)
        j0 = np.clip(((py - pile.cy + pile.half) / pile.cell).astype(int), 1, pile.n - 2)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                np.maximum.at(pile.h, (i0 + di, j0 + dj), z + 0.0015)
    v, f = k.join(parts)
    ob = k.mesh_object(collection, "greens", v, f, _greens_material(), {"strip": np.concatenate(tone), "rib": np.concatenate(rib)}, parent=parent)
    m = ob.modifiers.new("smooth", "SUBSURF")
    m.levels = m.render_levels = 1
    return ob


def build(collection, seed=4, floor=plate_floor, dark_beans=False):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "lunch")
    pile = k.Pile((0, 0), 1.05, 0.0065, floor)

    # Rice: a hidden core, then loose grains on top of it.
    rc, rs, rt = (-0.3, 0.26), (0.6, 0.5), 0.5
    core, _ = _mound(pile.x, pile.y, rc, rs, 0.27, rt, seed)
    base = pile.ground + np.maximum(core - 0.03, 0)
    rice = food.rice_material()
    food.sheet(collection, "rice.core", pile, base - 0.004, core > 0.045, rice, parent=root)
    pile.h = np.maximum(pile.h, base)
    spots = []
    while len(spots) < 5200:
        q = rng.uniform(-1.12, 1.12, 2)
        r = np.hypot(*q)
        if r < 1 or rng.random() < 0.1 * (1.12 - r) / 0.12:
            c, s = math.cos(rt), math.sin(rt)
            u, v = q[0] * rs[0], q[1] * rs[1]
            spots.append((rc[0] + u * c - v * s, rc[1] + u * s + v * c))
    pts, eul = food.scatter_grains(pile, spots, rng)
    k.instance(collection, "rice", food.rice_grains(collection, rice, seed), pts, eul, rng.uniform(0.9, 1.08, len(pts)), parent=root, seed=seed)

    # Beans: a ladle that spread on the plate and wet the foot of the rice.
    bc, bs = (0.4, -0.06), (0.5, 0.68)
    edge = food.outline(bs, 0.12, 0.2, 0.05, seed + 9)
    got = []
    egg = dict(center=(-0.24, 0.32), radius=0.42, seed=seed)
    blocked = np.maximum(food.inside_share(pile, bc, edge) / 0.88, 1.96 - food.inside_share(pile, egg["center"], _egg.outline(egg["radius"], seed)))
    free = np.argwhere(blocked < 1)
    while len(got) < 265:
        # Of three free spots, the emptiest.
        tries = free[rng.integers(0, len(free), 3)]
        i, j = tries[np.argmin((pile.h - pile.ground)[tries[:, 0], tries[:, 1]])]
        x, y = pile.x[i, j], pile.y[i, j]
        got.append(pile.drop(x, y, rng.uniform(0, k.TAU), 0.108, 0.067, 0.054, sink=0.4))
    pts, xs, ys, zs = (np.array(a) for a in zip(*[g for g in got if g]))
    roll = rng.uniform(-0.9, 0.9, len(pts))[:, None]
    ys, zs = ys * np.cos(roll) + zs * np.sin(roll), zs * np.cos(roll) - ys * np.sin(roll)
    k.instance(collection, "beans", food.beans(collection, food.bean_material(dark_beans)), pts, k.basis_euler(xs, ys, zs),
               rng.uniform(0.84, 1.06, len(pts)), parent=root, seed=seed)
    tones = ((0.15, 0.052, 0.018), (0.058, 0.0175, 0.0068), (0.03, 0.0092, 0.004))
    if dark_beans:
        tones = ((0.13, 0.05, 0.03), (0.04, 0.013, 0.01), (0.016, 0.006, 0.005))
    food.broth(collection, "beans.broth", pile, bc, edge, 0.05, food.broth_material("bean.broth", *tones, depth=0.07), parent=root)

    greens(collection, pile, (-0.32, -0.5), (0.46, 0.27), seed=seed, parent=root)
    _egg.fried_egg(collection, pile, parent=root, **egg)
    return root
