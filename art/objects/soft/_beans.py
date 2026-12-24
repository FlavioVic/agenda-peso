"""Stewed carioca beans in their own thick broth."""

import numpy as np
from scipy.ndimage import gaussian_filter

from . import _food as food
from . import _kit as k

# Small, medium and large, as in any real pot.
SIZES = (0.80, 1.0, 1.17)


def _skin():
    s = k.Shader("bean")
    color = s.ramp(
        s.random(), [(0.0, (0.070, 0.022, 0.009)), (0.5, (0.125, 0.043, 0.016)), (1.0, (0.205, 0.082, 0.032))]
    )
    stripes = s.noise(22, 5, 0.6, 1.2, vector=s.stretch((0.45, 1.6, 1)))
    color = s.mix(s.step(stripes, 0.48, 0.68, 0, 0.42), color, s.hsv(color, v=0.6))
    color = s.mix(s.mul(s.attr("hilum"), 0.5), color, (0.27, 0.15, 0.07))
    # Broth sticks to the skin in patches: only there it shines.
    film = s.step(
        s.add(s.noise(13, 5, 0.6), s.math("MULTIPLY_ADD", s.attr("wet", instancer=True), 0.5, -0.20)), 0.40, 0.54
    )
    color = s.mix(s.mul(film, 0.45), color, (0.120, 0.044, 0.018))
    meal = s.noise(110, 4, 0.7)
    split = s.attr("split")
    color = s.mix(split, color, s.mix(s.step(meal, 0.3, 0.7), (0.33, 0.165, 0.080), (0.50, 0.29, 0.155)))
    dry = s.mix(split, s.step(s.noise(40, 3), 0.3, 0.7, 0.44, 0.62), (0.8,) * 3)
    s.set(
        Base_Color=color,
        Roughness=s.mix(s.mul(film, s.math("SUBTRACT", 1.0, split)), dry, (0.24,) * 3),
        Specular_IOR_Level=0.4,
        Coat_Weight=s.mul(film, s.math("MULTIPLY_ADD", split, -0.45, 0.45)),
        Coat_Roughness=0.10,
        Normal=s.bump(s.add(s.noise(70, 3, 0.5, 0.8), s.mul(meal, split)), 0.16, 0.003),
    )
    s.scatter(0.3, (1.0, 0.5, 0.25), 0.012)
    return s.mat


def _bean(collection, material, i, rng, split):
    v, f = k.cube_sphere(22 if split else 12)
    length, width, thick = rng.uniform(0.104, 0.122), rng.uniform(0.066, 0.076), rng.uniform(0.050, 0.060)
    x, y, z = v.T
    # Kidney: pinched on the hilum side, fuller on the back.
    pinch = np.exp(-((x / 0.42) ** 2)) * k.smoothstep(-0.1, -1, y)
    P = np.stack(
        [x * length / 2 * (1 + 0.05 * y), (y * (1 - 0.24 * pinch) + 0.1 * x * x) * width / 2, z * thick / 2], 1
    )
    P *= 1 + 0.055 * k.fbm(v * 1.7 + i * 5, 2, seed=i)[:, None]
    hilum = np.exp(-((x / 0.16) ** 2 + (z / 0.13) ** 2)) * (y < 0)
    torn = np.zeros(len(v))
    if split:
        # The skin gives way along the belly of the bean and curls back from the meal.
        across = y - 0.25 * np.sin(x * 2.4 + i) - 0.22 * k.fbm(v * 3 + i, 3, seed=i + 40)
        gap = (
            rng.uniform(0.10, 0.22)
            * np.sqrt(np.maximum(1 - ((x - rng.uniform(-0.4, 0.4)) / rng.uniform(0.35, 0.8)) ** 2, 0))
            * (z > 0)
        )
        torn = k.smoothstep(0.03, -0.03, np.abs(across) - gap) * (gap > 0)
        lip = np.exp(-(((np.abs(across) - gap) / 0.07) ** 2)) * (gap > 0.02)
        P *= (1 + 0.035 * lip - 0.03 * torn * (1 + k.fbm(v * 6, 3, seed=i + 9)))[:, None]
    return k.mesh_object(collection, "bean", P, f, material, {"hilum": hilum, "split": torn})


