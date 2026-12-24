"""Milky coffee with foam against the cup, and a French roll with its crust torn open.

`coffee` has its origin on the surface of the liquid; `bread` where it touches the table.
"""
import math

import numpy as np
from scipy.spatial import cKDTree

from . import _food as food
from . import _kit as k


# ---------------------------------------------------------------- coffee

def _coffee_material():
    s = k.Shader("coffee")
    foam, wall = s.attr("foam"), s.attr("wall")
    swirl = s.noise(5.5, 5, 0.55, 1.6)
    fine = s.noise(38, 5, 0.6, 0.8)
    color = s.ramp(s.add(swirl, s.math("MULTIPLY_ADD", fine, 0.2, -0.1)), [(0.3, (0.13, 0.057, 0.024)), (0.55, (0.175, 0.083, 0.037)), (0.75, (0.25, 0.13, 0.064))])
    color = s.mix(foam, color, (0.44, 0.285, 0.17))
    color = s.mix(s.mul(wall, 0.75), color, (0.62, 0.49, 0.36))
    s.set(Base_Color=color, Roughness=s.add(0.055, s.mul(foam, 0.32)), Specular_IOR_Level=0.45,
          Normal=s.bump(s.mul(fine, foam), 0.2, 0.004))
    s.scatter(0.55, (1.0, 0.6, 0.35), 0.02)
    return s.mat


def coffee(collection, radius=0.388, seed=3, bubbles=900, parent=None):
    """Liquid disc of `radius` units (inner radius of the cup at the fill line)."""
    rng = np.random.default_rng(seed)
    n, rings = 900, 330
    a = np.linspace(0, k.TAU, n, endpoint=False)
    x, y, Q = food.disc((0, 0), (a, np.full(n, radius)), rings, 0.6)
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(x.shape)
    ring = k.fbm(np.stack([np.cos(a), np.sin(a), a * 0], 1) * 1.4, 3, seed=seed)[:, None]
    # Bubbles gather on the side the spoon left them, thin out, and a few drift inside.
    band = np.clip(0.055 + 0.13 * ring, 0.008, 0.2)
    g = rng.uniform(0, k.TAU, bubbles * 4)
    local = np.interp(g, a, band[:, 0], period=k.TAU)
    r = radius - 0.002 - np.abs(rng.normal(0, 1, len(g))) * local * 0.75
    loose = rng.random(len(g)) < 0.012
    r[loose] = radius * rng.random(loose.sum()) ** 0.5
    size = 0.0035 + 0.02 * rng.random(len(g)) ** 5 + 0.004 * rng.random(len(g))
    size *= np.where(loose, 0.55, 1)
    r = np.minimum(np.abs(r), radius - size)
    spots = np.stack([r * np.cos(g), r * np.sin(g)], 1)
    kept = np.zeros((0, 3))
    for p, br in zip(spots, size):
        if len(kept) == bubbles:
            break
        if not ((kept[:, :2] - p) ** 2 < (0.86 * (br + kept[:, 2:])) ** 2).all(1).any():
            kept = np.vstack([kept, [*p, br]])
    dist, near = cKDTree(kept[:, :2]).query(np.stack([x.ravel(), y.ravel()], 1), k=6)
    br = kept[near, 2]
    d = dist / br
    height = (np.sqrt(np.maximum(1 - d ** 2, 0)) * br * 0.62).max(1).reshape(x.shape)
    wall = np.exp(-((d - 0.95) / 0.16) ** 2).max(1).reshape(x.shape)
    froth = k.smoothstep(1.5, 0.35, (radius - radius * Q) / np.maximum(band, 0.01)) * np.clip(0.75 + 0.8 * noise(9, 2), 0, 1)
    islands = k.smoothstep(0.2, 0.55, noise(4.2, 5) + 0.35 * noise(15, 6)) * 0.6
    foam = np.clip(np.maximum(froth, islands), 0, 1)
    climb = 0.016 * np.exp(-(radius * (1 - Q)) / 0.014)
    z = climb + height + 0.003 * foam + 0.0008 * noise(3, 9)
    return k.mesh_object(collection, "coffee", np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(n, rings, close_u=True), _coffee_material(),
                         {"foam": foam.ravel(), "wall": np.clip(wall, 0, 1).ravel()}, parent=parent)


# ---------------------------------------------------------------- bread

