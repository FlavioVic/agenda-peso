"""Round biscuits spilling from an open clear wrapper, one bitten, with crumbs. No brand, no words."""
import math

import numpy as np

from . import _food as food
from . import _kit as k

RADIUS, THICK = 0.3, 0.062


def _biscuit_material():
    s = k.Shader("biscuit")
    bake, broken = s.attr("bake"), s.attr("broken")
    fine = s.noise(75, 6, 0.7)
    t = s.add(bake, s.add(s.math("MULTIPLY_ADD", s.noise(9, 5, 0.6), 0.8, -0.4), s.math("MULTIPLY_ADD", fine, 0.3, -0.15)))
    t = s.add(t, s.math("MULTIPLY_ADD", s.random(), 0.24, -0.12))
    color = s.ramp(t, [(0.0, (0.62, 0.42, 0.2)), (0.45, (0.53, 0.3, 0.11)), (0.8, (0.34, 0.145, 0.038)), (1.0, (0.17, 0.06, 0.016))])
    color = s.mix(broken, color, s.mix(fine, (0.42, 0.24, 0.09), (0.7, 0.5, 0.26)))
    s.set(Base_Color=color, Roughness=s.mix(broken, s.step(s.noise(14, 4), 0.35, 0.65, 0.42, 0.62), (0.95,) * 3), Specular_IOR_Level=0.35,
          Normal=s.bump(s.add(fine, s.mul(s.noise(24, 4), 0.8)), 0.24, 0.005))
    s.scatter(0.2, (1.0, 0.65, 0.35), 0.012)
    return s.mat


def biscuit(collection, material, seed=0, bite=None):
    """Pressed biscuit: scalloped rim, a ring of beads and a grid of pricks. `bite` is an angle."""
    n, m = 480, 150
    a = np.linspace(0, k.TAU, n, endpoint=False)
    rim = RADIUS * (1 + 0.011 * np.abs(np.sin(a * 17)) - 0.006)
    q = np.concatenate([np.linspace(0, 0.93, m - 40), np.linspace(0.93, 1, 41)[1:]])
    Q = np.broadcast_to(q, (n, m))
    x, y = np.cos(a)[:, None] * rim[:, None] * Q, np.sin(a)[:, None] * rim[:, None] * Q
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, c=4: k.fbm(flat * f, c, seed=seed + o).reshape(x.shape)
    r = np.hypot(x, y)
    shoulder = np.sqrt(np.maximum(1 - k.smoothstep(0.94, 1.0, Q) ** 2 * 0.9, 0))
    top = THICK * shoulder + 0.003 * noise(3.5, 0) + 0.0012 * noise(20, 1)
    frame = np.exp(-((r - 0.236) / 0.007) ** 2)
    beads = np.exp(-((r - 0.262) / 0.009) ** 2) * (0.5 + 0.5 * np.cos(a * 46))[:, None]
    top += 0.0045 * frame + 0.0045 * beads
    pricks = np.zeros_like(x)
    spots = [(0, 0)] + [(0.085 * math.cos(g), 0.085 * math.sin(g)) for g in np.arange(6) * k.TAU / 6 + 0.2] + \
            [(0.168 * math.cos(g), 0.168 * math.sin(g)) for g in np.arange(12) * k.TAU / 12]
    for px, py in spots:
        pricks = np.maximum(pricks, np.exp(-(((x - px) ** 2 + (y - py) ** 2) / 0.0075 ** 2) ** 1.5))
    top -= 0.016 * pricks
    bake = 0.24 + 0.55 * k.smoothstep(0.78, 1.0, Q) + 0.2 * frame + 0.18 * beads + 0.25 * noise(4, 3) - 0.1 * pricks
    broken = np.zeros_like(x)
    if bite is not None:
        # Three overlapping tooth arcs eat into the disc; the wall left behind is crumb.
        c = np.array([math.cos(bite), math.sin(bite)])
        side = np.array([-c[1], c[0]])
        d = np.full_like(x, 9.0)
        for off, back, size in ((-0.085, 0.29, 0.085), (0.0, 0.25, 0.1), (0.09, 0.285, 0.08)):
            p = c * back + side * off
            d = np.minimum(d, np.hypot(x - p[0], y - p[1]) - size)
        d = np.where(x * c[0] + y * c[1] > 0.29, np.minimum(d, -0.02), d) + 0.007 * noise(16, 5) + 0.005 * noise(45, 6)
        wall = k.smoothstep(0.012, -0.004, d)
        top = top * (1 - wall) + 0.0005 * wall
        broken = k.smoothstep(0.02, 0.006, d + 0.006 * noise(30, 7))
        top -= 0.006 * broken * (1 - wall) * (1 + noise(40, 8))
        x, y = x - c[0] * 0, y
        gone = d < -0.012
    P = np.stack([x, y, top], -1)
    faces = k.grid_faces(n, m, close_u=True)
    if bite is not None:
        faces = faces[~gone.ravel()[faces].all(1)]
    skirt = np.stack([np.cos(a) * rim, np.sin(a) * rim, np.zeros(n)], 1)
    base = P.reshape(-1, 3)
    if bite is None:
        base = np.concatenate([base, skirt])
        i = np.arange(n)
        j = (i + 1) % n
        last = i * m + m - 1
        faces = np.concatenate([faces, np.stack([last, j * m + m - 1, n * m + j, n * m + i], 1)])
        bake, broken = np.append(bake.ravel(), np.full(n, 0.6)), np.append(broken.ravel(), np.zeros(n))
    return k.mesh_object(collection, "biscuit", base, faces, material, {"bake": np.clip(bake.ravel(), 0, 1), "broken": broken.ravel()})


