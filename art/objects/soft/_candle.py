"""A thin birthday candle, lit or just blown out. The flame is a separate glowing object, "cake.flame"."""

import math

import numpy as np

from . import _kit as k


def _wax_material():
    s = k.Shader("candle.wax")
    band = s.step(s.math("SINE", s.attr("spiral")), 0.35, 0.6)
    s.set(
        Base_Color=s.mix(band, (0.72, 0.68, 0.6), (0.62, 0.3, 0.055)),
        Roughness=0.34,
        Normal=s.bump(s.noise(40, 3), 0.1, 0.004),
        Coat_Weight=0.2,
        Coat_Roughness=0.2,
    )
    s.scatter(0.9, (1.0, 0.7, 0.4), 0.035)
    return s.mat


def _flame_material():
    s = k.Shader("candle.flame")
    t = s.attr("rise")
    color = s.ramp(
        t,
        [
            (0.0, (0.02, 0.05, 0.5)),
            (0.14, (0.5, 0.2, 0.06)),
            (0.4, (1.0, 0.5, 0.12)),
            (0.75, (1.0, 0.62, 0.2)),
            (1.0, (1.0, 0.34, 0.05)),
        ],
    )
    power = s.ramp(t, [(0.0, (0.05,) * 3), (0.2, (0.35,) * 3), (0.5, (1.0,) * 3), (1.0, (0.45,) * 3)])
    glow = s.node("Emission", {"Color": color, "Strength": s.mul(power, 9)})
    clear = s.node("BsdfTransparent")
    facing = s.node("LayerWeight", {"Blend": 0.35}).outputs["Facing"]
    s.plug(
        s.output.inputs[0],
        s.node("MixShader", {0: s.step(facing, 0.35, 1.0, 0.0, 0.95), 1: glow.outputs[0], 2: clear.outputs[0]}).outputs[
            0
        ],
    )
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
    run = (
        np.exp(-(((a - 1.9 + 0.3 * np.sin(h * 9)) / 0.42) ** 2))
        * k.smoothstep(height - 0.27, height - 0.2, h)
        * (0.55 + 0.45 * np.exp(-(((h - height + 0.235) / 0.03) ** 2)))
    )
    v = v + radial * (0.5 * run * (h < height - 0.01))[:, None]
    k.mesh_object(
        collection, "candle", v, f, _wax_material(), {"spiral": np.where(run > 0.25, -1.5, twist)}, parent=parent
    )
    top = np.asarray(foot) + axis * (height - 0.012)
    u = np.linspace(0, 1, 16)
    wick = top + np.stack([0.022 * u**2, -0.012 * u**2, 0.062 * u - 0.008 * u**3], 1) + axis * 0.0
    v, f = k.tube(wick, 0.0052 - 0.0012 * u, 8)
    k.mesh_object(
        collection, "candle.wick", v, f, _wick_material(lit), {"tip": np.repeat(np.r_[0, u, 1], 8)}, parent=parent
    )
    if lit:
        u = np.linspace(0, 1, 60)
        shape = k.spline(
            [(0, 0.004), (0.08, 0.02), (0.25, 0.037), (0.42, 0.036), (0.65, 0.022), (0.85, 0.008), (1, 0.0006)], u
        )
        base = wick[6] + np.array([0, 0, -0.012])
        # A draught bends it, otherwise from above it is only a dot.
        bent = u**1.4
        spine = base + np.stack([-0.13 * bent + 0.005 * np.sin(u * 6), 0.085 * bent, 0.2 * u - 0.03 * u * u], 1)
        v, f = k.tube(spine, shape, 32)
        flame = k.mesh_object(
            collection, "cake.flame", v, f, _flame_material(), {"rise": np.repeat(np.r_[0, u, 1], 32)}, parent=parent
        )
        flame.visible_shadow = False
    return [float(c) for c in top + (-0.03, 0.02, 0.12)]
