"""Half a papaya, cut side up, with wet seeds. Stem end towards +X, origin at the contact with the table."""
import math

import numpy as np

from . import _food as food
from . import _kit as k

LENGTH, WIDTH, TALL = 1.5, 0.86, 0.43


def _flesh_material():
    s = k.Shader("papaya.flesh")
    f = s.attr("flesh")
    blotch = s.noise(9, 5, 0.6)
    streak = s.noise(1, 5, 0.6, vector=s.node("CombineXYZ", {0: s.mul(s.attr("around"), 46), 1: s.mul(f, 3.2), 2: 0.0}).outputs[0])
    t = s.add(f, s.math("MULTIPLY_ADD", blotch, 0.22, -0.11))
    t = s.add(t, s.math("MULTIPLY_ADD", streak, 0.16, -0.08))
    color = s.ramp(t, [(0.0, (0.46, 0.06, 0.01)), (0.35, (0.58, 0.115, 0.014)), (0.72, (0.66, 0.19, 0.02)), (0.9, (0.68, 0.3, 0.04)), (1.0, (0.6, 0.38, 0.07))])
    color = s.mix(s.mul(s.attr("cave"), s.step(s.noise(26, 6, 0.7, 0.8), 0.4, 0.64, 0.05, 0.9)), color, (0.74, 0.42, 0.2))
    skin = s.ramp(s.add(blotch, s.math("MULTIPLY_ADD", s.noise(3, 3), 0.8, -0.4)), [(0.3, (0.07, 0.11, 0.018)), (0.6, (0.42, 0.27, 0.03)), (0.8, (0.55, 0.26, 0.03))])
    color = s.mix(s.attr("skin"), color, skin)
    wet = s.step(s.noise(13, 5, 0.6), 0.38, 0.62)
    fine = s.noise(80, 5, 0.65)
    s.set(Base_Color=color, Roughness=s.mix(wet, (0.5,) * 3, (0.24,) * 3), Specular_IOR_Level=0.45, Coat_Weight=s.mul(wet, 0.6), Coat_Roughness=0.08,
          Normal=s.bump(s.add(s.mul(streak, 1.1), s.mul(fine, 0.5)), 0.22, 0.008))
    s.scatter(s.step(s.attr("skin"), 0, 1, 0.85, 0.2), (1.0, 0.36, 0.12), 0.05)
    return s.mat


def _seed_material():
    s = k.Shader("papaya.seed")
    tint = s.random()
    core = s.ramp(tint, [(0.0, (0.005, 0.006, 0.005)), (0.7, (0.012, 0.0125, 0.01)), (0.94, (0.03, 0.026, 0.018)), (1.0, (0.13, 0.095, 0.06))])
    # The clear sac around the seed catches light only at the rim.
    rim = s.node("LayerWeight", {"Blend": 0.32}).outputs["Facing"]
    color = s.mix(s.step(rim, 0.45, 1.0, 0, 0.4), core, (0.12, 0.085, 0.055))
    rough = s.noise(60, 4, 0.6)
    s.set(Base_Color=color, Roughness=0.42, Normal=s.bump(rough, 0.35, 0.005), Coat_Weight=1.0, Coat_Roughness=0.07, Coat_IOR=1.5)
    return s.mat