def _film_material():
    s = k.Shader("wrapper")
    haze = s.noise(7, 6, 0.7, 0.8)
    clear = s.node("BsdfTransparent", {"Color": (0.93, 0.93, 0.92)}).outputs[0]
    shine = s.node("BsdfGlossy", {"Color": (0.9, 0.9, 0.9), "Roughness": s.step(haze, 0.3, 0.7, 0.08, 0.2)})
    wave = s.bump(s.noise(22, 4, 0.6, 0.5), 0.12, 0.01)
    s.plug(shine.inputs["Normal"], wave)
    fresnel = s.node("Fresnel", {"IOR": 1.5})
    s.plug(fresnel.inputs["Normal"], wave)
    milk = s.node("BsdfTranslucent", {"Color": (0.8, 0.8, 0.8)}).outputs[0]
    body = s.node("MixShader", {0: s.step(haze, 0.3, 0.75, 0.03, 0.1), 1: clear, 2: milk}).outputs[0]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: s.math("MULTIPLY_ADD", fresnel.outputs[0], 1.25, 0.03), 1: body, 2: shine.outputs[0]}).outputs[0])
    return s.mat


def wrapper(collection, length=1.35, seed=5, parent=None):
    """Clear sleeve along X: crimped and flattened at -X, torn and flared at +X."""
    nu, nv = 420, 420
    t, a = np.linspace(0, 1, nu), np.linspace(0, k.TAU, nv, endpoint=False)
    T, A = np.meshgrid(t, a, indexing="ij")
    flat = np.stack([T * length * 1.0, np.cos(A) * 0.33, np.sin(A) * 0.33 + seed], -1).reshape(-1, 3)
    lengthwise = flat * (1.1, 5.5, 5.5)
    noise = lambda p, f, o, c=4: k.fbm(p * f, c, seed=seed + o).reshape(T.shape)
    fold = 1 - np.abs(noise(lengthwise, 1.0, 1)) * 2.4
    small = 1 - np.abs(noise(flat, 5.0, 2, 5)) * 2.6
    shut = k.smoothstep(0.24, 0.05, T)
    mouth = k.smoothstep(0.72, 1.0, T)
    R = 0.322 + 0.016 * fold * (0.4 + shut * 1.6 + mouth * 2.4) + 0.008 * small + 0.05 * mouth * noise(flat, 2.2, 3)
    y, z = R * np.cos(A), R * np.sin(A)
    # Sealed end: the tube closes into a flat fin.
    y = y * (1 + 0.32 * shut)
    z = z * (1 - 0.94 * shut)
    # Torn end: the film collapses once the biscuits are gone.
    z = z * (1 - 0.42 * mouth * (np.sin(A) > 0)) - 0.03 * mouth
    cut = 1 + mouth * (0.075 * noise(np.stack([A * 0, np.cos(A), np.sin(A)], -1).reshape(-1, 3), 2.1, 4, 5) + 0.16 * np.maximum(np.sin(A + 0.5), 0) * -1)
    x = (T * cut - 0.5) * length - 0.05 * shut
    fin = k.smoothstep(0.045, 0.03, T)
    z = z + 0.006 * np.sin(x * 260) * fin
    P = np.stack([x, y, z + 0.33], -1)
    P[..., 2] = np.maximum(P[..., 2], 0.004)
    ob = k.mesh_object(collection, "biscuit.wrapper", P.reshape(-1, 3), k.grid_faces(nu, nv, close_v=True, flip=True), _film_material(), parent=parent)
    return ob


