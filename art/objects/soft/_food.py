"""Ingredients shared by more than one dish: cooked rice, beans, broth surfaces, crumbs."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

from . import _kit as k


def rice_material():
    s = k.Shader("rice")
    tint = s.random()
    core = s.noise(38, 3, 0.55, vector=s.stretch((0.35, 1, 1)))
    color = s.ramp(tint, [(0.0, (0.66, 0.5, 0.31)), (0.3, (0.8, 0.655, 0.48)), (0.9, (0.86, 0.735, 0.575)), (1.0, (0.6, 0.4, 0.2))])
    color = s.hsv(color, v=s.step(core, 0.3, 0.7, 0.9, 1.04))
    s.set(Base_Color=color, Roughness=s.step(s.noise(55, 2), 0.35, 0.65, 0.34, 0.55), Specular_IOR_Level=0.4,
          Normal=s.bump(s.noise(130, 3), 0.12, 0.002), Coat_Weight=0.12, Coat_Roughness=0.16)
    # More scattering, or red travelling much further than green, turns the grain grey-green.
    s.scatter(0.45, (1.0, 0.97, 0.9), 0.006)
    return s.mat


def rice_grains(collection, material, seed=1, variants=7):
    """Cooked long grains: 7 to 8.5 mm, slightly bent, blunt, some split at the tip."""
    rng = np.random.default_rng(seed)
    v0, f = k.cube_sphere(8)
    out = []
    for i in range(variants):
        length, width = rng.uniform(0.064, 0.082), rng.uniform(0.0225, 0.027)
        x, y, z = v0.T
        t = np.sign(x) * np.abs(x) ** 0.82
        waist = 1 + 0.12 * np.sin(t * 2.2 + rng.uniform(0, 6)) + 0.06 * k.perlin(np.stack([t * 2.4, t * 0 + i, t * 0], 1), i)
        body = np.sqrt(np.maximum(1 - np.abs(x) ** 2.6, 0)) / np.sqrt(np.maximum(1 - x ** 2, 1e-6))
        body = np.where(np.abs(x) > 0.999, 0.6, body)
        P = np.stack([t * length / 2, y * body * waist * width / 2, z * body * waist * width / 2 * rng.uniform(0.8, 0.95)], 1)
        P[:, 1] += rng.uniform(-0.007, 0.007) * (1 - t ** 2)
        P[:, 2] += rng.uniform(-0.004, 0.004) * (1 - t ** 2)
        P += 0.0011 * np.stack([k.perlin(P * 130 + 7 * j, i + j) for j in range(3)], 1)
        if i % 3 == 0:
            split = k.smoothstep(0.72, 1.0, t)
            P[:, 1] += np.sign(P[:, 1]) * split * 0.0035
            P[:, 2] -= (np.abs(y) < 0.3) * split * 0.004
        out.append(k.mesh_object(collection, "grain", P, f, material))
    return out


def scatter_grains(pile, spots, rng, length=0.073, width=0.025, sink=0.32, relax=2):
    """Drop grains at each (x, y). Returns points and eulers."""
    pts, xs, ys, zs = [], [], [], []
    for x, y in spots:
        got = pile.drop(x, y, rng.uniform(0, k.TAU), length, width, width * 0.88, sink=sink, relax=relax)
        if got:
            for box, item in zip((pts, xs, ys, zs), got):
                box.append(item)
    return np.array(pts), k.basis_euler(np.array(xs), np.array(ys), np.array(zs))


def bean_material(dark=False):
    s = k.Shader("bean")
    tint = s.random()
    stops = [(0.0, (0.048, 0.0135, 0.006)), (0.5, (0.085, 0.026, 0.0105)), (1.0, (0.145, 0.052, 0.021))]
    if dark:
        stops = [(0.0, (0.012, 0.005, 0.005)), (0.7, (0.028, 0.01, 0.009)), (1.0, (0.06, 0.024, 0.02))]
    color = s.ramp(tint, stops)
    stripes = s.noise(26, 5, 0.6, 1.2, vector=s.stretch((0.5, 1.6, 1)))
    color = s.mix(s.step(stripes, 0.45, 0.7, 0, 0.45), color, s.hsv(color, v=0.55))
    color = s.mix(s.mul(s.attr("hilum"), 0.7), color, (0.42, 0.3, 0.18) if not dark else (0.2, 0.17, 0.15))
    # Thickened broth dries on the skin in patches.
    film = s.step(s.noise(17, 6, 0.65), 0.45, 0.62)
    color = s.mix(s.mul(film, 0.6), color, (0.058, 0.0185, 0.0075) if not dark else (0.03, 0.011, 0.009))
    wrinkle = s.noise(75, 3, 0.5, 0.8)
    s.set(Base_Color=color, Roughness=s.step(s.noise(40, 3), 0.3, 0.7, 0.24, 0.42), Normal=s.bump(wrinkle, 0.12, 0.003),
          Coat_Weight=s.step(film, 0, 1, 0.55, 0.15), Coat_Roughness=0.12)
    s.scatter(0.3, (1.0, 0.45, 0.2), 0.012)
    return s.mat


def beans(collection, material, seed=5, variants=6):
    rng = np.random.default_rng(seed)
    v0, f = k.cube_sphere(12)
    out = []
    for i in range(variants):
        length, width, thick = rng.uniform(0.098, 0.12), rng.uniform(0.062, 0.072), rng.uniform(0.05, 0.058)
        x, y, z = v0.T
        # Kidney: pinched on the hilum side, fuller on the back.
        pinch = np.exp(-(x / 0.42) ** 2) * k.smoothstep(-0.1, -1, y)
        P = np.stack([x * length / 2 * (1 + 0.05 * y), (y * (1 - 0.24 * pinch) + 0.1 * x * x) * width / 2, z * thick / 2], 1)
        P *= 1 + 0.045 * k.fbm(v0 * 1.7 + i * 5, 2, seed=i)[:, None]
        hilum = np.exp(-((x / 0.16) ** 2 + (z / 0.13) ** 2)) * (y < 0)
        out.append(k.mesh_object(collection, "bean", P, f, material, {"hilum": hilum}))
    return out


def sheet(collection, name, pile, z, inside, material, attrs=None, parent=None):
    """Height field mesh over the cells of `pile` where `inside` holds."""
    n = pile.n
    quads = k.grid_faces(n, n)
    keep = inside.ravel()[quads].all(1)
    quads = quads[keep]
    used, new = np.unique(quads, return_inverse=True)
    P = np.stack([pile.x, pile.y, z], -1).reshape(-1, 3)[used]
    attrs = {key: v.ravel()[used] for key, v in (attrs or {}).items()}
    return k.mesh_object(collection, name, P, new.reshape(-1, 4), material, attrs, parent=parent)


def outline(size, turn=0.0, wobble=0.12, rough=0.03, seed=0, n=640):
    """Closed curve of a spill: radius for each of `n` angles, from an ellipse with noise."""
    a = np.linspace(0, k.TAU, n, endpoint=False)
    c, s = np.cos(a - turn) / size[0], np.sin(a - turn) / size[1]
    ring = np.stack([np.cos(a), np.sin(a), a * 0 + seed * 1.37], 1)
    return a, (1 + wobble * k.fbm(ring * 1.3, 3, seed=seed) + rough * k.fbm(ring * 7, 3, seed=seed + 1)) / np.hypot(c, s)


def disc(center, edge, rings, power=0.8):
    """Points of a polar grid that fills an outline, finer towards the rim. Also the share of the radius."""
    a, r = edge
    q = np.linspace(0, 1, rings) ** power
    Q = np.broadcast_to(q, (len(a), rings))
    x = center[0] + np.cos(a)[:, None] * r[:, None] * q
    y = center[1] + np.sin(a)[:, None] * r[:, None] * q
    return x, y, Q


def inside_share(pile, center, edge):
    """For each cell of the pile, its distance from the centre as a share of the outline radius."""
    a, r = edge
    dx, dy = pile.x - center[0], pile.y - center[1]
    g = np.mod(np.arctan2(dy, dx), k.TAU)
    return np.hypot(dx, dy) / np.interp(g, np.append(a, k.TAU), np.append(r, r[0]))


def sample(pile, field, x, y):
    i, j = (x - pile.cx + pile.half) / pile.cell, (y - pile.cy + pile.half) / pile.cell
    return map_coordinates(field, [i.ravel(), j.ravel()], order=1, mode="nearest").reshape(np.shape(x))


def broth(collection, name, pile, center, edge, depth, material, parent=None, wet=0.012, cling=0.006, rings=230):
    """Liquid with a rounded edge that climbs what it touches. Raises the pile."""
    q = inside_share(pile, center, edge)
    level = pile.ground + depth * np.sqrt(np.maximum(1 - np.minimum(q, 1) ** 5, 0))
    body = gaussian_filter(pile.h, wet / pile.cell)
    climbed = np.maximum(level, np.minimum(body - cling, level + 0.05))
    climbed = gaussian_filter(np.where(q < 1, climbed, pile.ground), 0.7)
    x, y, Q = disc(center, edge, rings, 0.75)
    ground = sample(pile, pile.ground, x, y)
    z = ground + (sample(pile, climbed, x, y) - ground) * np.sqrt(np.maximum(1 - Q ** 14, 0)) - 0.002 * (Q == 1)
    ob = k.mesh_object(collection, name, np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(len(edge[0]), rings, close_u=True),
                       material, {"depth": (z - ground).ravel()}, parent=parent)
    pile.h = np.where(q < 0.98, np.maximum(pile.h, climbed), pile.h)
    return ob


def broth_material(name, thin, mid, deep, depth=0.05, rough=0.09, specks=None):
    s = k.Shader(name)
    d = s.math("DIVIDE", s.attr("depth"), depth)
    cloud = s.noise(14, 6, 0.65, 0.8)
    d = s.add(d, s.math("MULTIPLY_ADD", cloud, 0.9, -0.45))
    color = s.ramp(d, [(0.05, thin), (0.4, mid), (1.0, deep)])
    starch = s.noise(120, 4, 0.7)
    color = s.mix(s.step(starch, 0.5, 0.72, 0, 0.5), color, thin)
    if specks:
        dots = s.voronoi(30, s.warp(0.01, 50))
        pick = s.node("SeparateColor", {0: s.voronoi(30, s.warp(0.01, 50), out="Color")}).outputs[0]
        color = s.mix(s.mul(s.step(dots, 0.2, 0.12), s.step(pick, 0.8, 0.85)), color, specks)
    s.set(Base_Color=color, Roughness=s.step(cloud, 0.3, 0.7, rough, rough + 0.12), Specular_IOR_Level=0.5,
          Normal=s.bump(s.add(s.noise(30, 4), s.mul(starch, 0.3)), 0.12, 0.006))
    s.scatter(0.5, (1.0, 0.45, 0.18), 0.02)
    return s.mat


def crumb_material(dark, light):
    s = k.Shader("crumbs")
    fine = s.noise(150, 4, 0.7)
    s.set(Base_Color=s.hsv(s.mix(s.random(), dark, light), v=s.step(fine, 0.3, 0.7, 0.65, 1.1)), Roughness=0.85, Normal=s.bump(fine, 0.5, 0.004))
    return s.mat


def crumb_objects(collection, material, seed=0, variants=6, flake=0.35, size=0.02):
    """Broken bits. `flake` is the share of flat shards."""
    rng = np.random.default_rng(seed)
    v0, f = k.cube_sphere(5)
    out = []
    for i in range(variants):
        P = v0 * (1 + 0.55 * k.fbm(v0 * 1.6 + i * 9 + seed, 3, seed=i)[:, None])
        P *= rng.uniform(0.6, 1.2, 3)
        if i < variants * flake:
            P[:, 2] = P[:, 2] * 0.18 + 0.2 * (P[:, 0] ** 2)
            P[:, 0] *= 1.5
        out.append(k.mesh_object(collection, "crumb", P * size, f, material))
    return out


def air_pockets(flat, low, high, sizes, rng, seed=0, stretch=1.25):
    """Bubbles of baked dough seen on a cut face: 0 on the crumb, up to 1.6 in the deepest holes.

    `flat` holds (n, 3) points on the plane; each entry of `sizes` is (cell, depth, density).
    """
    pore = np.zeros(len(flat))
    bent = flat + 0.012 * np.stack([k.fbm(flat * 30 + 5 * j, 3, seed=seed + j) for j in range(3)], 1) * (1, 1, 0)
    for size, depth, share in sizes:
        n = int((high[0] - low[0]) * (high[1] - low[1]) / size ** 2 * share)
        cells = np.stack([rng.uniform(low[0], high[0], n), rng.uniform(low[1], high[1], n), np.zeros(n)], 1)
        radius = size * (0.12 + 0.4 * rng.random(n) ** 2.2)
        d, _, i = k.worley(bent * (1, stretch, 1), cells * (1, stretch, 1))
        pore = np.maximum(pore, depth * np.sqrt(np.maximum(1 - (d / radius[i]) ** 2, 0)) * radius[i] / 0.012)
    return np.clip(pore, 0, 1.6)