def _crust_material():
    s = k.Shader("crust")
    bake, torn = s.attr("bake"), s.attr("torn")
    broad = s.noise(6, 7, 0.68)
    fine = s.noise(60, 6, 0.7)
    t = s.add(bake, s.math("MULTIPLY_ADD", broad, 1.5, -0.75))
    t = s.add(t, s.math("MULTIPLY_ADD", fine, 0.5, -0.25))
    crust = s.ramp(t, [(0.0, (0.62, 0.41, 0.18)), (0.35, (0.53, 0.29, 0.092)), (0.62, (0.38, 0.165, 0.04)), (0.85, (0.19, 0.064, 0.015)), (1.0, (0.06, 0.02, 0.008))])
    # Hairline cracks from cooling, only where the crust is thinnest.
    edge = s.voronoi(30, s.warp(0.03, 18), feature="DISTANCE_TO_EDGE")
    crack = s.mul(s.step(edge, 0.05, 0.0), s.step(s.noise(7, 3), 0.55, 0.7))
    crust = s.mix(s.mul(crack, 0.28), crust, (0.62, 0.42, 0.2))
    fibre = s.noise(20, 7, 0.7, 0.7, vector=s.stretch((1.6, 0.55, 1)))
    crumb = s.ramp(s.add(s.mul(fibre, 0.9), s.math("MULTIPLY_ADD", bake, 0.5, -0.12)), [(0.25, (0.66, 0.47, 0.23)), (0.5, (0.56, 0.32, 0.11)), (0.75, (0.36, 0.15, 0.035)), (1.0, (0.16, 0.05, 0.012))])
    color = s.mix(torn, crust, crumb)
    rough = s.mix(torn, s.step(s.noise(11, 6, 0.6), 0.35, 0.65, 0.34, 0.58), (0.78,) * 3)
    rough = s.mix(s.step(bake, 0.45, 0.8), rough, (0.72,) * 3)
    pits = s.step(s.noise(34, 3, 0.5), 0.3, 0.42)
    height = s.add(s.add(s.mul(fine, 0.3), s.mul(pits, 0.5)), s.add(s.mul(torn, s.mul(fibre, 1.6)), s.mul(crack, -0.25)))
    s.set(Base_Color=color, Roughness=rough, Normal=s.bump(height, 0.35, 0.008), Specular_IOR_Level=s.step(bake, 0.45, 0.8, 0.45, 0.15))
    s.scatter(s.mul(torn, 0.3), (1.0, 0.7, 0.42), 0.006)
    return s.mat


def bread(collection, length=1.36, seed=8, flakes=70, cut=0.0, parent=None):
    """French roll along X with one lengthwise slash whose lip ("pestana") lifts and browns.

    `cut` leaves only what is above that height, as the top half of a roll cut open.
    """
    rng = np.random.default_rng(seed)
    root = parent or k.empty(collection, "bread")
    nu, nv = 520, 560
    u = np.sin(np.linspace(-math.pi / 2, math.pi / 2, nu) * 0.999)
    v = np.linspace(-math.radians(42), math.pi + math.radians(42), nv)
    U, V = np.meshgrid(u, v, indexing="ij")
    flat = np.stack([U * 0.7, np.cos(V) * 0.35, np.sin(V) * 0.35 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(U.shape)
    girth = np.maximum(1 - np.abs(U) ** 2.9, 0) ** 0.58 * (1 + 0.05 * U)
    R = 0.345 * girth * (1 + 0.06 * noise(1.8, 0) + 0.018 * noise(6, 1))

    # Signed distance across the slash, 0 at the lip, positive over the torn crumb.
    path = math.pi / 2 - 0.32 - 0.16 * U + 0.05 * np.sin(U * 5) + 0.11 * noise(3.4, 2) + 0.05 * noise(14, 3)
    across = (V - path) * 0.36
    span = np.clip(1 - (np.abs(U + 0.03) / 0.8) ** 2.4, 0, 1)
    width = 0.31 * span ** 0.75 * (1 + 0.25 * noise(3, 4)) + 1e-4
    q = across / width
    open_ = k.smoothstep(0.0, 0.012, across) * k.smoothstep(1.05, 0.88, q + 0.12 * noise(12, 5)) * (span > 0)
    hollow = -0.05 * span * np.exp(-np.maximum(q, 0) * 3.2) * open_ + 0.02 * span * np.sin(np.clip(q, 0, 1) * math.pi) * open_
    lip = 0.05 * span ** 0.7 * np.exp(-(np.maximum(-across, 0) / 0.055) ** 1.3) * (across <= 0.004) * (1 + 0.7 * noise(7, 6))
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
    bake = 0.3 + 0.32 * k.smoothstep(0.0, 0.5, zz) + 0.3 * k.smoothstep(0.72, 1.0, np.abs(U)) + 0.3 * np.clip(lip / 0.05, 0, 1.2) ** 1.8 * (1 + 0.8 * noise(6, 13)) + 0.25 * noise(2.4, 11)
    bake = np.where(open_ > 0.5, 0.12 + 0.55 * k.smoothstep(0.4, 1.0, q) + 14 * np.maximum(tear, 0), bake)
    zz = np.maximum(zz - cut, 0)
    k.mesh_object(collection, "bread.crust", np.stack([x, yy, zz], -1).reshape(-1, 3), k.grid_faces(nu, nv), _crust_material(),
                  {"bake": np.clip(bake, 0, 1).ravel(), "torn": np.clip(open_, 0, 1).ravel()}, parent=root)

    g = rng.uniform(0, k.TAU, flakes)
    d = np.abs(rng.normal(0, 1, flakes)) * 0.12
    pts = np.stack([np.cos(g) * (0.52 + d * 1.6) + rng.normal(0, 0.1, flakes), np.sin(g) * (0.33 + d), np.full(flakes, 0.007)], 1)
    crumbs = food.crumb_objects(collection, food.crumb_material((0.3, 0.12, 0.028), (0.62, 0.38, 0.15)), seed, flake=0.55, size=0.022)
    k.instance(collection, "bread.crumbs", crumbs, pts, np.stack([rng.normal(0, 0.25, flakes), rng.normal(0, 0.25, flakes), rng.uniform(0, k.TAU, flakes)], 1),
               0.22 + 0.9 * rng.random(flakes) ** 2.5, parent=root, seed=seed)
    return root


def build(collection, cup_radius=0.388, fill=0.565, apart=1.5):
    """Both together: coffee at the origin, `fill` above it, and the roll to the left."""
    root = k.empty(collection, "coffee_bread")
    liquid = coffee(collection, cup_radius, parent=root)
    liquid.location.z = fill
    roll = bread(collection)
    roll.parent = root
    roll.location = (-apart, -0.25, 0)
    roll.rotation_euler.z = math.radians(38)
    return root
