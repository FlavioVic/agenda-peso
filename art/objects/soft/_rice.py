"""Cooked white rice: long grains, a little sticky, heaped with a spoon."""

import numpy as np

from . import _food as food
from . import _kit as k

# Full size of an average grain, in units: 8 mm by 2.6 mm.
LENGTH, WIDTH = 0.080, 0.0255


def material():
    s = k.Shader("rice")
    cloudy = s.step(s.noise(30, 3, 0.55, vector=s.stretch((0.4, 1, 1))), 0.32, 0.68)
    color = s.ramp(s.random(), [(0.0, (0.83, 0.69, 0.46)), (0.3, (0.885, 0.785, 0.585)), (1.0, (0.92, 0.84, 0.665))])
    # The middle is chalky, the tips take the light: that is what a cooked grain does and a raw one does not.
    color = s.mix(s.mul(s.attr("tip"), 0.5), color, (0.87, 0.77, 0.58))
    color = s.hsv(color, v=s.math("MULTIPLY_ADD", cloudy, 0.07, 0.95))
    wet = s.step(s.noise(42, 3), 0.40, 0.62)
    s.set(
        Base_Color=color,
        Roughness=s.math("MULTIPLY_ADD", wet, -0.20, 0.42),
        Specular_IOR_Level=0.42,
        Coat_Weight=s.math("MULTIPLY_ADD", wet, 0.6, 0.4),
        Coat_Roughness=0.16,
        Normal=s.bump(s.noise(95, 3), 0.10, 0.002),
    )
    s.scatter(0.45, (1.0, 0.93, 0.80), 0.014)
    through = s.node("BsdfTranslucent", {"Color": (1.0, 0.94, 0.82)}).outputs[0]
    share = s.math("MULTIPLY_ADD", s.attr("tip"), 0.10, 0.10)
    s.plug(s.output.inputs[0], s.node("MixShader", {0: share, 1: s.bsdf.outputs[0], 2: through}).outputs[0])
    # White grains light each other up; two bounces are not enough for that.
    return s.soften_shadow(0.45)


def grains(collection, mat, seed=1, variants=14, rings=18, sides=12):
    """Prototypes along X. The last quarter are broken."""
    rng = np.random.default_rng(seed)
    out = []
    t = np.sin(np.linspace(-np.pi / 2, np.pi / 2, rings))
    a = np.linspace(0, k.TAU, sides, endpoint=False)
    T, A = np.meshgrid(t, a, indexing="ij")
    for i in range(variants):
        broken = i >= variants * 0.75
        length = LENGTH * (rng.uniform(0.42, 0.68) if broken else rng.uniform(0.88, 1.14))
        width = WIDTH * rng.uniform(0.90, 1.08)
        # One end is a little sharper than the other; a broken grain is blunt on one side.
        ends = np.where(T < 0, rng.uniform(3.6, 5.0), 8.0 if broken else rng.uniform(3.0, 4.2))
        r = np.maximum(1 - np.abs(T) ** ends, 0) ** 0.56
        swell = 1 + 0.10 * np.sin(T * rng.uniform(1.5, 3) + rng.uniform(0, 6))
        groove = 1 - 0.07 * np.exp(-(((np.mod(A - rng.uniform(0, 6), np.pi) - np.pi / 2) / 0.35) ** 2))
        r = r * swell * groove * width / 2
        x = T * length / 2
        # Nearly straight: a bent grain, alone on the plate, reads as a grub.
        bow = rng.uniform(-0.055, 0.06) * length
        P = np.stack(
            [x, r * np.cos(A) + bow * (1 - T**2), r * np.sin(A) * rng.uniform(0.80, 0.95) + 0.3 * bow * T**2], -1
        ).reshape(-1, 3)
        P += 0.0012 * np.stack([k.perlin(P * 95 + 9 * j, seed + i + j) for j in range(3)], 1)
        tip = k.smoothstep(0.45, 1.0, np.abs(T)).ravel()
        out.append(k.mesh_object(collection, "grain", P, k.grid_faces(rings, sides, close_v=True), mat, {"tip": tip}))
    return out


def spread(pile, spots, seed=0, sink=0.6, stand=0.34):
    """Rest a grain at every (x, y) of `spots`. `stand` is how much they stick out of the heap, in radians."""
    rng = np.random.default_rng(seed)
    at, xs, ys, zs = [], [], [], []
    for x, y in spots:
        got = pile.drop(x, y, rng.uniform(0, k.TAU), LENGTH, WIDTH, WIDTH * 0.9, sink=sink, relax=1)
        if got:
            for box, item in zip((at, xs, ys, zs), got):
                box.append(item)
    at, xs, ys, zs = (np.array(v) for v in (at, xs, ys, zs))
    pitch = np.abs(rng.normal(0, stand, len(at))) * rng.choice([-1, 1], len(at))
    pitch = pitch[:, None]
    lifted = xs * np.cos(pitch) + zs * np.sin(pitch), zs * np.cos(pitch) - xs * np.sin(pitch)
    at[:, 2] += 0.22 * LENGTH * np.abs(np.sin(pitch[:, 0]))
    return at, k.basis_euler(lifted[0], ys, lifted[1])


def heap(collection, pile, center, size, height, turn=0.0, density=95, seed=4, parent=None):
    """A spoonful pressed on the plate: a hidden bed, then loose grains over it, lumpy and a little open at the foot."""
    rng = np.random.default_rng(seed)
    c, s = np.cos(turn), np.sin(turn)
    dx, dy = pile.x - center[0], pile.y - center[1]
    u, v = (dx * c + dy * s) / size[0], (-dx * s + dy * c) / size[1]
    flat = np.stack([pile.x, pile.y, pile.x * 0 + seed], -1).reshape(-1, 3)
    far = np.hypot(u, v) * (1 + 0.20 * k.fbm(flat * 2.6, 3, seed=seed).reshape(u.shape))
    lumps = 0.55 * k.fbm(flat * 5, 2, seed=seed + 1) + 0.45 * k.fbm(flat * 11, 2, seed=seed + 2)
    dome = np.maximum(1 - far**2, 0) ** 0.8
    bed = height * dome * (1 + lumps.reshape(u.shape) * dome)
    mat = material()
    food.sheet(
        collection, "rice.bed", pile, pile.ground + bed - 0.012, bed > 0.05, mat, {"tip": np.zeros_like(bed)}, parent
    )
    pile.h = np.maximum(pile.h, pile.ground + np.maximum(bed - 0.014, 0))
    spots = []
    wanted = int(density * 100 * np.pi * size[0] * size[1])
    while len(spots) < wanted:
        x, y = rng.uniform(-1.15, 1.15, 2)
        x, y = center[0] + x * size[0] * c - y * size[1] * s, center[1] + x * size[0] * s + y * size[1] * c
        i, j = pile.cells(x, y)
        if far[i, j] < 1 or rng.random() < 0.05 * k.smoothstep(1.08, 1.0, far[i, j]):
            spots.append((x, y))
    at, turns = spread(pile, spots, seed)
    return k.instance(
        collection,
        "rice",
        grains(collection, mat, seed),
        at,
        turns,
        rng.uniform(0.92, 1.06, len(at)),
        parent=parent,
        seed=seed,
    )