def _broth_material(depth):
    s = k.Shader("bean.broth")
    d = s.math("DIVIDE", s.attr("depth"), depth)
    cloud = s.noise(12, 6, 0.65, 0.8)
    shade = s.add(d, s.math("MULTIPLY_ADD", cloud, 0.7, -0.35))
    color = s.ramp(shade, [(0.05, (0.27, 0.098, 0.030)), (0.35, (0.130, 0.042, 0.013)), (1.0, (0.070, 0.021, 0.007))])
    # Starch from the beans that fell apart.
    starch = s.noise(100, 4, 0.7)
    color = s.mix(s.step(starch, 0.52, 0.72, 0, 0.35), color, (0.185, 0.070, 0.026))
    s.set(
        Base_Color=color,
        Roughness=s.step(cloud, 0.3, 0.7, 0.13, 0.30),
        Specular_IOR_Level=0.45,
        # Thin at the rim: the china shows through the stain.
        Alpha=s.step(s.add(d, s.math("MULTIPLY_ADD", s.noise(34, 5, 0.65), 0.10, -0.05)), 0.0, 0.17, 0.16, 1.0),
        Normal=s.bump(s.add(s.noise(30, 4), s.mul(starch, 0.5)), 0.14, 0.006),
    )
    s.scatter(0.5, (1.0, 0.45, 0.18), 0.02)
    return s.mat


def _broth(collection, pile, center, edge, depth, parent, rings=230):
    """Liquid that thins out to nothing at the rim and climbs a little on what it touches. Raises the pile."""
    q = food.inside_share(pile, center, edge)
    level = pile.ground + depth * np.maximum(1 - np.minimum(q, 1) ** 3.5, 0) ** 0.8
    body = gaussian_filter(pile.h, 0.012 / pile.cell)
    climbed = np.maximum(level, np.minimum(body - 0.008, level + 0.035))
    climbed = gaussian_filter(np.where(q < 1, climbed, pile.ground), 0.7)
    x, y, Q = food.disc(center, edge, rings, 0.75)
    ground = food.sample(pile, pile.ground, x, y)
    z = ground + (food.sample(pile, climbed, x, y) - ground) * np.maximum(1 - Q**10, 0) + 0.0012 * (1 - Q)
    faces = k.grid_faces(len(edge[0]), rings, close_u=True)
    verts = np.stack([x, y, z], -1).reshape(-1, 3)
    k.mesh_object(
        collection, "beans.broth", verts, faces, _broth_material(depth), {"depth": (z - ground).ravel()}, parent=parent
    )
    pile.h = np.where(q < 0.98, np.maximum(pile.h, climbed), pile.h)


def ladle(collection, pile, center, size, turn=0.12, count=265, blocked=None, seed=5, parent=None):
    """One ladle that spread on the plate. `blocked` is a map, over 1 where no bean may land."""
    rng = np.random.default_rng(seed)
    edge = food.outline(size, turn, 0.17, 0.018, seed + 9)
    taken = food.inside_share(pile, center, edge) / 0.86
    if blocked is not None:
        taken = np.maximum(taken, blocked)
    free = np.argwhere(taken < 1)
    got, sizes = [], []
    while len(got) < count:
        # Of three free spots, the emptiest.
        tries = free[rng.integers(0, len(free), 3)]
        i, j = tries[np.argmin((pile.h - pile.ground)[tries[:, 0], tries[:, 1]])]
        size_ = SIZES[rng.choice(3, p=(0.3, 0.5, 0.2))] * rng.uniform(0.95, 1.05)
        rest = pile.drop(
            pile.x[i, j], pile.y[i, j], rng.uniform(0, k.TAU), 0.112 * size_, 0.070 * size_, 0.055 * size_, sink=0.4
        )
        if rest:
            got.append(rest)
            sizes.append(size_)
    at, xs, ys, zs = (np.array(a) for a in zip(*got))
    roll = rng.uniform(-0.9, 0.9, len(at))[:, None]
    ys, zs = ys * np.cos(roll) + zs * np.sin(roll), zs * np.cos(roll) - ys * np.sin(roll)
    skin = _skin()
    kinds = [_bean(collection, skin, i, rng, split=i >= 7) for i in range(10)]
    picks = np.where(rng.random(len(at)) < 0.09, rng.integers(7, 10, len(at)), rng.integers(0, 7, len(at)))
    # The ones deep in the broth are wet all over, the ones on top have dried.
    high = at[:, 2] - food.sample(pile, pile.ground, at[:, 0], at[:, 1])
    wet = np.clip(1.25 - high / 0.10 + rng.normal(0, 0.25, len(at)), 0, 1)
    k.instance(
        collection,
        "beans",
        kinds,
        at,
        k.basis_euler(xs, ys, zs),
        np.array(sizes),
        picks=picks,
        extra={"wet": wet},
        parent=parent,
        seed=seed,
    )
    _broth(collection, pile, center, edge, 0.056, parent)
