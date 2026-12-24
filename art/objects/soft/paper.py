"""Sheets and cloth: `letter` (folded in three), `envelope` (with an exam strip), `notebook`, `napkin`.

Nothing carries readable text. `build(kind=...)` picks one. Origin at the centre, on the table.
"""
import math

import numpy as np

from . import _kit as k


def _grid(width, height, nu, nv):
    u, v = np.linspace(-0.5, 0.5, nu), np.linspace(-0.5, 0.5, nv)
    U, V = np.meshgrid(u, v, indexing="ij")
    return U * width, V * height


def _noise(x, y, f, seed, octaves=3, stretch=(1, 1)):
    p = np.stack([x * f * stretch[0], y * f * stretch[1], x * 0 + seed * 1.7], -1).reshape(-1, 3)
    return k.fbm(p, octaves, seed=seed).reshape(np.shape(x))


def _paper_material(name, tone=(0.6, 0.58, 0.535), rough=0.88, fibre=0.10):
    """Uncoated stock. `ink` darkens, `crease` marks folds, both per vertex."""
    s = k.Shader(name)
    cloud = s.noise(3.2, 7, 0.62)
    fine = s.noise(95, 5, 0.7)
    low = tuple(c * f for c, f in zip(tone, (0.975, 0.96, 0.925)))
    color = s.mix(s.step(cloud, 0.3, 0.72), tone, low)
    color = s.hsv(color, v=s.step(fine, 0.28, 0.72, 0.95, 1.03))
    fleck = s.step(s.noise(60, 2, 0.5, 0.6, vector=s.stretch((1, 0.25, 1))), 0.72, 0.78)
    color = s.mix(s.mul(fleck, 0.28), color, tuple(c * 0.6 for c in tone))
    color = s.mix(s.mul(s.attr("crease"), s.step(fine, 0.25, 0.65, 0.12, 0.5)), color, tuple(min(1, c * 1.22) for c in tone))
    color = s.mix(s.attr("ink"), color, (0.1, 0.095, 0.1))
    s.set(Base_Color=color, Roughness=rough, Normal=s.bump(s.add(fine, s.mul(s.noise(9, 4), 0.6)), fibre, 0.005), Specular_IOR_Level=0.25)
    return s


def _finish(s, glow=0.12, tint=(0.8, 0.74, 0.62)):
    """A sheet lets some light through; a closed solid would not."""
    back = s.node("BsdfTranslucent", {"Color": tint}).outputs[0]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: glow, 1: s.bsdf.outputs[0], 2: back}).outputs[0])
    return s.mat


def _sheet(collection, name, x, y, z, material, parent, crease=None, ink=None, thick=0.0016):
    zero = np.zeros(x.size)
    ob = k.mesh_object(collection, name, np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(*x.shape), material,
                       {"crease": zero if crease is None else crease.ravel(), "ink": zero if ink is None else ink.ravel()}, parent=parent)
    m = ob.modifiers.new("thickness", "SOLIDIFY")
    m.thickness, m.offset = thick, -1
    return ob


