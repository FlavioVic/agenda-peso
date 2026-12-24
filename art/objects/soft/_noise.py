"""Numpy noise and curves."""

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

TAU = 2 * np.pi


def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


def perlin(p, seed=0):
    """Gradient noise in about [-1, 1] for an (n, 3) array."""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
                a = (h & 0xFFFF) / 65536 * TAU
                z = ((h >> 16) & 0xFFFF) / 32768 - 1
                r = np.sqrt(np.maximum(0, 1 - z * z))
                g = r * np.cos(a) * (f[:, 0] - dx) + r * np.sin(a) * (f[:, 1] - dy) + z * (f[:, 2] - dz)
                w = (
                    (u[:, 0] if dx else 1 - u[:, 0])
                    * (u[:, 1] if dy else 1 - u[:, 1])
                    * (u[:, 2] if dz else 1 - u[:, 2])
                )
                out = out + w * g
    return out * 1.6


def fbm(p, octaves=4, gain=0.5, lacunarity=2.03, seed=0):
    p = np.asarray(p, np.float64)
    out, amp, total = 0.0, 1.0, 0.0
    for o in range(octaves):
        out = out + amp * perlin(p, seed + o * 17)
        total += amp
        amp *= gain
        p = p * lacunarity + 11.3
    return out / total


def worley(p, cells):
    """Distance to the nearest and second nearest of `cells` ((m, 3) array), and the index of the nearest."""
    d, i = cKDTree(cells).query(p, k=2)
    return d[:, 0], d[:, 1], i[:, 0]


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, x):
    """Monotone-ish smooth interpolation through (x, y) pairs."""
    px, py = zip(*points)
    return PchipInterpolator(px, py)(x)
