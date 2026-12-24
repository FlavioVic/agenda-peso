"""The end of a meal: a trace of sauce and crumbs on the plate, and three olives set aside on a saucer.

`trace` has its origin at the centre of the dinner plate well; `olives` at the centre of the saucer.
"""
import math

import numpy as np

from . import _food as food
from . import _kit as k
from .lunch import plate_floor


def _smear_material():
    s = k.Shader("smear")
    veil = s.attr("veil")
    color = s.ramp(veil, [(0.0, (0.46, 0.33, 0.17)), (0.45, (0.33, 0.2, 0.075)), (1.0, (0.2, 0.105, 0.032))])
    grit = s.noise(110, 4, 0.7)
    color = s.hsv(color, v=s.step(grit, 0.3, 0.7, 0.75, 1.2))
    s.set(Base_Color=color, Roughness=0.3, Normal=s.bump(s.noise(50, 4), 0.2, 0.003), Coat_Weight=0.3, Coat_Roughness=0.1)
    clear = s.node("BsdfTransparent").outputs[0]
    alpha = s.step(s.add(veil, s.math("MULTIPLY_ADD", grit, 0.3, -0.15)), 0.02, 0.7)
    s.plug(s.output.inputs[0], s.node("MixShader", {0: alpha, 1: clear, 2: s.bsdf.outputs[0]}).outputs[0])
    return s.mat


def smear(collection, floor, seed=5, parent=None):
    """Sauce wiped by a fork and a piece of bread: streaks that follow the hand."""
    pile = k.Pile((0, 0), 0.94, 0.0075, floor)
    x, y = pile.x, pile.y
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda p, f, o, n=4: k.fbm(p * f, n, seed=seed + o).reshape(x.shape)
    r = np.hypot(x, y)
    bend = 0.35 * noise(flat, 0.9, 1, 2).ravel()[:, None] * np.array([[0.4, 1, 0]])
    c, s = math.cos(0.7), math.sin(0.7)
    p = flat + bend
    along = np.stack([(p[:, 0] * c + p[:, 1] * s) * 0.8, (-p[:, 0] * s + p[:, 1] * c) * 7, p[:, 2]], 1)
    streak = noise(along, 1.0, 2, 5) + 0.6 * noise(along, 3.1, 3, 3)
    # A thin stain, islands that dried thicker, and the lines the fork cut through both.
    stain = k.smoothstep(-0.25, 0.45, noise(flat, 1.3, 4, 5) + 0.22 - 0.6 * k.smoothstep(0.5, 0.88, r)) * (0.3 + 0.24 * noise(flat, 14, 7, 5))
    island = k.smoothstep(0.02, 0.42, noise(flat, 2.8, 8, 5) + 0.25 * streak - 0.3 * k.smoothstep(0.4, 0.85, r))
    rimmed = island * (0.45 + 0.5 * np.exp(-((island - 0.55) / 0.3) ** 2))
    veil = np.maximum(stain, rimmed)
    tines = np.zeros_like(x)
    for tx, ty, turn, sweep in ((-0.05, 0.1, 0.5, 0.5), (0.2, -0.22, 0.9, -0.4)):
        u, v = (x - tx) * math.cos(turn) + (y - ty) * math.sin(turn), -(x - tx) * math.sin(turn) + (y - ty) * math.cos(turn)
        v = v + sweep * u * u
        for lane in (-0.06, -0.02, 0.02, 0.06):
            tines = np.maximum(tines, np.exp(-((v - lane + 0.004 * streak) / 0.0085) ** 2) * k.smoothstep(0.42, 0.3, np.abs(u)))
    veil = np.clip(veil * (1 - 0.92 * tines) * (0.75 + 0.8 * streak), 0, 1)
    dots = np.zeros_like(veil)
    rng = np.random.default_rng(seed)
    for _ in range(12):
        g, q, size = rng.uniform(0, k.TAU), 0.86 * rng.random() ** 0.5, rng.uniform(0.005, 0.016)
        dots = np.maximum(dots, k.smoothstep(size, size * 0.55, np.hypot(x - q * math.cos(g), y - q * math.sin(g)) * (1 + 0.3 * noise(flat, 9, 6, 2))))
    veil = np.maximum(veil, dots * 0.45) * k.smoothstep(0.93, 0.8, r)
    z = floor(x, y) + 0.0012 + 0.005 * veil
    return food.sheet(collection, "smear", pile, z, veil > 0.015, _smear_material(), {"veil": veil}, parent), pile