def letter(collection, seed=2, lift=1.0, size=(1.48, 2.1)):
    """Sheet (A5 by default, `size` in units) opened after being folded in three: the ends still want to close."""
    root = k.empty(collection, "letter")
    wide, tall = size
    x, y = _grid(wide, tall, 380, 640)
    third = tall / 6
    crease = np.zeros_like(x)
    bow = lambda d, slope: slope * (np.sqrt(np.maximum(d, 0) ** 2 + 0.02 ** 2) - 0.02) * (1 - 0.17 * np.maximum(d, 0))
    top, low = y - third, -y - third
    skew = 1 + 0.2 * x
    z = lift * (bow(top, 0.36) * skew * (top > 0) + bow(low, 0.24) * (2 - skew) * (low > 0))
    z += 0.05 * np.maximum(1 - (y / third) ** 2, 0) * (1 + 0.4 * x)
    for line in (third, -third):
        near = y - line + 0.004 * _noise(x, y * 0, 4, seed)
        crease = np.maximum(crease, np.exp(-(near / 0.007) ** 2) * np.clip(0.75 + 0.5 * _noise(x, y * 0 + line, 14, seed + 1), 0.15, 1))
        z -= 0.004 * np.exp(-(near / 0.012) ** 2)
    z += 0.010 * _noise(x, y, 0.8, seed + 2) + 0.0022 * _noise(x, y, 4, seed + 3)
    corner = np.maximum(x / wide * 2 + y / tall * 2 - 1.8, 0)
    z += 0.5 * corner ** 1.6
    # One rule to sign on.
    ink = 0.62 * (np.abs(y + tall * 0.36) < 0.0042) * (np.abs(x - wide * 0.16) < wide * 0.22)
    z = z - z.min() + 0.002
    _sheet(collection, "letter.sheet", x, y, z, _finish(_paper_material("letter")), root, np.clip(crease, 0, 1), ink)
    return root


def _heartbeat(t):
    """One beat of a heart trace, t in 0..1. A drawing, not anybody's record."""
    g = lambda c, w, h: h * np.exp(-((t - c) / w) ** 2)
    return g(0.2, 0.028, 0.12) + g(0.345, 0.010, -0.13) + g(0.37, 0.011, 1.0) + g(0.397, 0.012, -0.26) + g(0.6, 0.048, 0.25)


