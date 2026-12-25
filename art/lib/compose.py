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
SCALE = {"amb": 0.25, "key": 1.0, "glow": 5.0}
GAMMA = 2.2
EXPOSURE = 1.0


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

# Tall windows side by side: a post between two of them, thin bars inside.
PANE_ACROSS_CM = 20.0
PANE_ALONG_CM = 14.0
PIER_CM, BAR_CM = 2.4, 1.0
ANCHOR_CM = {"landscape": (5.4, 5.6), "portrait": (0.4, 5.0)}
# Share of a pane between the anchor and the bar on the sun's side: the shadow falls into the rest.
BEHIND = 0.36
LEAVES = 22
BEND = 0.35
TEXT_MARGIN_CM = 1.2
FADE_CM = {"landscape": (-1.0, 5.0), "portrait": (-1.0, 4.0)}
HOLD_FADE_CM = (0.0, 1.8)
CEILING = (0.095, 0.163)
# How much of the colour of the sun is left behind the text. Dim orange light on dark stone is brown.
VEIL_COLOR = 0.5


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
    """The slanted line where the shade of the text begins: unit normal towards the light, and its offset.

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


def text_side(orientation: str, box: dict | None = None):
    """The straight side of the text that faces the objects: unit normal towards them, and its offset."""
    f = frame(orientation)
    box = box or CONFIG["text"][orientation]
    if orientation == "landscape":
        return (1.0, 0.0), f.center[0] + (box["right"] - 0.5) * f.width * f.cm_per_px
    return (0.0, 1.0), f.center[1] - (box["top"] - 0.5) * f.height * f.cm_per_px


def shade(x, y, light: dict, orientation: str, box=None):
    """Two masks: how open the light is (0 behind the text, 1 on the objects) and where the ceiling holds.

    The light ends on a slanted line, like any shadow. The ceiling ends with the text, so paper that is only in
    the shade keeps the grey of paper in the shade.

    Upright pictures also have the shadow of the lintel at the top, where the name of the product lives.
    """
    normal, offset = text_edge(light, orientation, box)
    beyond = x * normal[0] + y * normal[1] - offset
    lit = smoothstep(*FADE_CM[orientation], beyond)
    side, limit = text_side(orientation, box)
    held = 1 - smoothstep(*HOLD_FADE_CM, x * side[0] + y * side[1] - limit)
    if orientation == "portrait" and box is None:
        f = frame(orientation)
        lintel = f.center[1] + (0.5 - CONFIG["lintel"]) * f.height * f.cm_per_px
        below = lintel - y - 0.03 * x
        lit = lit * smoothstep(-0.6, 3.0, below)
        held = np.maximum(held, 1 - smoothstep(0.4, 2.0, below))
    return lit, held


def window(x, y, height, light: dict, orientation: str, time=0.0, box=None, opening=1.0):
    """How much of the main light reaches a point `height` cm above the table, 0 to 1.

    The same window crosses the whole table. Behind the text only `veil` of it is left, bars and all.
    `opening` closes the shutters: at 0.1 only a slit of light falls on what stands at the anchor.
    """
    azimuth, elevation = math.radians(light["azimuth"]), math.radians(light["elevation"])
    sx, sy = math.cos(azimuth), math.sin(azimuth)
    spread = 1 / math.tan(elevation)
    lit, _ = shade(x, y, light, orientation, box)
    veil = light["veil"][orientation]
    # Follow the ray down to the table, only part of the way: the whole way draws a second outline
    # around anything tall.
    bend = height * spread * BEND
    x, y = x - bend * sx, y - bend * sy

    if "pool" in light:
        pool = light["pool"]
        distance = np.hypot(x - pool["centerCm"][0], y - pool["centerCm"][1])
        inner = 1 - smoothstep(pool["innerCm"][0], pool["innerCm"][1], distance)
        halo = 1 - smoothstep(pool["haloCm"][0], pool["haloCm"][1], distance)
        return halo * (veil + (1 - veil) * lit * inner)

    qx, qy = x - ANCHOR_CM[orientation][0], y - ANCHOR_CM[orientation][1]
    facing = math.radians(light["wall"])
    # Bars run along the ray and along the wall. The anchor sits in the middle of a pane, so the
    # shadow of what stands there always has clear light around it.
    across = sx * qy - sy * qx
    pane = PANE_ALONG_CM * min(max(spread, 0.95), 1.5)
    along = math.cos(facing) * qx + math.sin(facing) * qy - BEHIND * pane
    soft = 0.40 + 0.024 * np.hypot(qx, qy)
    pier = PANE_ACROSS_CM / 2 - np.abs(np.mod(across + PANE_ACROSS_CM / 2, PANE_ACROSS_CM) - PANE_ACROSS_CM / 2)
    rail = np.abs(np.mod(along + pane / 2, pane) - pane / 2)
    post = PIER_CM + (PANE_ACROSS_CM - PIER_CM) * (1 - opening)
    bars = smoothstep(-1.5 * soft, 1.5 * soft, pier - post / 2) * smoothstep(-soft, soft, rail - BAR_CM / 2)
    glass = 0.88 + 0.24 * value_noise(across * 0.30 + 40, along * 0.13 + 40, 3)
    glass = glass * (0.94 + 0.12 * value_noise(across * 1.1 + 90, along * 0.45 + 90, 4))
    branch = 1 - light["leaves"] * lit * (1 - leaves(x, y, light, time))
    return (veil + (1 - veil) * lit) * bars * glass * branch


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
# Sheets of paper in the sun should come out white, not grey: the curve alone stops them at 215 of 255.
GAIN = 1.09
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def film(color: np.ndarray) -> np.ndarray:
    """Linear light to display values: long shoulder, bright metal fades to white instead of clipping."""
    x = np.maximum(color @ _AGX_IN.T, 1e-10)
    x = (np.clip(np.log2(x), -12.47393, 4.026069) + 12.47393) / (4.026069 + 12.47393)
    x2 = x * x
    x4 = x2 * x2
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    x = np.maximum(x, 0) ** CONTRAST * GAIN
    luma = (x @ LUMA)[..., None]
    return np.clip((luma + (x - luma) * SATURATION) @ _AGX_OUT.T, 0, 1)


def hold(display: np.ndarray, held: np.ndarray) -> np.ndarray:
    """Soft ceiling under the text: dark stone passes untouched, anything brighter bends towards the limit."""
    knee, top = CEILING
    luma = np.maximum(display @ LUMA, 1e-5)
    bent = np.where(luma > knee, knee + (top - knee) * (1 - np.exp(-(luma - knee) / (top - knee))), luma)
    return display * (1 + held * (bent / luma - 1))[..., None]


GRAIN_SIZE = 128


def grain(shape, display: np.ndarray, seed: int = 0) -> np.ndarray:
    """Fine noise that thins out in the highlights, plus one step of colour dither.

    Without the dither, dark stone rounds to a slightly green or pink grey in large patches.
    """
    y, x = np.mgrid[0 : shape[0], 0 : shape[1]] % GRAIN_SIZE

    def triangle(first: int):
        return hash01(x, y, first + seed) + hash01(x, y, first + 1 + seed) - 1

    luma = display @ LUMA
    film_grain = triangle(101) * (0.020 - 0.011 * smoothstep(0.1, 0.8, luma))
    dither = np.stack([triangle(first) for first in (201, 301, 401)], -1) / 255
    return film_grain[..., None] + dither


def positions(rows: int, columns: int, view: Frame) -> tuple[np.ndarray, np.ndarray]:
    """Centimetres on the table under each pixel."""
    y, x = np.mgrid[0:rows, 0:columns].astype(np.float32)
    return (
        view.center[0] + (x + 0.5 - columns / 2) * view.cm_per_px,
        view.center[1] - (y + 0.5 - rows / 2) * view.cm_per_px,
    )


def picture(layers: dict, when: int | str, view: Frame, time=0.0, box=None, with_grain=True, opening=1.0) -> np.ndarray:
    """Compose linear layers (`amb`, `key`, `height` 0..1, optional `glow`) into 8-bit sRGB."""
    from .lights import entry

    light = entry(when)
    rows, columns = layers["amb"].shape[:2]
    x, y = positions(rows, columns, view)
    mask = window(x, y, layers["height"] * HEIGHT_MAX_CM, light, view.orientation, time, box, opening)
    lit, held = shade(x, y, light, view.orientation, box)

    lift = light["lift"][view.orientation]
    color = layers["amb"] * np.array(light["sky"], np.float32) * (lift + (1 - lift) * lit)[..., None]
    sun = np.array(light["sun"], np.float32)
    dim = VEIL_COLOR * sun + (1 - VEIL_COLOR) * (sun @ LUMA)
    color = color + layers["key"] * (dim + (sun - dim) * lit[..., None]) * mask[..., None]
    if "glow" in layers:
        color = color + layers["glow"] * np.array(LIGHT["flame"]["sun"], np.float32)
    display = hold(film(color * EXPOSURE), held)
    if with_grain:
        display = display + grain((rows, columns), display)
    return np.clip(display * 255 + 0.5, 0, 255).astype(np.uint8)