def build(collection, seed=11, seeds=300):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "papaya")
    n = 720
    a = np.linspace(0, k.TAU, n, endpoint=False)
    around = np.stack([np.cos(a), np.sin(a), a * 0 + seed], 1)
    ring = lambda f, o: k.fbm(around * f + o * 2.7, 3, seed=seed + o)
    # Teardrop: broad at the flower end (-X), drawn out at the stem (+X).
    c, s_ = np.cos(a), np.sin(a)
    taper = 1 - 0.17 * c - 0.03 * c ** 2 * (c > 0)
    ex, ey = LENGTH / 2 * np.sign(c) * np.abs(c) ** 0.9, WIDTH / 2 * np.sign(s_) * np.abs(s_) ** 0.98 * taper
    edge = np.hypot(ex, ey) * (1 + 0.02 * ring(1.5, 0))
    ang = np.arctan2(ey, ex)
    order = np.argsort(np.mod(ang, k.TAU))
    edge = np.interp(a, np.mod(ang, k.TAU)[order], edge[order], period=k.TAU)
    # Five blunt ribs shape the cavity.
    cave = np.clip(0.6 + 0.022 * np.cos(5 * a + 0.5) + 0.05 * ring(2.3, 1) + 0.016 * ring(8, 2) + 0.06 * np.cos(a) ** 6 * (c > 0), 0.3, 0.8)

    q = np.concatenate([np.linspace(0.002, 0.52, 70), np.linspace(0.52, 0.72, 90)[1:], np.linspace(0.72, 0.985, 70)[1:]])
    Q = np.broadcast_to(q, (n, len(q)))
    C = cave[:, None]
    x, y = np.cos(a)[:, None] * edge[:, None] * Q, np.sin(a)[:, None] * edge[:, None] * Q
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(x.shape)
    fall = np.clip(1 - Q / C, 0, 1)
    deep = 0.235 * (1 - (1 - np.clip(fall * 1.25, 0, 1)) ** 2.6) ** 0.62
    knife = 0.0008 * np.sin(x * 38 + 9 * noise(2, 9)) + 0.007 * noise(3, 3) + 0.0022 * noise(11, 10)
    face = TALL + (1 - k.smoothstep(0.0, 0.05, (C - Q))) * (knife + 0.0018 * noise(30, 4))
    lip = -0.012 * np.exp(-((Q - C) / 0.03) ** 2)
    walls = k.smoothstep(0.02, 0.2, fall) * (0.016 * noise(7, 5) + 0.008 * noise(26, 6))
    z = face - deep + lip + walls
    flesh = np.clip((Q - C) / (1 - C), 0, 1)
    cavity = k.smoothstep(0.0, 0.12, fall)

    # Rim and hull.
    b = np.concatenate([np.linspace(0, math.pi / 2, 10)[1:], np.linspace(math.pi / 2, math.pi, 50)[1:]])
    hx, hz = [], []
    for g in b:
        if g <= math.pi / 2:
            hx.append(0.985 + 0.015 * math.sin(g)), hz.append(TALL - 0.012 * (1 - math.cos(g)))
        else:
            t = (g - math.pi / 2) / (math.pi / 2)
            hx.append((1 + 0.02 * math.sin(t * math.pi)) * math.sqrt(max(1 - t ** 2.2, 0)) + 1e-4), hz.append((TALL - 0.012) * (1 - t))
    H = np.array(hx)
    hull_x, hull_y = np.cos(a)[:, None] * edge[:, None] * H, np.sin(a)[:, None] * edge[:, None] * H
    hull_z = np.broadcast_to(np.array(hz), hull_x.shape)
    P = np.stack([np.concatenate([x, hull_x], 1), np.concatenate([y, hull_y], 1), np.concatenate([z, hull_z], 1)], -1)
    m = len(b)
    pad = lambda A, v: np.concatenate([A, np.broadcast_to(np.array(v, float), (n, m))], 1).ravel()
    skin_in = k.smoothstep(0.955, 0.985, Q + 0.012 * noise(12, 8))
    attrs = {"flesh": pad(flesh, [1.0] * m), "cave": pad(cavity, [0.0] * m), "skin": pad(skin_in, [1.0] * m),
             "around": np.repeat(np.abs(np.mod(a / k.TAU * 2, 2) - 1), len(q) + m)}
    k.mesh_object(collection, "papaya.half", P.reshape(-1, 3), k.grid_faces(n, len(q) + m, close_u=True), _flesh_material(), attrs, parent=root)

    # Seeds settle in the cavity; a handful sticks to the wall or fell out.
    pile = k.Pile((0, 0), 0.8, 0.0065, lambda u, v: u * 0)
    share = food.inside_share(pile, (0, 0), (a, edge))
    gc = np.interp(np.mod(np.arctan2(pile.y, pile.x), k.TAU), a, cave, period=k.TAU)
    f = np.clip(1 - share / gc, 0, 1)
    pile.h = np.where(share < 1, TALL - 0.235 * (1 - (1 - np.clip(f * 1.25, 0, 1)) ** 2.6) ** 0.62, 0)
    got = []
    while len(got) < seeds:
        i = rng.integers(0, n)
        r = cave[i] * edge[i] * rng.random() ** 0.5 * (0.93 if len(got) < seeds * 0.9 else 1.0)
        px, py = r * math.cos(a[i]), r * math.sin(a[i])
        if k.perlin(np.array([[px * 4, py * 4, seed]]))[0] > 0.42:
            continue
        got.append(pile.drop(px, py, rng.uniform(0, k.TAU), 0.066, 0.052, 0.05, sink=0.25, relax=3))
    pts, xs, ys, zs = (np.array(v) for v in zip(*[g for g in got if g]))
    v0, faces = k.cube_sphere(10)
    material = _seed_material()
    protos = []
    for i in range(5):
        v = v0 * (1 + 0.07 * k.fbm(v0 * 2 + i * 4, 3, seed=i)[:, None])
        v[:, 1:] *= (1 - 0.12 * np.maximum(v0[:, 0], 0) ** 2)[:, None]
        protos.append(k.mesh_object(collection, "p", v * (0.033, 0.026, 0.025), faces, material))
    k.instance(collection, "papaya.seeds", protos, pts, k.basis_euler(xs, ys, zs), rng.uniform(0.78, 1.12, len(pts)), parent=root, seed=seed)
    return root
