"""Collard greens cut as thin as thread and turned once in the pan, with a few chips of garlic."""

import math

import numpy as np
from scipy.ndimage import gaussian_filter

from . import _kit as k

# Points along a strip, and across it as a share of half its width.
ALONG = 72
ACROSS = (-1, -0.5, 0, 0.5, 1)


def _leaf():
    s = k.Shader("greens")
    fine = s.noise(34, 6, 0.65, 0.8)
    strip = s.attr("strip")
    color = s.ramp(strip, [(0.0, (0.016, 0.041, 0.008)), (0.45, (0.030, 0.070, 0.011)), (0.85, (0.056, 0.106, 0.018)), (1.0, (0.105, 0.150, 0.036))])  # fmt: skip
    color = s.mix(s.step(fine, 0.45, 0.72, 0, 0.45), color, s.hsv(color, s=0.9, v=1.7))
    # The leaf is rolled and sliced across, so its veins cross the strip instead of running along it.
    color = s.mix(s.mul(s.attr("vein"), 0.62), color, (0.225, 0.270, 0.105))
    under = s.node("NewGeometry").outputs["Backfacing"]
    color = s.mix(s.mul(under, 0.4), color, (0.070, 0.112, 0.040))
    oil = s.step(s.add(s.noise(9, 3), s.mul(s.step(strip, 0.10, 0.02), 0.25)), 0.60, 0.70)
    s.set(
        Base_Color=color,
        Roughness=s.math("MULTIPLY_ADD", oil, -0.32, 0.66),
        Specular_IOR_Level=0.35,
        Coat_Weight=s.mul(oil, 0.30),
        Coat_Roughness=0.18,
        Normal=s.bump(s.add(fine, s.mul(s.attr("vein"), 0.8)), 0.55, 0.006),
    )
    glow = s.node("BsdfTranslucent", {"Color": s.hsv(color, s=1.1, v=2.1)}).outputs[0]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: 0.30, 1: s.bsdf.outputs[0], 2: glow}).outputs[0])
    return s.soften_shadow(0.25)


def _soft(rng, sigma, lead=16):
    return gaussian_filter(rng.normal(0, 1, ALONG + 2 * lead), sigma)[lead:-lead]


def _strip(pile, x, y, heading, rng):
    """Centre line laid on the heap, then a ribbon that twists and ruffles around it."""
    length = 0.40 + 0.75 * rng.random() ** 1.3
    step = length / ALONG
    # Long loops with a tighter curl here and there.
    heading = heading + np.cumsum(_soft(rng, 7)) * rng.uniform(0.18, 0.55) + np.cumsum(_soft(rng, 2.5)) * 0.10
    px, py = np.cumsum(np.cos(heading)) * step, np.cumsum(np.sin(heading)) * step
    px, py = px + x - px.mean(), py + y - py.mean()
    e = pile.cell
    under = np.maximum.reduce([pile.height(px + a, py + b) for a, b in ((0, 0), (e, 0), (-e, 0), (0, e), (0, -e))])
    # A strip is limp: it follows the heap, bridging only the narrow gaps.
    z = np.maximum(gaussian_filter(under, 2.0) + np.maximum(_soft(rng, 4) * 0.04, -0.004), under * 0.985) + 0.003
    path = np.stack([px, py, z], 1)
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    side = np.cross(tan, [0, 0, 1.0])
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    up = np.cross(side, tan)
    twist = rng.normal(0, 0.55) + np.cumsum(_soft(rng, 4)) * 0.38
    cos, sin = np.cos(twist)[:, None], np.sin(twist)[:, None]
    across, lift = side * cos + up * sin, up * cos - side * sin
    ends = np.clip(np.minimum(np.arange(ALONG), np.arange(ALONG)[::-1]) / 1.2 + 0.6, 0, 1)
    half = rng.uniform(0.0050, 0.0105) * (1 + 0.3 * _soft(rng, 1.4)) * ends
    fold = rng.normal(0, 0.6)
    ruffle = [_soft(rng, 1.6) * 1.1 for _ in range(2)]
    rows = []
    for c in ACROSS:
        wave = ruffle[0] * max(-c, 0) ** 2 + ruffle[1] * max(c, 0) ** 2
        rows.append(path + across * (half * c)[:, None] + lift * (half * (fold * (abs(c) - 0.4) + wave))[:, None])
    verts = np.stack(rows, 1).reshape(-1, 3)
    verts[:, 2] = np.maximum(verts[:, 2], pile.height(verts[:, 0], verts[:, 1]) + 0.0008)
    return path, verts, length


