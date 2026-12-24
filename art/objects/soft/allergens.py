"""An egg and peanuts, in the shell, opened and loose. The glass of milk belongs to the glassware.

`egg`, `peanuts` and `open_peanuts` stand alone, because the scene shows the last one only after an answer.
"""
import math

import numpy as np

from . import _kit as k


# ---------------------------------------------------------------- egg

def _shell_material(tone):
    s = k.Shader("eggshell")
    broad = s.noise(5, 5, 0.55)
    low = tuple(c * f for c, f in zip(tone, (0.84, 0.76, 0.7)))
    color = s.mix(s.step(broad, 0.3, 0.7), low, tone)
    # Fine freckles, denser at the round end, and a few pale lime spots.
    pick = s.node("SeparateColor", {0: s.voronoi(48, out="Color")}).outputs[0]
    freckle = s.mul(s.step(s.voronoi(48), 0.2, 0.08), s.step(s.add(pick, s.mul(s.attr("blunt"), 0.2)), 0.74, 0.8))
    color = s.mix(s.mul(freckle, 0.4), color, tuple(c * 0.42 for c in tone))
    lime = s.mul(s.step(s.voronoi(22, s.stretch((1, 1, 1), offset=(4, 2, 1))), 0.09, 0.05), 0.5)
    color = s.mix(lime, color, (0.72, 0.6, 0.48))
    pores = s.step(s.voronoi(125), 0.0, 0.34)
    s.set(Base_Color=s.hsv(color, v=s.step(pores, 0, 1, 0.9, 1.0)), Roughness=s.step(s.noise(9, 4), 0.3, 0.7, 0.42, 0.56), Specular_IOR_Level=0.35,
          Normal=s.bump(s.add(pores, s.mul(s.noise(30, 3), 0.8)), 0.2, 0.004))
    s.scatter(0.45, (1.0, 0.6, 0.4), 0.03)
    return s.mat


def egg(collection, tone=(0.52, 0.275, 0.15), length=0.57, seed=0):
    root = k.empty(collection, "egg")
    v0, f = k.cube_sphere(64)
    x, y, z = v0.T
    wide = length * 0.385 * (1 - 0.115 * x - 0.045 * x * x)
    P = np.stack([x * length / 2, y * wide, z * wide], 1)
    P *= 1 + 0.006 * k.fbm(v0 * 1.6 + seed, 3, seed=seed)[:, None]
    P[:, 2] -= P[:, 2].min()
    k.mesh_object(collection, "egg.shell", P, f, _shell_material(tone), {"blunt": k.smoothstep(0.2, -1, x)}, parent=root)
    return root


# ---------------------------------------------------------------- peanuts

def _pod_material():
    s = k.Shader("peanut.pod")
    pit, inner = s.attr("pit"), s.attr("inner")
    fibre = s.noise(40, 6, 0.7, 0.6, vector=s.stretch((0.35, 1.2, 1.2)))
    broad = s.noise(7, 4)
    color = s.mix(s.mix(s.random(), (0.3,) * 3, (0.7,) * 3), (0.46, 0.29, 0.125), (0.58, 0.4, 0.2))
    color = s.mix(s.step(broad, 0.35, 0.7, 0, 0.5), color, (0.38, 0.215, 0.085))
    color = s.mix(s.mul(pit, s.step(fibre, 0.2, 0.7, 0.45, 1.0)), color, (0.16, 0.08, 0.03))
    color = s.hsv(color, v=s.step(fibre, 0.3, 0.7, 0.75, 1.15))
    color = s.mix(inner, color, s.mix(fibre, (0.6, 0.43, 0.24), (0.74, 0.6, 0.4)))
    s.set(Base_Color=color, Roughness=s.mix(inner, (0.86,) * 3, (0.5,) * 3), Normal=s.bump(fibre, 0.35, 0.006), Specular_IOR_Level=0.3)
    s.scatter(0.25, (1.0, 0.7, 0.4), 0.012)
    return s.mat


def _kernel_material():
    s = k.Shader("peanut.kernel")
    veins = s.noise(26, 6, 0.65, 0.6, vector=s.stretch((0.25, 1.3, 1.3)))
    color = s.ramp(s.add(s.mul(s.random(), 0.45), s.mul(veins, 0.6)), [(0.15, (0.1, 0.024, 0.011)), (0.5, (0.19, 0.05, 0.02)), (0.85, (0.3, 0.1, 0.042))])
    color = s.mix(s.step(s.attr("tip"), 0.55, 1.0), color, (0.62, 0.46, 0.27))
    # Where the papery skin flaked off.
    bare = s.step(s.noise(9, 5, 0.6, 0.6), 0.64, 0.66)
    color = s.mix(bare, color, (0.72, 0.56, 0.32))
    s.set(Base_Color=color, Roughness=s.step(veins, 0.3, 0.7, 0.55, 0.75), Normal=s.bump(s.add(veins, s.mul(bare, -0.8)), 0.4, 0.005), Specular_IOR_Level=0.4)
    s.scatter(0.3, (1.0, 0.6, 0.3), 0.015)
    return s.mat


