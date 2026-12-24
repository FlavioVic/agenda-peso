"""Birthday cake slice lying on its side, so the layers show from above, with a thin candle.

Origin at the centre of the footprint, on the well of the small plate, 0.62 cm above the table. `lit=False` gives the blown out candle.
The flame is a separate emissive object, "cake.flame".
"""
import math

import numpy as np
from mathutils import Vector

from . import _food as food
from . import _kit as k

LENGTH, TALL, WEDGE = 0.98, 0.7, math.radians(31)
# Bottoms of the layers along the cake height: sponge, filling, sponge, filling, sponge, frosting.
LAYERS = (0.0, 0.185, 0.23, 0.4, 0.445, 0.615)
FROST = 0.055


def _crumb_material():
    s = k.Shader("cake.crumb")
    kind = s.attr("kind")
    pore, toast = s.attr("pore"), s.attr("toast")
    fine = s.noise(70, 7, 0.68)
    broad = s.noise(7, 4)
    sponge = s.mix(broad, (0.46, 0.26, 0.075), (0.56, 0.35, 0.12))
    sponge = s.hsv(sponge, v=s.step(fine, 0.28, 0.72, 0.72, 1.15))
    sponge = s.mix(s.mul(pore, 0.55), sponge, (0.28, 0.13, 0.035))
    sponge = s.mix(toast, sponge, (0.17, 0.066, 0.02))
    fudge = s.mix(s.noise(16, 5), (0.04, 0.0125, 0.0055), (0.07, 0.024, 0.0095))
    color = s.mix(kind, sponge, fudge)
    rough = s.mix(kind, (0.92,) * 3, s.step(s.noise(6, 5), 0.35, 0.65, 0.42, 0.66))
    height = s.mix(kind, fine, s.mul(s.noise(5, 5, 0.55, vector=s.stretch((0.35, 5, 5))), 0.9))
    s.set(Base_Color=color, Roughness=rough, Normal=s.bump(height, 0.5, 0.008), Specular_IOR_Level=s.step(kind, 0, 1, 0.35, 0.22))
    s.scatter(0.7, (1.0, 0.74, 0.45), s.step(kind, 0, 1, 0.014, 0.005))
    return s.mat


def _sprinkle_material():
    s = k.Shader("cake.sprinkle")
    tint = s.random()
    s.set(Base_Color=s.ramp(tint, [(0, (0.018, 0.007, 0.004)), (0.7, (0.04, 0.016, 0.008)), (1, (0.075, 0.032, 0.014))]),
          Roughness=s.step(tint, 0, 1, 0.28, 0.5), Normal=s.bump(s.noise(90, 3), 0.15, 0.002))
    return s.mat


def _wax_material():
    s = k.Shader("candle.wax")
    band = s.step(s.math("SINE", s.attr("spiral")), 0.35, 0.6)
    s.set(Base_Color=s.mix(band, (0.72, 0.68, 0.6), (0.62, 0.3, 0.055)), Roughness=0.34, Normal=s.bump(s.noise(40, 3), 0.1, 0.004),
          Coat_Weight=0.2, Coat_Roughness=0.2)
    s.scatter(0.9, (1.0, 0.7, 0.4), 0.035)
    return s.mat


def _flame_material():
    s = k.Shader("candle.flame")
    t = s.attr("rise")
    color = s.ramp(t, [(0.0, (0.02, 0.05, 0.5)), (0.14, (0.5, 0.2, 0.06)), (0.4, (1.0, 0.5, 0.12)), (0.75, (1.0, 0.62, 0.2)), (1.0, (1.0, 0.34, 0.05))])
    power = s.ramp(t, [(0.0, (0.05,) * 3), (0.2, (0.35,) * 3), (0.5, (1.0,) * 3), (1.0, (0.45,) * 3)])
    glow = s.node("Emission", {"Color": color, "Strength": s.mul(power, 9)})
    clear = s.node("BsdfTransparent")
    facing = s.node("LayerWeight", {"Blend": 0.35}).outputs["Facing"]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: s.step(facing, 0.35, 1.0, 0.0, 0.95), 1: glow.outputs[0], 2: clear.outputs[0]}).outputs[0])
    return s.mat


