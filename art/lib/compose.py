"""The picture the browser draws: layers in, graded photograph out.

This file is the reference for the stage shader. Every function maps one to one to GLSL ES 3.00:
only per-pixel arithmetic, no neighbours, no random generator but `hash01`. Lengths are
centimetres on the table, angles come from `light.json`, colours are linear until `film`.
"""

import json
import math
from pathlib import Path

import numpy as np

from .camera import CONFIG, HEIGHT_MAX_CM, Frame, frame

LIGHT = json.loads((Path(__file__).parents[1] / "light.json").read_text())
SCALE = {"amb": 0.25, "key": 1.0, "glow": 1.0}
GAMMA = 2.2
EXPOSURE = 1.0
TEXT_MARGIN_CM = 1.2


def decode(pixels: np.ndarray, layer: str) -> np.ndarray:
    return (pixels.astype(np.float32) / 255) ** GAMMA * SCALE[layer]


def encode(linear: np.ndarray, layer: str) -> np.ndarray:
    return np.clip(np.clip(linear / SCALE[layer], 0, 1) ** (1 / GAMMA) * 255 + 0.5, 0, 255).astype(np.uint8)


# ---- small shader vocabulary ----


def smoothstep(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hash01(x, y, seed: int):
    """Integer hash to 0..1, identical in numpy and in GLSL `uint` arithmetic."""
    x, y = np.asarray(x).astype(np.int64).astype(np.uint32), np.asarray(y).astype(np.int64).astype(np.uint32)
    with np.errstate(over="ignore"):
        h = (x * np.uint32(0x9E3779B1)) ^ (y * np.uint32(0x85EBCA77)) ^ np.uint32(seed * 0xC2B2AE3D & 0xFFFFFFFF)
        h = (h ^ (h >> np.uint32(15))) * np.uint32(0x2C1B3C6D)
        h = (h ^ (h >> np.uint32(12))) * np.uint32(0x297A2D39)
        h = h ^ (h >> np.uint32(15))
    return h.astype(np.float32) / 4294967296.0


def value_noise(x, y, seed: int):
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    low = hash01(ix, iy, seed) * (1 - fx) + hash01(ix + 1, iy, seed) * fx
    high = hash01(ix, iy + 1, seed) * (1 - fx) + hash01(ix + 1, iy + 1, seed) * fx
    return low * (1 - fy) + high * fy


# ---- the window ----

PANE_ACROSS_CM = 22.0
PANE_ALONG_CM = 15.0
BAR_CM = 0.95
CROSSING_CM = (7.5, 5.0)
LEAVES = 22
BEND_MAX = 1.1


def _bar(v, center, width, soft):
    return 1 - smoothstep(center - width / 2 - soft, center - width / 2 + soft, v) * (
        1 - smoothstep(center + width / 2 - soft, center + width / 2 + soft, v)
    )


def _between(v, low, high, soft):
    return smoothstep(low - soft, low + soft, v) * (1 - smoothstep(high - soft, high + soft, v))


def leaves(x, y, light: dict, time: float):
    """Shadow of two twigs outside the window: 1 in the open, 0 under a leaf.

    They always reach in from the top right, slide a little with the sun and stretch when it is low.
    """
    azimuth, elevation = math.radians(light["azimuth"]), math.radians(light["elevation"])
    sx, sy = math.cos(azimuth), math.sin(azimuth)
    stretch = min(1 / math.sin(elevation), 1.9) - 1
    sway = math.sin(time * 2 * math.pi / 7.1)
    x, y = x + 2.5 * sx, y - 2.0 * sy + 1.5
    # Undo the stretch along the ray, so leaves are written at their own size.
    pull = ((x - 14) * sx + (y - 12) * sy) * (1 / (1 + 0.55 * stretch) - 1)
    x, y = x + pull * sx, y + pull * sy

    open_sky = np.ones_like(x)
    for i in range(LEAVES):
        twig = i % 2
        r = [float(hash01(i, k, 23)) for k in range(5)]
        t = (i // 2 + 0.5) / (LEAVES // 2)
        heading = (3.42 if twig == 0 else 3.95) + 0.25 * t + 0.012 * sway
        reach = (19 if twig == 0 else 15) * t
        flutter = math.sin(time * 2 * math.pi / 5.3 + i * 1.9)
        side = 1 if (i // 2) % 2 else -1
        turn = heading + side * (0.75 + 0.5 * r[0]) + 0.05 * flutter
        length, width = (1.9 + 1.1 * r[1]) * (1 - 0.35 * t), (0.62 + 0.30 * r[2]) * (1 - 0.25 * t)
        cx = 17 + math.cos(heading) * reach + math.cos(turn) * length + (r[3] - 0.5) * 0.8 + 0.22 * sway * t
        cy = (13.5 if twig == 0 else 17) + math.sin(heading) * reach + math.sin(turn) * length + 0.10 * flutter
        c, s = math.cos(turn), math.sin(turn)
        u = ((x - cx) * c + (y - cy) * s) / length
        v = -(x - cx) * s + (y - cy) * c
        soft = 0.55 + 0.45 * r[4]
        open_sky = open_sky * smoothstep(-soft, soft, np.abs(v) - width * (1 - u * u))
    return open_sky


def text_edge(light: dict, orientation: str, box: dict | None = None):
    """The slanted line where the wall ends: unit normal towards the light, and its offset.

    The offset clears the four corners of the text by `TEXT_MARGIN_CM`.
    """
    f = frame(orientation)
    box = box or CONFIG["text"][orientation]
    tilt = math.radians(light["edge"][orientation])
    normal = (math.cos(tilt), -math.sin(tilt)) if orientation == "landscape" else (-math.sin(tilt), math.cos(tilt))
    corners = [
        (
            f.center[0] + (px - 0.5) * f.width * f.cm_per_px,
            f.center[1] - (py - 0.5) * f.height * f.cm_per_px,
        )
        for px in (box["left"], box["right"])
        for py in (box["top"], box["bottom"])
    ]
    return normal, max(x * normal[0] + y * normal[1] for x, y in corners) + TEXT_MARGIN_CM


def window(x, y, height, light: dict, orientation: str, time=0.0, box=None):
    """How much of the main light reaches a point `height` cm above the table, 0 to 1."""
    azimuth, elevation = math.radians(light["azimuth"]), math.radians(light["elevation"])
    sx, sy = math.cos(azimuth), math.sin(azimuth)
    spread = 1 / math.tan(elevation)
    # Follow the ray down to the table, so the pattern bends over plates and fruit. A very low sun
    # would carry tall objects out of the light, so the bend stops growing at `BEND_MAX`.
    bend = height * min(spread, BEND_MAX)
    normal, offset = text_edge(light, orientation, box)
    # The wall bends less than the window: its edge must not cut a tall object in half.
    wall_x, wall_y = x - 0.3 * bend * sx, y - 0.3 * bend * sy
    wall = smoothstep(-0.9, 1.5, wall_x * normal[0] + wall_y * normal[1] - offset)
    x, y = x - bend * sx, y - bend * sy

    if "pool" in light:
        pool = light["pool"]
        rx, ry = pool["radiusCm"]
        distance = np.hypot((x - pool["centerCm"][0]) / rx, (y - pool["centerCm"][1]) / ry)
        soft = pool["softCm"] / rx
        return wall * (1 - smoothstep(1 - soft, 1 + soft * 0.6, distance))

    qx, qy = x - CROSSING_CM[0], y - CROSSING_CM[1]
    facing = math.radians(light["wall"])
    across = sx * qy - sy * qx
    along = math.cos(facing) * qx + math.sin(facing) * qy
    pane = PANE_ALONG_CM * min(max(spread, 0.95), 1.5)
    soft = 0.42 + 0.016 * np.clip(pane - along, 0, 40)

    lit = _between(across, -PANE_ACROSS_CM, PANE_ACROSS_CM, soft) * _between(along, -1.6 * pane, pane, soft)
    bars = _bar(across, 0.0, BAR_CM, soft) * _bar(along, 0.0, BAR_CM, soft)
    glass = 0.88 + 0.24 * value_noise(across * 0.30 + 40, along * 0.13 + 40, 3)
    glass = glass * (0.94 + 0.12 * value_noise(across * 1.1 + 90, along * 0.45 + 90, 4))
    branch = 1 - light["leaves"] * (1 - leaves(x, y, light, time))
    return wall * lit * bars * glass * branch


# ---- the film ----

_AGX_IN = np.array(
    [
        [0.842479062253094, 0.0784335999999992, 0.0792237451477643],
        [0.0423282422610123, 0.878468636469772, 0.0791661274605434],
        [0.0423756549057051, 0.0784336, 0.879142973793104],
    ],
    np.float32,
)
_AGX_OUT = np.array(
    [
        [1.19687900512017, -0.0980208811401368, -0.0990297440797205],
        [-0.0528968517574562, 1.15190312990417, -0.0989611768448433],
        [-0.0529716355144438, -0.0980434501171241, 1.15107367264116],
    ],
    np.float32,
)
CONTRAST, SATURATION = 1.22, 1.08


def film(color: np.ndarray) -> np.ndarray:
    """Linear light to display values: long shoulder, bright metal fades to white instead of clipping."""
    x = np.maximum(color @ _AGX_IN.T, 1e-10)
    x = (np.clip(np.log2(x), -12.47393, 4.026069) + 12.47393) / (4.026069 + 12.47393)
    x2 = x * x
    x4 = x2 * x2
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    x = np.maximum(x, 0) ** CONTRAST
    luma = (x @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    return np.clip((luma + (x - luma) * SATURATION) @ _AGX_OUT.T, 0, 1)


def grain(shape, display: np.ndarray, seed: int = 0) -> np.ndarray:
    """Fine noise that thins out in the highlights, plus one step of colour dither.

    Without the dither, dark stone rounds to a slightly green or pink grey in large patches.
    """
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]]

    def triangle(first: int):
        return hash01(x, y, first + seed) + hash01(x, y, first + 1 + seed) - 1

    luma = display @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    film_grain = triangle(101) * (0.020 - 0.011 * smoothstep(0.1, 0.8, luma))
    dither = np.stack([triangle(first) for first in (201, 301, 401)], -1) / 255
    return film_grain[..., None] + dither


def picture(layers: dict, when: int | str, view: Frame, time=0.0, box=None, with_grain=True) -> np.ndarray:
    """Compose linear layers (`amb`, `key`, `height` 0..1, optional `glow`) into 8-bit sRGB."""
    from .lights import entry

    light = entry(when)
    rows, columns = layers["amb"].shape[:2]
    y, x = np.mgrid[0:rows, 0:columns].astype(np.float32)
    x = view.center[0] + (x + 0.5 - columns / 2) * view.cm_per_px
    y = view.center[1] - (y + 0.5 - rows / 2) * view.cm_per_px
    mask = window(x, y, layers["height"] * HEIGHT_MAX_CM, light, view.orientation, time, box)

    color = layers["amb"] * np.array(light["sky"], np.float32)
    color = color + layers["key"] * np.array(light["sun"], np.float32) * mask[..., None]
    if "glow" in layers:
        color = color + layers["glow"] * np.array(LIGHT["flame"]["sun"], np.float32)
    display = film(color * EXPOSURE)
    if with_grain:
        display = display + grain((rows, columns), display)
    return np.clip(display * 255 + 0.5, 0, 255).astype(np.uint8)