def _pod_profile(t, waist, size):
    ends = np.maximum(1 - np.abs(t) ** 3.1, 0) ** 0.56
    return size * ends * (1 - waist * np.exp(-((t - 0.04) / 0.3) ** 2)) * (1 + 0.06 * t)


def _pod(length, size, waist, bend, seed, low=0.0, high=k.TAU, inner=False):
    """Pod along X. Ridges run lengthwise and are tied by crooked cross ribs, leaving pits."""
    nu, nv = 200, 150
    closed = high - low > 6
    t = np.sin(np.linspace(-math.pi / 2, math.pi / 2, nu) * 0.999)
    a = np.linspace(low, high, nv, endpoint=not closed)
    T, A = np.meshgrid(t, a, indexing="ij")
    flat = np.stack([T * 2.6, np.cos(A), np.sin(A) + seed * 3], -1).reshape(-1, 3)
    noise = lambda f, o, m=3: k.fbm(flat * f, m, seed=seed + o).reshape(T.shape)
    R = _pod_profile(T, waist, size) * (1 + 0.07 * noise(0.8, 0))
    pit = np.zeros_like(T)
    if not inner:
        lane = A * 11 / k.TAU + 0.7 * noise(1.1, 1) + 0.3 * T
        long = 1 - np.abs(np.mod(lane, 1) - 0.5) * 2
        row = np.floor(lane)
        cross = T * length / 0.072 + 0.37 * row + 1.5 * noise(1.6, 2) + np.sin(row * 7.3)
        tie = 1 - np.abs(np.mod(cross, 1) - 0.5) * 2
        ridge = np.maximum(k.smoothstep(0.55, 0.98, 1 - long), 0.75 * k.smoothstep(0.5, 0.98, 1 - tie))
        pit = (1 - ridge) * k.smoothstep(1.0, 0.8, np.abs(T))
        R = R + (0.0105 * ridge - 0.006) * k.smoothstep(1.0, 0.75, np.abs(T)) + 0.004 * noise(9, 3)
    else:
        R = R * 0.9 + 0.002 * noise(5, 4)
    x = T * length / 2 + 0.03 * np.exp(-((T - 1) / 0.05) ** 2)
    curve = bend * (T ** 2 - 0.4) * length
    P = np.stack([x, R * np.cos(A) + curve, R * np.sin(A)], -1)
    return P.reshape(-1, 3), k.grid_faces(nu, nv, close_v=closed, flip=not inner), pit.ravel(), (nu, nv)


def _kernel(collection, material, seed, length=0.16):
    rng = np.random.default_rng(seed)
    v0, f = k.cube_sphere(20)
    x = v0[:, 0]
    P = np.stack([x * length / 2, v0[:, 1] * 0.05 * (1 - 0.16 * x), v0[:, 2] * 0.048 * (1 - 0.16 * x)], 1)
    P[:, 0] += 0.012 * np.exp(-((x - 1) / 0.12) ** 2)
    P *= 1 + 0.05 * k.fbm(v0 * 1.8 + seed, 3, seed=seed)[:, None]
    P *= rng.uniform(0.9, 1.08)
    return k.mesh_object(collection, "kernel", P, f, material, {"tip": k.smoothstep(0.7, 1.0, x)})


def peanuts(collection, count=5, seed=3, spread=0.36):
    """Closed pods, none touching the next."""
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "peanuts")
    material = _pod_material()
    protos = []
    for i in range(count):
        P, f, pit, _ = _pod(rng.uniform(0.36, 0.45), rng.uniform(0.078, 0.09), rng.uniform(0.12, 0.28), rng.normal(0, 0.1), seed + i)
        protos.append(k.mesh_object(collection, "p", P, f, material, {"pit": pit, "inner": pit * 0}))
    pts = []
    while len(pts) < count:
        p = rng.uniform(-1, 1, 2) * (spread, spread * 0.8)
        if all(np.hypot(*(p - q)) > 0.4 for q in pts):
            pts.append(p)
        spread *= 1.002
    pts = np.array(pts)
    k.instance(collection, "peanuts.pods", protos, np.column_stack([pts, np.full(count, 0.066)]),
               np.stack([rng.uniform(0, k.TAU, count), rng.normal(0, 0.03, count), rng.uniform(0, k.TAU, count)], 1),
               picks=np.arange(count), parent=root, seed=seed)
    return root


