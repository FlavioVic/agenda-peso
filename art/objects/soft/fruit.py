"""A banana lying on its side and half an apple, cut side up. `build` places both; each also stands alone."""
import math

import numpy as np

from . import _kit as k


# ---------------------------------------------------------------- banana

def _peel_material():
    s = k.Shader("banana.peel")
    green, dark, rib = s.attr("green"), s.attr("dark"), s.attr("rib")
    broad = s.noise(5, 5, 0.6)
    fibre = s.noise(1, 5, 0.6, vector=s.node("CombineXYZ", {0: s.mul(s.attr("along"), 7), 1: s.mul(s.attr("around"), 60), 2: 0.0}).outputs[0])
    color = s.mix(broad, (0.62, 0.36, 0.035), (0.7, 0.45, 0.065))
    color = s.mix(s.step(s.add(green, s.math("MULTIPLY_ADD", broad, 0.6, -0.3)), 0.25, 0.9, 0, 0.75), color, (0.3, 0.33, 0.05))
    color = s.hsv(color, v=s.step(fibre, 0.3, 0.7, 0.9, 1.05))
    # Sugar spots: small, uneven, clustered, some run together along the ribs.
    spots = 0.0
    for scale, size in ((30, 0.3), (62, 0.3), (120, 0.32)):
        v = s.warp(0.012, 45)
        pick = s.node("SeparateColor", {0: s.voronoi(scale, v, out="Color")})
        big = s.step(pick.outputs[0], 0.35, 1.0, 0.0, size)
        spots = s.math("MAXIMUM", spots, s.step(s.math("DIVIDE", s.voronoi(scale, v), s.add(big, 0.001)), 1.0, 0.72))
    where = s.step(s.add(s.noise(6, 4, 0.6), s.mul(rib, 0.16)), 0.44, 0.64)
    spots = s.mul(spots, where)
    color = s.mix(s.mul(spots, 0.88), color, (0.085, 0.032, 0.01))
    bruise = s.step(s.noise(8, 6, 0.7, 1.0, vector=s.stretch((1, 1, 1), offset=(3, 1, 0))), 0.6, 0.7)
    color = s.mix(s.mul(bruise, 0.5), color, (0.26, 0.12, 0.025))
    line = s.mul(rib, s.step(s.noise(14, 6, 0.7), 0.47, 0.62))
    color = s.mix(s.mul(line, 0.6), color, (0.16, 0.065, 0.015))
    end = s.step(s.add(dark, s.math("MULTIPLY_ADD", s.noise(28, 6, 0.7), 1.0, -0.5)), 0.3, 0.75)
    color = s.mix(end, color, s.mix(fibre, (0.018, 0.011, 0.007), (0.08, 0.045, 0.022)))
    s.set(Base_Color=color, Roughness=s.add(s.step(broad, 0.3, 0.7, 0.36, 0.5), s.mul(s.add(spots, end), 0.15)), Specular_IOR_Level=0.4,
          Normal=s.bump(s.add(s.mul(fibre, 0.5), s.mul(end, s.mul(fibre, 2.0))), 0.14, 0.006))
    s.scatter(0.3, (1.0, 0.7, 0.2), 0.03)
    return s.mat


