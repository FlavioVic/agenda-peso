"""Checks that every picture still works as a page: text, name, and the shadow that tells the time.

python3 art/check.py                          every scene in public/scenes, as published
python3 art/check.py --from preview booking   the renders of a preview, before anything is published
"""

import argparse
import math
import sys
from pathlib import Path

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

import cv2
import numpy as np

from export import SCENES, load_exported
from farm import RENDER, load_scene
from lib import compose, layers
from lib.camera import CONFIG, Frame, frame
from lib.lights import HOURS, LAMP, entry

# The faintest ink of the brand, over the lightest thousandth of the pixels behind it.
QUIET_INK = "#a29c92"
CONTRAST, PERCENTILE = 4.6, 99.9
SCREENS = {"portrait": [(390, 844), (360, 640), (820, 1180)], "landscape": [(740, 360), (1440, 900), (1920, 1080)]}
# Sunset and night are darker than day, but the stone still has to be seen on a dim screen.
DAY_MEAN, DARK_MEAN = (20, 34), (8, 34)
LIGHT_BEHIND_TEXT, NIGHT_BEHIND_TEXT = (10, 25), (5, 25)
SHADOW_SCREENS = [(390, 844), (360, 800)]
SHADOW_MARGIN_PX = 8
KNOB_CM = 1.12
SMALLEST_TILT = 5
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def linear(pixels) -> np.ndarray:
    value = np.asarray(pixels, np.float32) / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


INK = float(linear([int(QUIET_INK[i : i + 2], 16) for i in (1, 3, 5)]) @ LUMA)


def contrast(pixels: np.ndarray) -> float:
    return (INK + 0.05) / (np.percentile(linear(pixels) @ LUMA, PERCENTILE) + 0.05)


def on_screen(view: Frame, screen: tuple[int, int]) -> tuple[float, float, float]:
    """Picture pixels per CSS pixel, and the picture pixel at the top left, as the stage crops it."""
    width, height = screen
    scale = min(view.width / width, view.height / height)
    across, down = (0.5, 0.0) if view.orientation == "portrait" else (0.7, 0.5)
    return scale, (view.width - width * scale) * across, (view.height - height * scale) * down


def text_on(view: Frame, screen: tuple[int, int]) -> dict[str, tuple[slice, slice]]:
    """Where the text and the name fall in the picture on a screen."""
    width, height = screen
    scale, left, top = on_screen(view, screen)

    def area(x0, y0, x1, y1):
        """Sides in CSS pixels."""
        rows = slice(max(0, round(top + y0 * scale)), round(top + y1 * scale))
        return rows, slice(max(0, round(left + x0 * scale)), round(left + x1 * scale))

    if view.orientation == "portrait":
        start = CONFIG["text"]["portrait"]["top"] * view.height / scale
        name = CONFIG["lintel"] * view.height / scale
        return {"text": area(24, start, width - 24, height), "name": area(24, 0, width * 0.6, name)}
    column = min(0.40 * width, 560)
    return {
        "text": area(0.06 * width, 0.14 * height, 0.06 * width + column, 0.86 * height),
        "name": area(0.06 * width, 0.03 * height, 0.25 * width, 0.14 * height),
    }


def bar_crosses(when, view: Frame, area) -> bool:
    """Whether the shadow of one bar runs from side to side of the text."""
    x, y = compose.positions(view.height, view.width, view)
    light = entry(when)
    dim = compose.window(x[area], y[area], 0.0, light, view.orientation) < 0.6 * light["veil"][view.orientation]
    _, pieces = cv2.connectedComponents(dim.astype(np.uint8))
    across = set(pieces[:, 0]) & set(pieces[:, -1])
    down = set(pieces[0]) & set(pieces[-1])
    return bool((across | down) - {0})


def shadow_tip(point, when) -> tuple[float, float]:
    """Where the shadow of a point (x, y, z in cm) lands on the table."""
    x, y, z = point
    light = entry(when)
    if when == LAMP:
        px, py, pz = light["positionCm"]
        reach = z / (pz - z)
        return x + (x - px) * reach, y + (y - py) * reach
    reach = z / math.tan(math.radians(light["elevation"]))
    azimuth = math.radians(light["azimuth"])
    return x - reach * math.cos(azimuth), y - reach * math.sin(azimuth)


