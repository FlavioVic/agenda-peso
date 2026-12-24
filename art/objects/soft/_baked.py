"""What baked dough leaves around and inside: crumbs, flakes of crust and air pockets."""

import numpy as np

from . import _kit as k


def _crumb_material(dark, light):
    s = k.Shader("crumbs")
    fine = s.noise(150, 4, 0.7)
    s.set(
        Base_Color=s.hsv(s.mix(s.random(), dark, light), v=s.step(fine, 0.3, 0.7, 0.65, 1.1)),
        Roughness=0.8,
        Normal=s.bump(fine, 0.5, 0.004),
    )
    return s.mat


def _flake(rng, seed):
    """A shard of crust: thin, curved, with a ragged outline."""
    a = np.linspace(0, k.TAU, 28, endpoint=False)
    q = np.linspace(0, 1, 7)
    ring = np.stack([np.cos(a), np.sin(a), a * 0 + seed], 1)
    edge = 1 + 0.55 * k.fbm(ring * 1.5, 2, seed=seed) + 0.12 * k.fbm(ring * 4, 2, seed=seed + 1)
    x, y = np.outer(q, np.cos(a) * edge) * 1.35, np.outer(q, np.sin(a) * edge) * rng.uniform(0.5, 0.9)
    bow = rng.uniform(0.15, 0.4) * x**2 + 0.12 * k.fbm(
        np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3) * 2, 2, seed=seed
    ).reshape(x.shape)
    top = np.stack([x, y, bow + 0.11], -1)
    low = np.stack([x, y, bow], -1)
    grid = k.grid_faces(7, 28, close_v=True, flip=True)
    rim = np.arange(28) + 6 * 28
    after = np.roll(rim, -1)
    wall = np.stack([rim, rim + 7 * 28, after + 7 * 28, after], 1)
    return np.concatenate([top.reshape(-1, 3), low.reshape(-1, 3)]), np.concatenate(
        [grid, grid[:, ::-1] + 7 * 28, wall]
    )


def _bit(rng, seed):
    """A torn bit of crumb: lumpy, with hollows, never a pebble."""
    v, f = k.cube_sphere(7)
    rough = 1 + 0.75 * k.fbm(v * 1.7 + seed * 9, 3, seed=seed) - 0.30 * np.abs(k.fbm(v * 3.4 + seed, 2, seed=seed + 5))
    return v * rough[:, None] * rng.uniform(0.6, 1.15, 3) * (1, 1, 0.75), f


def crumbs(collection, name, spots, colors, size, seed=0, flake=0.35, level=0.0, parent=None):
    """Crumbs at `spots` ((n, 2) or (n, 3)): a few you notice, and dust. `flake` is the share of thin shards, `size` the largest in units."""
    rng = np.random.default_rng(seed)
    material = _crumb_material(*colors)
    kinds, shards = 8, round(8 * flake)
    shapes = [_flake(rng, seed + i) if i < shards else _bit(rng, seed + i) for i in range(kinds)]
    copies = [k.mesh_object(collection, "crumb", v * size / 2, f, material) for v, f in shapes]
    n = len(spots)
    scale = 0.10 + 0.90 * rng.random(n) ** 5
    at = np.column_stack(
        [spots[:, 0], spots[:, 1], (spots[:, 2] if spots.shape[1] > 2 else level) + 0.2 * size * scale]
    )
    turn = np.stack([rng.normal(0, 0.22, n), rng.normal(0, 0.22, n), rng.uniform(0, k.TAU, n)], 1)
    return k.instance(collection, name, copies, at, turn, scale, parent=parent, seed=seed)


def air_pockets(flat, low, high, sizes, rng, seed=0, stretch=1.25):
    """Bubbles of baked dough seen on a cut face: 0 on the crumb, up to 1.6 in the deepest holes.

    `flat` holds (n, 3) points on the plane; each entry of `sizes` is (cell, depth, density).
    """
    pore = np.zeros(len(flat))
    bent = flat + 0.012 * np.stack([k.fbm(flat * 30 + 5 * j, 3, seed=seed + j) for j in range(3)], 1) * (1, 1, 0)
    for size, depth, share in sizes:
        n = int((high[0] - low[0]) * (high[1] - low[1]) / size**2 * share)
        cells = np.stack([rng.uniform(low[0], high[0], n), rng.uniform(low[1], high[1], n), np.zeros(n)], 1)
        radius = size * (0.12 + 0.4 * rng.random(n) ** 2.2)
        d, _, i = k.worley(bent * (1, stretch, 1), cells * (1, stretch, 1))
        pore = np.maximum(pore, depth * np.sqrt(np.maximum(1 - (d / radius[i]) ** 2, 0)) * radius[i] / 0.012)
    return np.clip(pore, 0, 1.6)
