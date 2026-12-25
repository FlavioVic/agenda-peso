"""A thin birthday candle, lit or just blown out. The flame is a separate glowing object, "cake.flame"."""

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
    facing = s.node("LayerWeight", {"Blend": 0.35}).outputs["Facing"]
    # White hot inside, amber where it thins out: over a white plate a yellow flame turns green.
    core = s.ramp(
        t, [(0.0, (0.1, 0.12, 0.5)), (0.12, (1.0, 0.6, 0.3)), (0.3, (1.0, 0.92, 0.75)), (1.0, (1.0, 0.5, 0.16))]
    )
    color = s.mix(s.step(facing, 0.1, 0.75), core, (1.0, 0.36, 0.08))
    power = s.ramp(
        t, [(0.0, (0.02,) * 3), (0.12, (0.3,) * 3), (0.35, (1.0,) * 3), (0.7, (0.5,) * 3), (1.0, (0.16,) * 3)]
    )
    glow = s.node("Emission", {"Color": color, "Strength": s.mul(power, s.step(facing, 0.0, 0.7, 7, 1.1))})
    clear = s.node("BsdfTransparent")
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


def candle(collection, foot, towards, height=0.62, lit=True, parent=None):
    """Thin twisted candle from `foot`, pointing `towards` (x, y, z). A draught blows the flame the same way."""
    axis = np.asarray(towards) / np.linalg.norm(towards)
    along = np.array([axis[0], axis[1], 0.0]) / max(np.hypot(axis[0], axis[1]), 1e-6)
    n, sides = 170, 40
    t = np.linspace(-0.12, height, n)
    path = np.asarray(foot) + t[:, None] * axis
    r = np.full(n, 0.031)
    r[-1], r[-2], r[-3], r[-4] = 0.004, 0.0195, 0.025, 0.029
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
    wick = top + axis * (0.045 * u)[:, None] + np.stack([0 * u, 0 * u, 0.03 * u**2], 1)
    v, f = k.tube(wick, 0.0052 - 0.0012 * u, 8)
    k.mesh_object(
        collection, "candle.wick", v, f, _wick_material(lit), {"tip": np.repeat(np.r_[0, u, 1], 8)}, parent=parent
    )
    if lit:
        u = np.linspace(0, 1, 60)
        shape = k.spline(
            [(0, 0.006), (0.08, 0.028), (0.25, 0.05), (0.42, 0.049), (0.65, 0.031), (0.85, 0.012), (1, 0.0008)], u
        )
        base = wick[6] + np.array([0, 0, -0.012])
        # Straight up it would be a dot for a camera that looks straight down.
        side = np.array([-along[1], along[0], 0.0])
        spine = base + (0.25 * u**1.15)[:, None] * along + (0.012 * np.sin(u * 5))[:, None] * side
        spine = spine + np.stack([0 * u, 0 * u, 0.15 * u - 0.03 * u * u], 1)
        v, f = k.tube(spine, shape, 32)
        flame = k.mesh_object(
            collection, "cake.flame", v, f, _flame_material(), {"rise": np.repeat(np.r_[0, u, 1], 32)}, parent=parent
        )
        flame.visible_shadow = False
    return [float(c) for c in top + along * 0.11 + (0, 0, 0.1)]