def banana(collection, seed=4):
    root = k.empty(collection, "banana")
    nu, nv = 520, 260
    t = np.linspace(0, 1, nu)
    # Arc in the table plane, tighter near the stem.
    turn = np.radians(-50 + 104 * t + 9 * np.sin(t * math.pi * 1.5))
    step = 1.86 / nu
    cx, cy = np.cumsum(np.cos(turn)) * step, np.cumsum(np.sin(turn)) * step
    radius = k.spline([(0, 0.018), (0.012, 0.045), (0.04, 0.062), (0.1, 0.118), (0.2, 0.158), (0.42, 0.176), (0.62, 0.166), (0.74, 0.132), (0.815, 0.078), (0.86, 0.053), (0.95, 0.047), (0.985, 0.058), (0.997, 0.054), (1, 0.01)], t)
    a = np.linspace(0, k.TAU, nv, endpoint=False)
    T, A = np.meshgrid(t, a, indexing="ij")
    twist = 0.35 + 0.25 * T
    ribs = np.abs(np.cos(2.5 * (A + twist))) ** 7
    flat = np.stack([T * 6, np.cos(A), np.sin(A) + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=3: k.fbm(flat * f, m, seed=seed + o).reshape(T.shape)
    body = np.sin(np.clip((T - 0.03) / 0.8, 0, 1) * math.pi) ** 0.5
    R = radius[:, None] * (1 + 0.085 * ribs * (0.4 + 0.6 * body) - 0.03 + 0.035 * noise(0.6, 0) + 0.012 * noise(2.6, 1))
    nx, ny = -np.sin(turn), np.cos(turn)
    x = cx[:, None] + nx[:, None] * R * np.cos(A)
    y = cy[:, None] + ny[:, None] * R * np.cos(A)
    lift = k.spline([(0, 0.13), (0.15, 0.03), (0.5, 0.0), (0.8, 0.06), (1, 0.17)], t)
    z = R * np.sin(A) * 0.97 + lift[:, None]
    # Its own weight flattens the belly a little.
    low = (z - 0.0).min()
    z = z - low
    z = np.where(z < 0.018, 0.018 * (z / 0.018) ** 2 * 0.5 + 0.004, z) - 0.004
    P = np.stack([x - (x.min() + x.max()) / 2, y - (y.min() + y.max()) / 2, z], -1).reshape(-1, 3)
    dark = np.maximum(k.smoothstep(0.045, 0.0, T), 0.95 * k.smoothstep(0.955, 0.99, T)) + 0.18 * k.smoothstep(0.86, 0.95, T)
    green = 0.9 * k.smoothstep(0.7, 0.9, T) + 0.55 * k.smoothstep(0.14, 0.02, T)
    k.mesh_object(collection, "banana.peel", P, k.grid_faces(nu, nv, close_v=True, flip=True), _peel_material(),
                  {"dark": dark.ravel(), "green": green.ravel(), "rib": (ribs * body).ravel(), "along": (T * 6).ravel(),
                   "around": np.abs(np.mod(A / k.TAU * 2, 2) - 1).ravel()}, parent=root)
    return root


# ---------------------------------------------------------------- apple

def _apple_material():
    s = k.Shader("apple.cut")
    skin, core = s.attr("skin"), s.attr("core")
    grain = s.noise(60, 6, 0.65)
    broad = s.noise(6, 4)
    flesh = s.mix(broad, (0.68, 0.56, 0.31), (0.75, 0.65, 0.41))
    flesh = s.hsv(flesh, v=s.step(grain, 0.3, 0.7, 0.92, 1.05))
    # Ten minutes in the air.
    rust = s.step(s.add(s.attr("rust"), s.math("MULTIPLY_ADD", s.noise(11, 6, 0.65), 1.1, -0.55)), 0.25, 0.85)
    flesh = s.mix(s.mul(rust, 0.5), flesh, (0.4, 0.2, 0.055))
    flesh = s.mix(s.mul(s.attr("vein"), 0.4), flesh, (0.42, 0.4, 0.13))
    flesh = s.mix(core, flesh, s.mix(grain, (0.4, 0.27, 0.1), (0.62, 0.48, 0.24)))
    stripes = s.noise(1, 5, 0.6, vector=s.node("CombineXYZ", {0: s.mul(s.attr("around"), 60), 1: s.mul(s.attr("skin"), 1.5), 2: 0.0}).outputs[0])
    peel = s.ramp(s.add(stripes, s.math("MULTIPLY_ADD", broad, 0.8, -0.4)), [(0.25, (0.2, 0.012, 0.01)), (0.55, (0.36, 0.03, 0.016)), (0.8, (0.55, 0.24, 0.05))])
    color = s.mix(skin, flesh, peel)
    wet = s.step(s.noise(16, 5), 0.42, 0.62)
    s.set(Base_Color=color, Roughness=s.mix(skin, s.mix(wet, (0.55,) * 3, (0.32,) * 3), (0.3,) * 3), Specular_IOR_Level=0.4,
          Coat_Weight=s.mul(wet, 0.25), Coat_Roughness=0.12, Normal=s.bump(s.add(grain, s.mul(broad, 0.6)), 0.14, 0.005))
    s.scatter(0.8, (1.0, 0.92, 0.45), 0.035)
    return s.mat


def apple(collection, seed=2):
    """Half apple on its round side, the stem towards +Y."""
    root = k.empty(collection, "apple")
    n = 720
    a = np.linspace(0, k.TAU, n, endpoint=False)
    around = np.stack([np.cos(a), np.sin(a), a * 0 + seed], 1)
    up = np.sin(a)
    edge = 0.37 * (1 + 0.035 * np.cos(2 * a) + 0.03 * up - 0.17 * np.exp(-(((a - math.pi / 2)) / 0.26) ** 2) - 0.1 * np.exp(-((a - 1.5 * math.pi) / 0.2) ** 2))
    edge *= 1 + 0.022 * k.fbm(around * 1.4, 3, seed=seed)
    tall = 0.33
    q = np.concatenate([np.linspace(0, 0.97, 200), np.linspace(0.97, 0.992, 14)[1:]])
    Q = np.broadcast_to(q, (n, len(q)))
    x, y = np.cos(a)[:, None] * edge[:, None] * Q, np.sin(a)[:, None] * edge[:, None] * Q
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, m=4: k.fbm(flat * f, m, seed=seed + o).reshape(x.shape)
    # Two carpels open either side of the axis, lens shaped and shiny.
    ax, ay = np.abs(x) - 0.052, y + 0.005
    cs, sn = math.cos(0.16), math.sin(0.16)
    u, v = ax * cs - ay * sn, ax * sn + ay * cs
    lens = 1 - (np.abs(v) / 0.098) ** 1.8 - (np.abs(u) / 0.036) ** 1.5
    carpel = k.smoothstep(-0.05, 0.55, lens)
    vein = np.exp(-((np.hypot(x / 0.17, (y - 0.01) / 0.205) - 1 + 0.16 * noise(5, 9)) / 0.05) ** 2) * (0.25 + 0.9 * np.maximum(noise(14, 3), -0.25)) * (Q < 0.9)
    axis = np.exp(-(x / 0.008) ** 2) * k.smoothstep(0.02, 0.06, np.abs(y)) * 0.6
    z = tall - 0.06 * carpel + 0.004 * noise(4, 4) + 0.0016 * noise(26, 5) - 0.004 * vein - 0.006 * axis
    z -= 0.012 * k.smoothstep(0.975, 0.992, Q) ** 2
    b = np.linspace(0, 1, 70)[1:]
    hx = 0.992 + 0.008 * np.minimum(b * 16, 1) + 0.02 * np.sin(np.minimum(b * 2.4, 1) * math.pi)
    hx = hx * np.sqrt(np.maximum(1 - b ** 2.6, 0)) + 1e-4
    hz = (tall - 0.012) * (1 - b)
    hull = np.stack([np.cos(a)[:, None] * edge[:, None] * hx, np.sin(a)[:, None] * edge[:, None] * hx, np.broadcast_to(hz, (n, len(b)))], -1)
    P = np.concatenate([np.stack([x, y, z], -1), hull], 1)
    m = len(b)
    pad = lambda A, v: np.concatenate([A, np.full((n, m), float(v))], 1).ravel()
    rust = 0.5 * np.exp(-((lens) / 0.35) ** 2) + 0.75 * k.smoothstep(0.86, 0.99, Q) + 0.3 * np.exp(-(x / 0.05) ** 2)
    k.mesh_object(collection, "apple.half", P.reshape(-1, 3), k.grid_faces(n, len(q) + m, close_u=True), _apple_material(),
                  {"skin": pad(k.smoothstep(0.978, 0.99, Q + 0.004 * noise(20, 6)), 1), "core": pad(np.clip(carpel + axis, 0, 1), 0), "rust": pad(rust, 0),
                   "vein": pad(np.clip(vein, 0, 1), 0), "around": np.repeat(np.abs(np.mod(a / k.TAU * 2, 2) - 1), len(q) + m)}, parent=root)

    s = k.Shader("apple.seed")
    tone = s.noise(30, 4)
    s.set(Base_Color=s.ramp(tone, [(0.3, (0.05, 0.016, 0.006)), (0.7, (0.14, 0.05, 0.016))]), Roughness=0.3, Coat_Weight=0.5, Coat_Roughness=0.08)
    v0, f = k.cube_sphere(12)
    protos = []
    for _ in range(2):
        w = v0 * (0.041, 0.021, 0.014)
        w[:, 1:] *= (1 - 0.62 * k.smoothstep(-0.2, 1, v0[:, 0]))[:, None]
        protos.append(k.mesh_object(collection, "s", w, f, s.mat))
    pts = np.array([[-0.056, 0.022, tall - 0.046], [0.05, -0.03, tall - 0.046]])
    k.instance(collection, "apple.seeds", protos, pts, np.array([[0.2, 0.1, 1.45 + math.pi], [-0.1, 0.05, 1.8]]), parent=root)

    s = k.Shader("apple.stem")
    bark = s.noise(16, 5, vector=s.stretch((8, 1, 8)))
    s.set(Base_Color=s.ramp(bark, [(0.3, (0.05, 0.026, 0.012)), (0.7, (0.2, 0.12, 0.05))]), Roughness=0.7, Normal=s.bump(bark, 0.4, 0.006))
    t = np.linspace(0, 1, 24)
    stem = np.stack([0.035 * t ** 2, 0.2 + 0.24 * t, tall - 0.012 + 0.03 * t], 1)
    v, f = k.tube(stem, 0.0085 + 0.006 * np.exp(-((1 - t) / 0.12) ** 2) + 0.004 * np.exp(-(t / 0.1) ** 2), 14)
    k.mesh_object(collection, "apple.stem", v, f, s.mat, parent=root)
    return root


def build(collection):
    root = k.empty(collection, "fruit")
    long, half = banana(collection), apple(collection)
    long.parent = half.parent = root
    long.location, long.rotation_euler.z = (-0.35, 0.1, 0), math.radians(24)
    half.location, half.rotation_euler.z = (0.72, -0.35, 0), math.radians(-35)
    return root
