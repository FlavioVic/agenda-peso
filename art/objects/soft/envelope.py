"""Brown exam envelope with a strip of paper half out: a pale grid and a trace that belongs to nobody."""

import math

import numpy as np

from . import _kit as k
from . import _paper as paper


def _heartbeat(t):
    """One beat of a heart trace, t in 0..1. A drawing, not anybody's record."""
    g = lambda c, w, h: h * np.exp(-(((t - c) / w) ** 2))
    return (
        g(0.2, 0.028, 0.12)
        + g(0.345, 0.010, -0.13)
        + g(0.37, 0.011, 1.0)
        + g(0.397, 0.012, -0.26)
        + g(0.6, 0.048, 0.25)
    )


def _strip(collection, width, height, parent, seed):
    """Exam paper: pale grid and three rows of trace."""
    s = paper.stock("exam", (0.66, 0.6, 0.55), 0.55, 0.05)
    base = paper.base_color(s)
    xyz = s.node("SeparateXYZ", {0: s.coord}).outputs
    lines = 0.0
    for step, half, strength in ((0.05, 0.0016, 0.75), (0.01, 0.0007, 0.22)):
        for axis in (0, 1):
            m = s.math("PINGPONG", xyz[axis], step / 2)
            lines = s.math("MAXIMUM", lines, s.mul(s.step(m, half * 1.7, half * 0.6), strength))
    s.set(Base_Color=s.mix(s.mul(lines, 0.62), base, (0.5, 0.17, 0.13)))
    x, y = paper.grid(width, height, 260, 260)
    z = (
        0.014 * (x / width * 2) ** 2
        + 0.007 * paper.waves(x, y, 0.9, seed)
        + 0.055 * k.smoothstep(0.3 * height, 0.5 * height, y) ** 2
    )
    ob = paper.sheet(collection, "exam.sheet", x, y, z, paper.let_light_through(s, 0.06), parent)
    ink = k.Shader("trace")
    ink.set(Base_Color=(0.016, 0.017, 0.022), Roughness=0.6)
    for row in range(3):
        px = np.linspace(-width / 2 + 0.07, width / 2 - 0.05, 3000)
        beat = px / 0.235 + row * 0.17
        gain = (0.2, -0.13, 0.24)[row]
        py = (
            height * (0.33 - 0.27 * row)
            + gain * _heartbeat(np.mod(beat, 1))
            + 0.0025 * k.fbm(np.stack([px * 40, px * 0 + row, px * 0], 1), 3, seed=row)
        )
        d = np.gradient(np.stack([px, py], 1), axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        w = 0.0021
        lx, ly = np.stack([px - d[:, 1] * w, px + d[:, 1] * w], 1), np.stack([py + d[:, 0] * w, py - d[:, 0] * w], 1)
        pz = (
            0.014 * (lx / width * 2) ** 2
            + 0.007 * paper.waves(lx, ly, 0.9, seed)
            + 0.055 * k.smoothstep(0.3 * height, 0.5 * height, ly) ** 2
            + 0.0012
        )
        k.mesh_object(
            collection,
            "exam.trace",
            np.stack([lx, ly, pz], -1).reshape(-1, 3),
            k.grid_faces(3000, 2, flip=True),
            ink.mat,
            parent=ob,
        )
    return ob


def build(collection, seed=6, kraft=(0.27, 0.175, 0.1)):
    """Brown exam envelope, flap open towards +Y, with the strip half out."""
    root = k.empty(collection, "envelope")
    width, height = 1.62, 2.29
    stock = paper.stock("kraft", kraft, 0.8, 0.14)
    material = paper.let_light_through(stock, 0.05, (0.5, 0.3, 0.14))

    def panel(name, x, y, base, crease=None, bump=0.03):
        edge = np.minimum(width / 2 - np.abs(x), 0.06) / 0.06
        z = (
            base
            + bump * np.sqrt(np.clip(edge, 0, 1)) * (0.6 + 0.6 * np.clip(0.5 - np.abs(y) / height, 0, 1))
            + 0.008 * paper.waves(x, y, 1.2, seed)
            + 0.002 * paper.waves(x, y, 5, seed + 1)
        )
        return paper.sheet(collection, name, x, y, np.maximum(z, 0.002), material, root, crease, thick=0.003)

    x, y = paper.grid(width, height, 240, 320)
    panel("envelope.back", x, y, 0.0, bump=0.0)
    strip = _strip(collection, 1.36, 1.9, root, seed)
    strip.location, strip.rotation_euler.z = (0.03, 0.78, 0.034), math.radians(-3.2)
    # Front panel stops at a shallow throat so that the sheet shows.
    x, y = paper.grid(width, height, 240, 320)
    t = y / height + 0.5
    throat = height * (0.93 - 0.07 * np.clip(1 - np.abs(x / width * 2) ** 2.4, 0, 1))
    y = -height / 2 + t * throat
    seam = np.exp(-(((np.abs(x) - width / 2 + 0.17 - 0.1 * t) / 0.006) ** 2)) * 0.8
    panel("envelope.front", x, y, 0.024, seam, 0.045)
    # Flap, folded back flat.
    u, v = paper.grid(1, 1, 240, 90)
    v = v + 0.5
    reach = 0.42 * (1 - 0.35 * np.abs(u * 2) ** 6)
    taper = 1 - 0.16 * v**1.2
    x, y = u * width * taper, height / 2 + v * reach
    z = 0.004 + 0.012 * v**2 * (1 + 0.5 * u) + 0.002 * paper.waves(x, y, 2, seed + 4)
    glue = 0.6 * k.smoothstep(0.72, 0.78, v) * k.smoothstep(0.96, 0.92, v)
    paper.sheet(
        collection,
        "envelope.flap",
        x,
        y,
        z,
        material,
        root,
        np.maximum(np.exp(-((v / 0.02) ** 2)), glue * 0.8),
        thick=0.003,
    )
    return root