def _wick_material(lit):
    s = k.Shader("candle.wick")
    s.set(Base_Color=(0.012, 0.01, 0.009), Roughness=0.95, Normal=s.bump(s.noise(90, 4), 0.6, 0.006))
    if lit:
        s.set(Emission_Color=(1, 0.18, 0.02), Emission_Strength=s.step(s.attr("tip"), 0.7, 1.0, 0, 8))
    return s.mat


def candle(collection, foot, lean, height=0.62, lit=True, parent=None):
    """Thin twisted candle from `foot`, leaning along the (x, y) of `lean` (radians per axis)."""
    axis = np.array([math.sin(lean[0]), math.sin(lean[1]), 0.0])
    axis[2] = math.sqrt(1 - axis @ axis)
    n, sides = 170, 40
    t = np.linspace(-0.12, height, n)
    path = np.asarray(foot) + t[:, None] * axis
    r = np.full(n, 0.0262)
    r[-1], r[-2], r[-3], r[-4] = 0.004, 0.0165, 0.021, 0.0245
    path[-1] -= axis * 0.017
    path[-2] -= axis * 0.011
    v, f = k.tube(path, r, sides, caps=False)
    a = np.tile(np.linspace(0, k.TAU, sides, endpoint=False), n)
    h = np.repeat(t, sides)
    twist = a * 2 + h * 62
    radial = v - np.repeat(path, sides, 0)
    v = v + radial * (0.07 * np.sin(twist) * (h < height - 0.02))[:, None]
    # Wax that ran down one side before the photo.
    run = np.exp(-(((a - 1.9 + 0.3 * np.sin(h * 9)) / 0.42) ** 2)) * k.smoothstep(height - 0.27, height - 0.2, h) * (0.55 + 0.45 * np.exp(-((h - height + 0.235) / 0.03) ** 2))
    v = v + radial * (0.5 * run * (h < height - 0.01))[:, None]
    k.mesh_object(collection, "candle", v, f, _wax_material(), {"spiral": np.where(run > 0.25, -1.5, twist)}, parent=parent)
    top = np.asarray(foot) + axis * (height - 0.012)
    u = np.linspace(0, 1, 16)
    wick = top + np.stack([0.022 * u ** 2, -0.012 * u ** 2, 0.062 * u - 0.008 * u ** 3], 1) + axis * 0.0
    v, f = k.tube(wick, 0.0052 - 0.0012 * u, 8)
    k.mesh_object(collection, "candle.wick", v, f, _wick_material(lit), {"tip": np.repeat(np.r_[0, u, 1], 8)}, parent=parent)
    if lit:
        u = np.linspace(0, 1, 60)
        shape = k.spline([(0, 0.004), (0.08, 0.02), (0.25, 0.037), (0.42, 0.036), (0.65, 0.022), (0.85, 0.008), (1, 0.0006)], u)
        base = wick[6] + np.array([0, 0, -0.012])
        # A draught bends it, otherwise from above it is only a dot.
        bent = u ** 1.4
        spine = base + np.stack([-0.13 * bent + 0.005 * np.sin(u * 6), 0.085 * bent, 0.2 * u - 0.03 * u * u], 1)
        v, f = k.tube(spine, shape, 32)
        flame = k.mesh_object(collection, "cake.flame", v, f, _flame_material(), {"rise": np.repeat(np.r_[0, u, 1], 32)}, parent=parent)
        flame.visible_shadow = False
    return [float(c) for c in top + (-0.03, 0.02, 0.12)]


def flame_position(root):
    """Middle of the flame in cm, for the point light of the glow layer."""
    return tuple(root.matrix_world @ Vector(root["flame"]) * 10)


