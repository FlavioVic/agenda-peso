"""Between the raw render and the files the browser loads: glare, size, and 8-bit encoding."""

from pathlib import Path

import cv2
import numpy as np

from . import exr
from .camera import Frame, frame

HEIGHT_BLUR_CM = 0.25


def _glare(layer: np.ndarray, cm_per_px: float) -> np.ndarray:
    """A real lens spills a little of every burning highlight; 8 bits would just clip it."""
    burning = np.clip(layer - 1, 0, 6)
    if burning.max() <= 0:
        return layer
    spill = sum(
        weight * cv2.GaussianBlur(burning, (0, 0), max(0.6, radius / cm_per_px))
        for radius, weight in ((0.10, 0.09), (0.45, 0.035), (1.6, 0.010))
    )
    return layer + spill


def _calm(amb: np.ndarray, cm_per_px: float) -> np.ndarray:
    """Take the faint tint out of dark stone, leaving coloured things alone.

    At this darkness one step of 8-bit chroma is a visible stain, and the encoder lays it down in
    64-pixel blocks. The shade gets its colour from `sky` in `light.json` instead.
    """
    soft = cv2.GaussianBlur(amb, (0, 0), 0.15 / cm_per_px)
    brightest, darkest = soft.max(-1), soft.min(-1)
    tint = (brightest - darkest) / np.maximum(brightest, 1e-6)
    dark, pale = 1 - _smooth(0.015, 0.05, brightest), 1 - _smooth(0.10, 0.22, tint)
    grey = amb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    return amb + (dark * pale)[..., None] * (grey[..., None] - amb)


def _smooth(low: float, high: float, value: np.ndarray) -> np.ndarray:
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def load(folder: Path, orientation: str, when: int | str, prefix: str = "") -> tuple[dict, Frame]:
    """Linear layers of one moment, plus the frame they were rendered for."""
    folder = Path(folder)
    names = {"amb": f"{prefix}amb", "key": f"{prefix}key-{when}", "glow": f"{prefix}glow"}
    layers = {k: exr.read(folder / f"{name}.exr") for k, name in names.items() if (folder / f"{name}.exr").exists()}
    rows, columns = layers["amb"].shape[:2]
    full = frame(orientation)
    view = Frame(orientation, columns, rows, full.cm_per_px * full.width / columns, full.center)
    # Softened on purpose: a hard step in height draws a dark hairline around tall objects.
    height = exr.read(folder / f"{prefix}height.exr")[..., 0]
    layers["height"] = cv2.GaussianBlur(height, (0, 0), HEIGHT_BLUR_CM / view.cm_per_px)
    layers["amb"] = _calm(layers["amb"], view.cm_per_px)
    for name in ("key", "glow"):
        if name in layers:
            layers[name] = _glare(layers[name], view.cm_per_px)
    return layers, view