def _strip(collection, width, height, parent, seed):
    """Exam paper: pale grid and three rows of trace."""
    s = _paper_material("exam", (0.66, 0.6, 0.55), 0.55, 0.05)
    base = s.bsdf.inputs["Base Color"].links[0].from_socket
    xyz = s.node("SeparateXYZ", {0: s.coord}).outputs
    lines = 0.0
    for step, half, strength in ((0.05, 0.0016, 0.75), (0.01, 0.0007, 0.22)):
        for axis in (0, 1):
            m = s.math("PINGPONG", xyz[axis], step / 2)
            lines = s.math("MAXIMUM", lines, s.mul(s.step(m, half * 1.7, half * 0.6), strength))
    s.set(Base_Color=s.mix(s.mul(lines, 0.62), base, (0.5, 0.17, 0.13)))
    x, y = _grid(width, height, 260, 260)
    z = 0.014 * (x / width * 2) ** 2 + 0.007 * _noise(x, y, 0.9, seed) + 0.055 * k.smoothstep(0.3 * height, 0.5 * height, y) ** 2
    ob = _sheet(collection, "exam.sheet", x, y, z, _finish(s, 0.06), parent)
    ink = k.Shader("trace")
    ink.set(Base_Color=(0.016, 0.017, 0.022), Roughness=0.6)
    for row in range(3):
        px = np.linspace(-width / 2 + 0.07, width / 2 - 0.05, 1500)
        beat = px / 0.235 + row * 0.17
        gain = (0.2, -0.13, 0.24)[row]
        py = height * (0.33 - 0.27 * row) + gain * _heartbeat(np.mod(beat, 1)) + 0.0025 * k.fbm(np.stack([px * 40, px * 0 + row, px * 0], 1), 3, seed=row)
        d = np.gradient(np.stack([px, py], 1), axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        w = 0.0042
        lx, ly = np.stack([px - d[:, 1] * w, px + d[:, 1] * w], 1), np.stack([py + d[:, 0] * w, py - d[:, 0] * w], 1)
        pz = 0.014 * (lx / width * 2) ** 2 + 0.007 * _noise(lx, ly, 0.9, seed) + 0.055 * k.smoothstep(0.3 * height, 0.5 * height, ly) ** 2 + 0.0012
        k.mesh_object(collection, "exam.trace", np.stack([lx, ly, pz], -1).reshape(-1, 3), k.grid_faces(1500, 2, flip=True), ink.mat, parent=ob)
    return ob


def envelope(collection, seed=6, kraft=(0.27, 0.175, 0.1)):
    """Brown exam envelope, flap open towards +Y, with the strip half out."""
    root = k.empty(collection, "envelope")
    width, height = 1.62, 2.29
    stock = _paper_material("kraft", kraft, 0.8, 0.14)
    material = _finish(stock, 0.05, (0.5, 0.3, 0.14))

    def panel(name, x, y, base, crease=None, bump=0.03):
        edge = np.minimum(width / 2 - np.abs(x), 0.06) / 0.06
        z = base + bump * np.sqrt(np.clip(edge, 0, 1)) * (0.6 + 0.6 * np.clip(0.5 - np.abs(y) / height, 0, 1)) + 0.008 * _noise(x, y, 1.2, seed) + 0.002 * _noise(x, y, 5, seed + 1)
        return _sheet(collection, name, x, y, np.maximum(z, 0.002), material, root, crease, thick=0.003)

    x, y = _grid(width, height, 240, 320)
    panel("envelope.back", x, y, 0.0, bump=0.0)
    strip = _strip(collection, 1.36, 1.9, root, seed)
    strip.location, strip.rotation_euler.z = (0.03, 0.78, 0.034), math.radians(-3.2)
    # Front panel stops at a shallow throat so that the sheet shows.
    x, y = _grid(width, height, 240, 320)
    t = (y / height + 0.5)
    throat = height * (0.93 - 0.07 * np.clip(1 - np.abs(x / width * 2) ** 2.4, 0, 1))
    y = -height / 2 + t * throat
    seam = np.exp(-(((np.abs(x) - width / 2 + 0.17 - 0.1 * t)) / 0.006) ** 2) * 0.8
    panel("envelope.front", x, y, 0.024, seam, 0.045)
    # Flap, folded back flat.
    u, v = _grid(1, 1, 240, 90)
    v = v + 0.5
    reach = 0.42 * (1 - 0.35 * np.abs(u * 2) ** 6)
    taper = 1 - 0.16 * v ** 1.2
    x, y = u * width * taper, height / 2 + v * reach
    z = 0.004 + 0.012 * v ** 2 * (1 + 0.5 * u) + 0.002 * _noise(x, y, 2, seed + 4)
    glue = 0.6 * k.smoothstep(0.72, 0.78, v) * k.smoothstep(0.96, 0.92, v)
    _sheet(collection, "envelope.flap", x, y, z, material, root, np.maximum(np.exp(-(v / 0.02) ** 2), glue * 0.8), thick=0.003)
    return root


def notebook(collection, seed=3, size=(1.05, 1.5)):
    """Sewn pocket notebook open on two ruled, empty pages. `size` is one page, in units."""
    root = k.empty(collection, "notebook")
    w, h = size
    page = _paper_material("page", (0.6, 0.565, 0.495))
    base = page.bsdf.inputs["Base Color"].links[0].from_socket
    xyz = page.node("SeparateXYZ", {0: page.coord}).outputs
    row = page.math("PINGPONG", page.add(xyz[1], 0.035), 0.0375)
    ruled = page.mul(page.step(row, 0.0035, 0.0012), page.step(page.math("ABSOLUTE", xyz[1]), h * 0.415, h * 0.41))
    ruled = page.mul(ruled, page.step(page.noise(14, 3), 0.25, 0.5, 0.55, 1.0))
    page.set(Base_Color=page.mix(page.mul(ruled, 0.42), base, (0.2, 0.25, 0.3)))
    page = _finish(page, 0.05)

    cover = k.Shader("cover")
    grain = cover.noise(120, 3, 0.6)
    cover.set(Base_Color=cover.mix(cover.noise(5, 5), (0.018, 0.02, 0.022), (0.036, 0.038, 0.04)), Roughness=0.72, Normal=cover.bump(grain, 0.35, 0.004))
    x, y = _grid(w * 2 + 0.09, h + 0.08, 260, 160)
    z = 0.012 + 0.03 * np.exp(-(x / 0.07) ** 2)
    ob = k.mesh_object(collection, "notebook.cover", np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(*x.shape), cover.mat, parent=root)
    m = ob.modifiers.new("thickness", "SOLIDIFY")
    m.thickness, m.offset = 0.02, 0

    edge = k.Shader("page.edges")
    leaves = edge.noise(1, 5, 0.7, vector=edge.stretch((0.6, 0.6, 150)))
    edge.set(Base_Color=edge.ramp(leaves, [(0.3, (0.3, 0.27, 0.21)), (0.6, (0.6, 0.55, 0.45))]), Roughness=0.9)

    def block(side, thick, order, curl):
        """`side` is -1 or 1. Leaves dive into the gutter and lie flat at the fore edge."""
        u, v = np.linspace(0, 1, 260), np.linspace(-0.5, 0.5, 300)
        U, V = np.meshgrid(u, v, indexing="ij")
        dive = (1 - 0.62 * np.exp(-U / 0.05)) * (1 + 0.6 * np.exp(-((U - 0.15) / 0.13) ** 2))
        z = 0.03 + thick * dive * (1 - 0.1 * U) - 0.004 * order
        z += curl * k.smoothstep(0.55, 1.0, U + 0.35 * V * side) ** 2
        x = side * (0.0008 + U * (w - 0.012 * order))
        y = V * (h - 0.004 * order)
        z += (0.006 * _noise(x, y, 1.1, seed + order) + 0.0012 * _noise(x, y, 5, seed + order + 1)) * k.smoothstep(0, 0.2, U)
        return x, y, z

    for side, thick in ((-1, 0.075), (1, 0.105)):
        x, y, z = block(side, thick, 1, 0.0)
        flip = side < 0
        faces = k.grid_faces(*x.shape, flip=flip)
        k.mesh_object(collection, "notebook.leaves", np.stack([x, y, z], -1).reshape(-1, 3), faces, page, {"crease": np.zeros(x.size), "ink": np.zeros(x.size)}, parent=root)
        for pick in ((slice(None), 0), (slice(None), -1), (-1, slice(None))):
            top = np.stack([x[pick], y[pick], z[pick]], 1)
            low = top.copy()
            low[:, 2] = 0.022
            k.mesh_object(collection, "notebook.edge", np.stack([top, low], 1).reshape(-1, 3), k.grid_faces(len(top), 2), edge.mat, parent=root)
        x, y, z = block(side, thick, 0, 0.16 if side > 0 else 0.02)
        k.mesh_object(collection, "notebook.page", np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(*x.shape, flip=flip), page, {"crease": np.zeros(x.size), "ink": np.zeros(x.size)}, parent=root)
    return root


def _linen_material(tone):
    s = k.Shader("linen")
    warp = s.noise(1, 3, 0.6, vector=s.stretch((230, 9, 9)))
    weft = s.noise(1, 3, 0.6, vector=s.stretch((9, 230, 9)))
    slub = s.math("MAXIMUM", s.step(s.noise(1, 2, vector=s.stretch((90, 2.2, 1))), 0.66, 0.8), s.step(s.noise(1, 2, vector=s.stretch((2.2, 90, 1))), 0.66, 0.8))
    weave = s.math("MULTIPLY_ADD", s.add(warp, weft), 0.5, 0.0)
    broad = s.noise(4, 5)
    color = s.mix(broad, tuple(c * 0.86 for c in tone), tone)
    color = s.hsv(color, v=s.add(s.step(weave, 0.32, 0.68, 0.8, 1.08), s.mul(slub, 0.16)))
    s.set(Base_Color=color, Roughness=0.95, Sheen_Weight=0.2, Sheen_Roughness=0.6, Specular_IOR_Level=0.2,
          Normal=s.bump(s.add(weave, s.add(s.mul(slub, 0.5), s.mul(s.attr("stitch"), 0.8))), 0.55, 0.008))
    return s.mat


def _slack(x, y, seed, count=16):
    """Soft ridges of washed cloth: long, slightly curved, steeper on one side, fading at both ends."""
    rng = np.random.default_rng(seed)
    z = np.zeros_like(x)
    bend = 0.05 * _noise(x, y, 1.3, seed, 2)
    for i in range(count):
        px, py = rng.uniform(-0.85, 0.85, 2)
        turn = (0.7 if i % 3 else 2.2) + rng.normal(0, 0.35)
        u = (x - px) * math.cos(turn) + (y - py) * math.sin(turn)
        v = -(x - px) * math.sin(turn) + (y - py) * math.cos(turn) + bend + rng.normal(0, 0.25) * u * u
        reach, near, far = rng.uniform(0.3, 0.85), rng.uniform(0.02, 0.05), rng.uniform(0.08, 0.2)
        side = np.where(v > 0, v / near, -v / far)
        z += rng.uniform(0.008, 0.027) * np.exp(-np.sqrt(side ** 2 + 0.12) + 0.35) * np.exp(-(u / reach) ** 4)
    return z


def napkin(collection, seed=5, tone=(0.40, 0.375, 0.33), side=1.8):
    """Linen folded in four by hand: two soft folds, two sides where the hems show."""
    root = k.empty(collection, "napkin")
    material = _linen_material(tone)
    n = 420
    rng = np.random.default_rng(seed)
    for layer in range(4):
        x, y = _grid(side, side, n, n)
        u, v = x / side + 0.5, y / side + 0.5
        slack = _slack(x, y, seed + 30, 16) * (0.35 + 0.65 * layer / 3)
        # Folds sit at -X and -Y. The free hems wander, so they cross and hide one another in places.
        drift = 0.012 * (3 - layer)
        x = x + u * (drift * rng.uniform(0.2, 1.3) + 0.05 * _noise(y, y * 0 + layer, 0.9, seed + layer)) - 0.03 * (1 - u) * _noise(y, y * 0, 1.2, seed + 7) ** 2
        y = y + v * (drift * rng.uniform(0.2, 1.3) + 0.05 * _noise(x, x * 0 + layer, 0.9, seed + layer + 4))
        away = np.minimum(1 - u, 1 - v) * side
        roll = np.sqrt(np.clip(np.minimum(u, v) / 0.02, 0, 1))
        hem = np.maximum(np.exp(-((1 - u - 0.05) / 0.0035) ** 2), np.exp(-((1 - v - 0.05) / 0.0035) ** 2))
        double = np.maximum(k.smoothstep(0.94, 0.955, u), k.smoothstep(0.94, 0.955, v))
        z = (0.01 + 0.015 * layer) * roll + 0.004 * double * (1 + 0.6 * layer)
        z -= 0.009 * k.smoothstep(0.014, 0.0, away) + 0.003 * hem
        z += slack + (0.02 * _noise(x, y, 0.9, seed + 11) + 0.0016 * _noise(x, y, 9, seed + 13)) * k.smoothstep(0, 0.15, np.minimum(u, v)) * (0.4 + 0.2 * layer)
        if layer == 3:
            z += 0.0035 * np.exp(-np.abs((u - 0.5) + 0.006 * _noise(x * 0, y, 2, seed)) / 0.012)
        k.mesh_object(collection, "napkin.layer", np.stack([x, y, np.maximum(z, 0.002)], -1).reshape(-1, 3), k.grid_faces(n, n), material,
                      {"stitch": (hem * (0.5 + 0.5 * np.sin((x + y) * 210))).ravel()}, parent=root)
    return root


KINDS = {"letter": letter, "envelope": envelope, "notebook": notebook, "napkin": napkin}


def build(collection, kind="letter", **options):
    return KINDS[kind](collection, **options)