def _veins(length, rng):
    """1 where a vein crosses the strip, slanted, every 6 to 14 mm."""
    at = np.linspace(0, length, ALONG)[:, None] + np.array(ACROSS) * 0.010 * rng.choice([-1, 1])
    vein = np.zeros_like(at)
    start = rng.uniform(0, 0.12)
    while start < length:
        vein = np.maximum(vein, np.exp(-(((at - start) / rng.uniform(0.006, 0.012)) ** 2)) * rng.uniform(0.4, 1))
        start += rng.uniform(0.06, 0.16)
    return vein.ravel()


def _garlic(collection, pile, center, size, rng, parent, count=16):
    s = k.Shader("garlic")
    toast = s.noise(16, 4, 0.6)
    s.set(
        Base_Color=s.ramp(toast, [(0.3, (0.66, 0.47, 0.19)), (0.55, (0.52, 0.27, 0.060)), (0.75, (0.27, 0.10, 0.018))]),
        Roughness=0.38,
        Coat_Weight=0.3,
        Normal=s.bump(s.noise(50, 4), 0.3, 0.004),
    )
    s.scatter(0.4, (1.0, 0.7, 0.3), 0.012)
    v, f = k.cube_sphere(7)
    chips = []
    for i in range(6):
        # A chopped chip: flat faces, blunt corners.
        P = np.sign(v) * np.abs(v) ** 0.62 * rng.uniform((0.013, 0.009, 0.005), (0.022, 0.016, 0.009))
        chips.append(
            k.mesh_object(collection, "chip", P * (1 + 0.5 * k.fbm(v * 1.5 + 4 * i, 2, seed=i)[:, None]), f, s.mat)
        )
    turn, q = rng.uniform(0, k.TAU, count), rng.random(count) ** 0.6 * 0.95
    x, y = center[0] + size[0] * q * np.cos(turn), center[1] + size[1] * q * np.sin(turn)
    tilt = np.stack([rng.normal(0, 0.4, count), rng.normal(0, 0.4, count), rng.uniform(0, k.TAU, count)], 1)
    k.instance(collection, "greens.garlic", chips, np.stack([x, y, pile.height(x, y) + 0.004], 1), tilt, parent=parent)


def heap(collection, pile, center, size, count=800, seed=7, parent=None):
    rng = np.random.default_rng(seed)
    parts, tone, vein = [], [], []
    while len(parts) < count:
        g, q = rng.uniform(0, k.TAU), rng.random() ** 0.55
        x, y = center[0] + size[0] * q * math.cos(g), center[1] + size[1] * q * math.sin(g)
        # Strips cut from the same roll stay together in loose bundles; at the edge the fork has tucked them in.
        bundle = 2.6 * k.perlin(np.array([[x * 3.4, y * 3.4, seed + rng.normal(0, 0.15)]]), 3)[0] + 0.3
        if q > 0.7:
            bundle = math.atan2(size[1] * math.cos(g), -size[0] * math.sin(g))
        path, verts, length = _strip(pile, x, y, bundle + rng.normal(0, 0.5) + rng.choice([0, math.pi]), rng)
        away = np.hypot((path[:, 0] - center[0]) / size[0], (path[:, 1] - center[1]) / size[1])
        if (away > 1.02).mean() > 0.06 or away.max() > 1.22:
            continue
        parts.append((verts, k.grid_faces(ALONG, len(ACROSS))))
        tone.append(np.full(len(verts), rng.random()))
        vein.append(_veins(length, rng))
        i, j = pile.cells(path[:, 0], path[:, 1])
        np.maximum.at(pile.h, (i, j), path[:, 2] + 0.0012)
    verts, faces = k.join(parts)
    attrs = {"strip": np.concatenate(tone), "vein": np.concatenate(vein)}
    k.mesh_object(collection, "greens", verts, faces, _leaf(), attrs, parent=parent)
    _garlic(collection, pile, center, size, rng, parent)