def open_peanuts(collection, seed=9):
    """Two half shells, one still holding its kernels, loose kernels and flakes of skin."""
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "open_peanuts")
    pod, skin = _pod_material(), _kernel_material()
    places = [((-0.2, 0.13), 0.5, True), ((0.2, 0.2), 2.3, False)]
    for i, (at, turn, full) in enumerate(places):
        length, size, waist, bend = 0.43 - 0.03 * i, 0.075, 0.2, 0.05
        outer, fo, pit, (nu, nv) = _pod(length, size, waist, bend, seed + i, math.pi, k.TAU)
        inner, fi, _, _ = _pod(length * 0.97, size, waist, bend, seed + i, math.pi, k.TAU, inner=True)
        # Broken rim: uneven, joined by a thin strip.
        n = len(outer)
        idx = np.arange(nu)
        rim = []
        for j in (0, nv - 1):
            o, q = idx * nv + j, n + idx * nv + j
            rim.append(np.stack([o[:-1], o[1:], q[1:], q[:-1]], 1))
        jag = 0.016 * k.fbm(np.stack([idx * 0.16, idx * 0, idx * 0 + i], 1), 4, seed=seed + 2)
        for block in (outer, inner):
            g = block.reshape(nu, nv, 3)
            top = np.exp(-(np.minimum(np.arange(nv), np.arange(nv)[::-1]) / 14.0) ** 2)
            g[..., 2] += jag[:, None] * top
        P = np.concatenate([outer, inner])
        faces = np.concatenate([fo, fi + n, *rim])
        half = k.mesh_object(collection, "peanut.half", P, faces, pod,
                             {"pit": np.concatenate([pit, pit * 0]), "inner": np.concatenate([pit * 0, pit * 0 + 1])}, parent=root)
        half.location = (*at, 0.079)
        half.rotation_euler = (rng.normal(0, 0.12), 0, turn)
        if full:
            for x in (-0.088, 0.094):
                kern = _kernel(collection, skin, seed + int(x * 100))
                kern.parent = half
                kern.location = (x, bend * ((x / length * 2) ** 2 - 0.4) * length, -0.018)
                kern.rotation_euler = (rng.uniform(0, 6), 0, rng.normal(0, 0.15) + (math.pi if x > 0 else 0))
    protos = [_kernel(collection, skin, seed + 20 + i) for i in range(4)]
    pts = np.array([[-0.07, -0.17, 0.043], [0.1, -0.08, 0.043], [0.26, -0.2, 0.043], [-0.33, -0.12, 0.043]])
    k.instance(collection, "peanut.kernels", protos, pts, np.stack([rng.uniform(0, 6, 4), rng.normal(0, 0.05, 4), rng.uniform(0, 6, 4)], 1),
               picks=np.arange(4), parent=root, seed=seed)
    # Papery red skin.
    flakes = []
    for i in range(4):
        t = np.linspace(-1, 1, 9)
        X, Y = np.meshgrid(t, t, indexing="ij")
        w = 1 + 0.35 * k.fbm(np.stack([X.ravel(), Y.ravel(), X.ravel() * 0 + i], 1) * 1.5, 2, seed=i).reshape(X.shape)
        d = np.sqrt(np.maximum(1 - 0.5 * Y ** 2, 0)) * X * w, np.sqrt(np.maximum(1 - 0.5 * X ** 2, 0)) * Y * w
        v = np.stack([d[0] * 0.022, d[1] * 0.016, 0.007 * (X ** 2) + 0.004 * w], -1)
        flakes.append(k.mesh_object(collection, "f", v.reshape(-1, 3), k.grid_faces(9, 9), skin, {"tip": np.zeros(81)}))
    n = 16
    k.instance(collection, "peanut.skins", flakes, np.column_stack([rng.uniform(-0.38, 0.38, n), rng.uniform(-0.28, 0.28, n), np.zeros(n)]),
               np.stack([rng.normal(0, 0.2, n), rng.normal(0, 0.2, n), rng.uniform(0, 6, n)], 1), rng.uniform(0.35, 1.1, n), parent=root, seed=seed)
    return root


def handful(collection, seed=3):
    """Two pods and three loose kernels within 3.0 cm of the centre: a tumbler turned over (3.24 cm) covers them."""
    root = k.empty(collection, "handful")
    pod, skin = _pod_material(), _kernel_material()
    for i, (at, turn) in enumerate((((0.01, 0.15), 0.2), ((-0.085, -0.02), 0.62))):
        P, f, pit, _ = _pod(0.36, 0.072, 0.24, 0.05 * (1 - 2 * i), seed + i)
        ob = k.mesh_object(collection, "peanut.pod", P, f, pod, {"pit": pit, "inner": pit * 0}, parent=root)
        ob.location, ob.rotation_euler = (*at, 0.066 + 0.01 * i), (0.8 + i, 0.02, turn)
    for i, (at, turn) in enumerate((((0.14, -0.03), 0.9), ((0.09, -0.165), 2.6), ((-0.035, -0.2), 0.1))):
        ob = _kernel(collection, skin, seed + 10 + i)
        ob.parent, ob.location, ob.rotation_euler = root, (*at, 0.046), (1.3 * i, 0, turn)
    return root


def build(collection, opened=False):
    root = k.empty(collection, "allergens")
    parts = [(egg(collection), (-0.55, 0.25), -0.5), (peanuts(collection), (0.3, 0.2), 0)]
    if opened:
        parts.append((open_peanuts(collection), (0.05, -0.6), 0))
    for part, at, turn in parts:
        part.parent = root
        part.location = (*at, 0)
        part.rotation_euler.z = turn
    return root