def build(collection, seed=2, lit=True, sprinkles=1500):
    rng = np.random.default_rng(seed)
    root = k.empty(collection, "cake")

    # One strip runs from the tip up the cut face, round the corner, and down the frosted outside.
    ns_face, ns_arc, ny = 420, 170, 360
    corner = 0.03
    r1 = np.linspace(0.004, LENGTH - corner, ns_face)
    turn = np.linspace(0, math.pi / 2, 14)[1:]
    th = np.linspace(WEDGE - corner / LENGTH, 0.0, ns_arc)
    cr = np.concatenate([r1, LENGTH - corner + corner * np.sin(turn), np.full(ns_arc - 1, LENGTH)])
    inset = np.concatenate([np.zeros(ns_face), corner * (1 - np.cos(turn)), (WEDGE - th[1:]) * LENGTH])
    ct = WEDGE - inset / np.maximum(cr, 0.05)
    side = np.concatenate([np.zeros(ns_face), turn / (math.pi / 2), np.ones(ns_arc - 1)])
    ns = len(cr)

    y = np.linspace(0, TALL, ny)
    S, Y = np.meshgrid(np.arange(ns), y, indexing="ij")
    R, T, OUT = cr[S], ct[S], side[S]
    P = np.stack([R * np.cos(T), Y, R * np.sin(T)], -1)
    flat = np.stack([S * 0.0024, Y, Y * 0], -1).reshape(-1, 3)
    noise = lambda f, o, n=4: k.fbm(flat * f, n, seed=seed + o).reshape(S.shape)

    wavy = Y + 0.009 * noise(5, 0) + 0.004 * noise(19, 1)
    fudge = np.zeros_like(Y)
    for lo, hi in ((LAYERS[1], LAYERS[2]), (LAYERS[3], LAYERS[4]), (LAYERS[5], 9)):
        fudge = np.maximum(fudge, k.smoothstep(lo - 0.004, lo + 0.004, wavy) * k.smoothstep(hi + 0.004, hi - 0.004, wavy))
    fudge = np.maximum(fudge, k.smoothstep(LENGTH - FROST - 0.004, LENGTH - FROST + 0.004, R + 0.006 * noise(8, 2)))
    toast = np.zeros_like(Y)
    for edge in (LAYERS[0], LAYERS[2], LAYERS[4]):
        toast = np.maximum(toast, np.exp(-((wavy - edge - 0.004) / 0.012) ** 2) * (0.5 if edge else 1.0))
    for edge in (LAYERS[1], LAYERS[3], LAYERS[5]):
        toast = np.maximum(toast, 0.35 * np.exp(-((wavy - edge) / 0.008) ** 2))
    toast = np.clip(toast * (1 + 0.6 * noise(14, 3)), 0, 1) * (1 - fudge)

    sizes = ((0.05, 0.9, 0.5), (0.022, 0.85, 0.6), (0.0115, 0.6, 0.75))
    pore = food.air_pockets(flat, (0, 0), (np.ptp(flat[:, 0]), TALL), sizes, rng, seed).reshape(S.shape)
    sponge = 1 - fudge
    disp = sponge * (0.014 * noise(8, 4) + 0.011 * noise(45, 5, 5) - 0.0115 * pore)
    disp += fudge * (0.006 + 0.008 * noise(5, 6) + 0.002 * noise(17, 7)) + OUT * 0.012 * noise(4, 8)
    # The knife drags filling over the crumb.
    drag = np.clip(noise(3.2, 9) * 2.2 - 0.75, 0, 1) * (1 - OUT) * np.exp(-((wavy - LAYERS[2] - 0.02) / 0.035) ** 2)
    kind = np.clip(fudge + 0.8 * drag * (pore < 0.3), 0, 1)

    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1)
    N = np.cross(dv, du)
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    if N[ns_face // 2, ny // 2, 2] < 0:
        N = -N
    P = P + N * disp[..., None]

    # The tip crumbles where the knife came out.
    P[..., 0] += k.smoothstep(0.1, 0.0, R) * (0.03 + 0.05 * noise(7, 12) + 0.022 * noise(26, 13))

    # Rounded shoulders, then walls down to the plate at both ends of the height.
    def wall(row, sign):
        rows, edge, nrm = [], P[:, row], N[:, row]
        for a in np.linspace(0, math.pi / 2, 8)[1:]:
            rows.append(edge + np.array([0, sign, 0]) * 0.022 * math.sin(a) - nrm * 0.022 * (1 - math.cos(a)))
        last = rows[-1]
        for q in np.linspace(0, 1, 46)[1:]:
            w = last * (1, 1, 1 - q)
            w[:, 1] += sign * 0.006 * k.fbm(w * 9, 3, seed=seed + 20) * min(1, q * 8)
            rows.append(w)
        return np.stack(rows, 1)

    lo, hi = wall(0, -1), wall(-1, 1)
    full = np.concatenate([lo[:, ::-1], P, hi], 1)
    pad = lambda A, a, b: np.concatenate([np.full((ns, lo.shape[1]), a), A, np.full((ns, hi.shape[1]), b)], 1)
    attrs = {"kind": pad(kind, 0.0, 1.0), "pore": pad(np.clip(pore, 0, 1) * sponge, 0.1, 0.0), "toast": pad(toast, 0.8, 0.0)}
    full[..., 2] = np.maximum(full[..., 2], 0.0)
    center = np.array([LENGTH * 0.5, TALL * 0.5, 0])
    k.mesh_object(collection, "cake.slice", (full - center).reshape(-1, 3), k.grid_faces(ns, full.shape[1]), _crumb_material(),
                  {key: v.ravel() for key, v in attrs.items()}, parent=root)

    # Chocolate sprinkles pressed into the frosting, a few on the plate.
    v0, f0 = k.cube_sphere(6)
    choc = _sprinkle_material()
    protos = []
    for i in range(5):
        length = rng.uniform(0.032, 0.05)
        v = np.stack([np.sign(v0[:, 0]) * np.abs(v0[:, 0]) ** 0.6 * length / 2, v0[:, 1] * 0.0068, v0[:, 2] * 0.0068], 1)
        v[:, 1] += rng.uniform(-0.004, 0.004) * (1 - (v[:, 0] / length * 2) ** 2)
        protos.append(k.mesh_object(collection, "s", v, f0, choc))
    nrm = np.concatenate([np.repeat(N[:, :1], lo.shape[1], 1), N, np.repeat(np.array([[[0, 1.0, 0]]]), hi.shape[1], 1).repeat(ns, 0)], 1)
    outer = np.argwhere((np.arange(ns)[:, None] > ns_face + 12) & (np.arange(full.shape[1])[None] > lo.shape[1] + 4) & (np.arange(full.shape[1])[None] < full.shape[1] - 3))
    top = np.argwhere((np.arange(ns)[:, None] < ns_face + 60) & (np.arange(ns)[:, None] > 20) & (np.arange(full.shape[1])[None] > full.shape[1] - 44))
    pick = np.concatenate([outer[rng.integers(0, len(outer), int(sprinkles * 0.55))], top[rng.integers(0, len(top), int(sprinkles * 0.45))]])
    pts, z = full[pick[:, 0], pick[:, 1]] - center, nrm[pick[:, 0], pick[:, 1]]
    pts = pts + z * 0.004
    loose = 34
    g, q = rng.uniform(0, k.TAU, loose), rng.uniform(0.0, 0.3, loose) ** 1.0
    lp = np.stack([LENGTH * 0.42 + q * np.cos(g) * 0.8 + 0.12, 0.3 * np.sin(g) + rng.normal(0, 0.12, loose), np.full(loose, 0.007)], 1)
    pts, z = np.concatenate([pts, lp]), np.concatenate([z, np.tile([0, 0, 1.0], (loose, 1))])
    any_dir = rng.normal(size=pts.shape)
    x = any_dir - z * (any_dir * z).sum(1, keepdims=True)
    x += z * 0.25 * rng.normal(size=(len(x), 1)) * np.linalg.norm(x, axis=1, keepdims=True)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    yv = np.cross(z, x)
    yv /= np.linalg.norm(yv, axis=1, keepdims=True)
    k.instance(collection, "cake.sprinkles", protos, pts, k.basis_euler(x, yv, np.cross(x, yv)), rng.uniform(0.8, 1.15, len(pts)), parent=root, seed=seed)

    # Crumbs.
    n = 46
    g, q = rng.uniform(0, k.TAU, n), np.abs(rng.normal(0, 1, n))
    pts = np.stack([np.cos(g) * (0.3 + 0.17 * q) - 0.12, np.sin(g) * (0.36 + 0.08 * q), np.full(n, 0.006)], 1)
    k.instance(collection, "cake.crumbs", food.crumb_objects(collection, food.crumb_material((0.42, 0.22, 0.07), (0.56, 0.34, 0.12)), seed, flake=0), pts, rng.uniform(0, k.TAU, (n, 3)),
               rng.uniform(0.25, 0.95, n) ** 1.3, parent=root, seed=seed)

    foot = np.array([0.52 * math.cos(WEDGE) + 0.02, LAYERS[4] - 0.06, 0.52 * math.sin(WEDGE)]) - center
    root["flame"] = candle(collection, foot, (-0.42, 0.16), lit=lit, parent=root)
    return root