def _crumbs(collection, center, seed, n=90, parent=None):
    rng = np.random.default_rng(seed)
    g, q = rng.uniform(0, k.TAU, n), np.abs(rng.normal(0, 1, n))
    pts = np.stack([center[0] + 0.17 * q * np.cos(g), center[1] + 0.15 * q * np.sin(g), np.full(n, 0.004)], 1)
    crumbs = food.crumb_objects(collection, food.crumb_material((0.36, 0.18, 0.055), (0.68, 0.46, 0.22)), seed, flake=0.3, size=0.018)
    k.instance(collection, "biscuit.crumbs", crumbs, pts, rng.uniform(0, 6, (n, 3)), 0.18 + 0.95 * rng.random(n) ** 3, parent=parent, seed=seed)


def pair(collection, seed=4):
    """Two whole biscuits, one leaning on the other, for the side of a cup."""
    root = k.empty(collection, "biscuit.pair")
    dough = _biscuit_material()
    low, high = biscuit(collection, dough, 7), biscuit(collection, dough, 8)
    low.parent = high.parent = root
    low.location, low.rotation_euler.z = (-0.17, 0.12, 0), 0.4
    high.location, high.rotation_euler = (0.17, -0.12, 0.03), (0, math.radians(6.5), -0.62)
    _crumbs(collection, (0.1, -0.35), seed, 26, root)
    return root


def build(collection, seed=4):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "biscuits")
    dough = _biscuit_material()
    pack = k.empty(collection, "biscuit.pack", root)
    pack.location, pack.rotation_euler.z = (-0.42, 0.3, 0), math.radians(-28)
    wrapper(collection, seed=seed, parent=pack)
    # Biscuits still standing on edge inside, leaning where the row was opened.
    whole = [biscuit(collection, dough, i) for i in range(3)]
    n = 13
    x = -0.47 + np.arange(n) * (THICK + 0.004) + rng.normal(0, 0.002, n)
    lean = np.where(np.arange(n) > n - 4, 0.12 * (np.arange(n) - n + 4) ** 1.2, 0) + rng.normal(0, 0.012, n)
    pts = np.column_stack([x + np.sin(lean) * 0.1, rng.normal(0, 0.004, n), np.full(n, RADIUS + 0.006) - (1 - np.cos(lean)) * 0.3])
    k.instance(collection, "biscuit.row", whole, pts, np.column_stack([np.zeros(n), math.pi / 2 + lean, np.zeros(n)]), parent=pack, seed=seed)

    loose = [biscuit(collection, dough, 7), biscuit(collection, dough, 8), biscuit(collection, dough, 9, bite=0.4)]
    for ob, at, turn in zip(loose, ((0.5, 0.2, 0.0), (0.44, -0.42, 0.0), (0.93, -0.22, 0)), ((0, 0, 0.4), (0, 0, 2.1), (0, 0, -0.3))):
        ob.parent, ob.location, ob.rotation_euler = root, at, turn
    # One rests half on another.
    loose[1].location, loose[1].rotation_euler = (0.42, -0.17, 0.062), (math.radians(-11), 0, 1.2)

    _crumbs(collection, (1.12, -0.08), seed, parent=root)
    return root