def trace(collection, seed=6, floor=plate_floor):
    """An almost clean plate."""
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "trace")
    _, pile = smear(collection, floor, seed, root)
    spots = [(0.62 * math.cos(g) * q, 0.62 * math.sin(g) * q) for g, q in zip(rng.normal(3.6, 0.9, 9), rng.uniform(0.35, 1.25, 9))]
    pts, eul = food.scatter_grains(pile, spots, rng, sink=0.02, relax=0)
    k.instance(collection, "rice", food.rice_grains(collection, food.rice_material(), seed), pts, eul, rng.uniform(0.85, 1.05, len(pts)), parent=root, seed=seed)

    # Toasted manioc flour that fell off the fork.
    n = 90
    g, q = rng.uniform(0, k.TAU, n), 0.75 * rng.random(n) ** 0.6
    px, py = q * np.cos(g) - 0.1 * (q > 0.4), q * np.sin(g) - 0.12
    toast = food.crumb_objects(collection, food.crumb_material((0.4, 0.23, 0.07), (0.66, 0.46, 0.18)), seed, flake=0.1, size=0.009)
    k.instance(collection, "flour", toast, np.stack([px, py, floor(px, py) + 0.005], 1), rng.uniform(0, 6, (n, 3)), 0.3 + rng.random(n) ** 2, parent=root, seed=seed)
    return root


def _olive_material():
    s = k.Shader("olive")
    broad, fine = s.noise(7, 5, 0.6), s.noise(48, 5, 0.65)
    t = s.add(s.mul(s.random(), 0.4), s.math("MULTIPLY_ADD", broad, 0.9, -0.15))
    color = s.ramp(t, [(0.1, (0.085, 0.085, 0.014)), (0.45, (0.16, 0.15, 0.024)), (0.8, (0.25, 0.21, 0.045)), (1.0, (0.24, 0.15, 0.045))])
    dots = s.mul(s.step(s.voronoi(58, s.warp(0.006, 60)), 0.24, 0.12), 0.35)
    color = s.mix(dots, color, (0.36, 0.33, 0.12))
    bruise = s.step(s.noise(11, 6, 0.65, 0.8), 0.6, 0.7)
    color = s.mix(s.mul(bruise, 0.55), color, (0.11, 0.062, 0.016))
    color = s.mix(s.attr("navel"), color, (0.13, 0.075, 0.028))
    s.set(Base_Color=color, Roughness=s.step(s.noise(14, 4), 0.35, 0.65, 0.2, 0.4), Coat_Weight=0.5, Coat_Roughness=0.06,
          Normal=s.bump(s.add(fine, s.mul(broad, 1.5)), 0.14, 0.006))
    s.scatter(0.5, (1.0, 0.9, 0.3), 0.025)
    return s.mat


def olives(collection, seed=3):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "olives")
    material = _olive_material()
    v0, f = k.cube_sphere(40)
    x = v0[:, 0]
    protos = []
    for i in range(3):
        long, wide = rng.uniform(0.215, 0.245), rng.uniform(0.17, 0.185)
        v = np.stack([x * long / 2, v0[:, 1] * wide / 2 * (1 - 0.05 * x), v0[:, 2] * wide / 2 * (1 - 0.05 * x)], 1)
        v *= 1 + 0.035 * k.fbm(v0 * 1.3 + 4 * i, 3, seed=seed + i)[:, None]
        navel = np.exp(-((1 - x) / 0.035) ** 2)
        v[:, 0] -= 0.02 * navel
        protos.append(k.mesh_object(collection, "olive", v, f, material, {"navel": np.clip(navel * 1.3, 0, 1)}))
    # In a loose row: two side by side with a third below would look like a face. Two show the stem scar.
    at = np.array([[-0.2, 0.1], [0.015, 0.045], [0.3, -0.13]])
    eulers = np.array([[0.4, 0.1, 1.1], [1.9, -0.62, 2.2], [3.0, -0.5, -0.4]])
    k.instance(collection, "olives.three", protos, np.column_stack([at, np.full(3, 0.087)]), eulers, picks=np.arange(3), parent=root, seed=seed)
    return root


def build(collection, kind="trace"):
    return {"trace": trace, "olives": olives}[kind](collection)
