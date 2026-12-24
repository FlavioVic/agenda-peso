"""Checks that text stays readable: no sun inside the text area, at any hour, in any scene.

python3 art/check.py            every scene in public/scenes
"""

import sys
from pathlib import Path

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

import numpy as np

from export import SCENES, load_exported
from lib import compose
from lib.camera import CONFIG, frame
from lib.lights import HOURS, LAMP, entry

CONTRAST = 4.5
SMALLEST_TILT = 5


def contrast_with_white(pixels: np.ndarray) -> float:
    """WCAG contrast of white text over the brightest hundredth of an area."""
    linear = (pixels.astype(np.float32) / 255) ** 2.2
    luminance = np.percentile(linear @ np.array([0.2126, 0.7152, 0.0722]), 99)
    return 1.05 / (luminance + 0.05)


def cut(array: np.ndarray, orientation: str) -> np.ndarray:
    box, (rows, columns) = CONFIG["text"][orientation], array.shape[:2]
    return array[
        round(box["top"] * rows) : round(box["bottom"] * rows),
        round(box["left"] * columns) : round(box["right"] * columns),
    ]


def check_window() -> list[str]:
    problems = []
    for orientation in CONFIG["frames"]:
        view = frame(orientation).scaled(0.15)
        y, x = np.mgrid[0 : view.height, 0 : view.width].astype(np.float32)
        x = view.center[0] + (x + 0.5 - view.width / 2) * view.cm_per_px
        y = view.center[1] - (y + 0.5 - view.height / 2) * view.cm_per_px
        for when in [*HOURS, LAMP]:
            light = entry(when)
            brightest = cut(compose.window(x, y, 0.0, light, orientation), orientation).max()
            if brightest > 0.02:
                problems.append(f"{orientation} {when}: {brightest:.0%} of the sun reaches the text")
            if abs(light["edge"][orientation]) < SMALLEST_TILT:
                problems.append(f"{orientation} {when}: the edge of the shade is almost straight")
    return problems


def check_scene(folder: Path) -> list[str]:
    problems = []
    for orientation in CONFIG["frames"]:
        place = folder / orientation
        for file in sorted(place.glob("key-*.avif")):
            when = file.stem.partition("-")[2]
            when = when if when == LAMP else int(when)
            layers, view = load_exported(place, when, orientation)
            ratio = contrast_with_white(cut(compose.picture(layers, when, view), orientation))
            if ratio < CONTRAST:
                problems.append(f"{folder.name} {orientation} {when}: contrast {ratio:.1f}")
    return problems


if __name__ == "__main__":
    found = check_window()
    for scene in sorted(p.parent for p in SCENES.glob("*/scene.json")):
        found += check_scene(scene)
    print("\n".join(found) or "text area dark at every hour")
    sys.exit(1 if found else 0)