def check_shadow(module) -> list[str]:
    """The whole shadow of the weight on a phone, from foot to knob, in the light."""
    problems = []
    x, y, _, height = module.FOOT["portrait"]
    view = frame("portrait")
    for when in module.KEYS:
        tip = shadow_tip((x, y, height), when)
        for screen in SHADOW_SCREENS:
            scale, left, top = on_screen(view, screen)
            px, py = view.pixel(*tip)
            px, py, r = (px - left) / scale, (py - top) / scale, KNOB_CM / view.cm_per_px / scale
            room = min(px - r, screen[0] - px - r, py - r, screen[1] * CONFIG["text"]["portrait"]["top"] - py - r)
            if room < SHADOW_MARGIN_PX:
                problems.append(
                    f"portrait {when}: the shadow ends {room:.0f} px from the edge on {screen[0]}x{screen[1]}"
                )
        lit, _ = compose.shade(np.float32(tip[0]), np.float32(tip[1]), entry(when), "portrait")
        if lit < 0.5:
            problems.append(f"portrait {when}: the tip of the shadow falls in the shade ({lit:.0%} of the light)")
    return problems


def check_picture(name: str, data: dict, view: Frame, when, opening: float) -> list[str]:
    problems, orientation = [], view.orientation
    picture = compose.picture(data, when, view, opening=opening)
    low, high = DARK_MEAN if when in (HOURS[-1], LAMP) else DAY_MEAN
    for screen in SCREENS[orientation]:
        place = f"{name} {orientation} {when} on {screen[0]}x{screen[1]}"
        for what, area in text_on(view, screen).items():
            ratio = contrast(picture[area])
            if ratio < CONTRAST:
                problems.append(f"{place}: {what} {ratio:.2f} to 1")
        area = text_on(view, screen)["text"]
        luma = (picture[area] @ LUMA).astype(np.float32)
        if not low <= luma.mean() <= high:
            problems.append(f"{place}: mean of {luma.mean():.1f} behind the text")
        soft = cv2.GaussianBlur(luma, (0, 0), 0.5 / view.cm_per_px)
        dark, light = np.percentile(soft, [3, 97])
        # Shutters half closed leave no bars to look for.
        least, most = NIGHT_BEHIND_TEXT if when == LAMP else LIGHT_BEHIND_TEXT
        if not (least if opening == 1 else 0) <= light - dark <= most:
            problems.append(f"{place}: light and dark behind the text differ by {light - dark:.1f}")
        if when != LAMP and opening == 1 and not bar_crosses(when, view, area):
            problems.append(f"{place}: no bar of the window crosses the text")
    return problems


def check_tilt() -> list[str]:
    return [
        f"{orientation} {when}: the edge of the shade is almost straight"
        for orientation in CONFIG["frames"]
        for when in (*HOURS, LAMP)
        if abs(entry(when)["edge"][orientation]) < SMALLEST_TILT
    ]


def moments(scene_id: str, source: str):
    """Every picture of a scene, from the published files or from the renders."""
    for orientation in CONFIG["frames"]:
        published = SCENES / scene_id / orientation
        folder = published if source == "public" else RENDER / source / scene_id / orientation
        for file in sorted(folder.glob("*key-*.avif" if source == "public" else "*key-*.exr")):
            prefix, _, when = file.stem.rpartition("key-")
            when = when if when == LAMP else int(when)
            if source == "public":
                data, view = load_exported(folder, when, orientation, prefix)
            else:
                data, view = layers.load(folder, orientation, when, prefix)
            yield data, view, when, prefix


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenes", nargs="*")
    parser.add_argument("--from", dest="source", choices=("public", "final", "preview"), default="public")
    options = parser.parse_args()
    found, seen = check_tilt(), 0
    for scene_id in options.scenes or sorted(p.parent.name for p in SCENES.glob("*/scene.json")):
        module = load_scene(scene_id)
        if hasattr(module, "FOOT"):
            found += check_shadow(module)
        opening = getattr(module, "OPENING", 1.0)
        for data, view, when, prefix in moments(scene_id, options.source):
            seen += 1
            found += check_picture(f"{prefix}{scene_id}", data, view, when, opening)
    print("\n".join(found) or f"{seen} pictures: text and name readable, light behind the text, shadow whole")
    sys.exit(1 if found else 0)


if __name__ == "__main__":
    main()
