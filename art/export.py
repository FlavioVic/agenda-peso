"""Turns finished renders into the files the stage loads, and writes what the stage must know.

python3 art/export.py booking               final renders -> public/scenes/booking
python3 art/export.py booking --from preview    small stand-ins while the final ones are not ready
python3 art/export.py --posters             a colour changed in light.json: grades every poster again
python3 art/export.py --data                only the generated TypeScript

Every file gets the best quality that fits the limit of the screen. When even `QUALITY[0]` does not
fit, the export fails: take an object out of the scene instead.

A frame rendered before the scene changed is never published: the hour stays out until `farm.py` renders it again.
"""

import argparse
import io
import json
import re
import shutil
import sys
from pathlib import Path

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

import numpy as np
from PIL import Image

from farm import MAIN_HOURS, ORIENTATIONS, RENDER, is_done, jobs, load_scene, scene_ids
from lib import compose, layers
from lib.camera import CONFIG, Frame
from lib.lights import LIGHT

REPOSITORY = ART.parent
SCENES = REPOSITORY / "public" / "scenes"
STAGE = REPOSITORY / "src" / "features" / "stage"
QUALITY = (50, 84)
# The small hours only pass by in motion. All of them fit in one picture, row by row.
LOW_SIDE, LOW_COLUMNS, LOW_QUALITY = 480, 6, 52
KB = 1024
LIMIT = {
    "low": 160 * KB,
    "poster": 90 * KB,
    "poster-hour": 56 * KB,
    "screen": 150 * KB,
    "screen-with-variant": 260 * KB,
}


class TooBig(Exception):
    pass


class NotReady(Exception):
    pass


def _shrink(pixels: np.ndarray, side: int) -> Image.Image:
    image = Image.fromarray(pixels)
    ratio = side / max(image.size)
    return image if ratio >= 1 else image.resize([round(v * ratio) for v in image.size], Image.Resampling.BOX)


def _avif(pixels: np.ndarray, quality: int, speed: int = 4) -> bytes:
    buffer = io.BytesIO()
    Image.fromarray(pixels).save(buffer, "AVIF", quality=quality, speed=speed, subsampling="4:2:0")
    return buffer.getvalue()


def _best_avif(pixels: np.ndarray, room: float) -> bytes:
    """The highest quality whose file fits in `room` bytes. A fast pass finds it, a slow one writes it."""
    low, high = QUALITY
    while low < high:
        middle = (low + high + 1) // 2
        if len(_avif(pixels, middle, speed=8)) <= room:
            low = middle
        else:
            high = middle - 1
    while len(best := _avif(pixels, low)) > room and low > QUALITY[0]:
        low -= 1
    return best


def _write(path: Path, data: bytes) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return len(data)


def _poster(pixels: np.ndarray, path: Path, limit: int) -> int:
    """The first thing on screen: as good as the limit allows."""
    for quality in range(82, 24, -4):
        buffer = io.BytesIO()
        Image.fromarray(pixels).save(buffer, "WEBP", quality=quality, method=6)
        if buffer.tell() <= limit:
            path.write_bytes(buffer.getvalue())
            return buffer.tell()
    raise TooBig(f"{path}: {buffer.tell() // KB} KB")


def _posters(target: Path, keys: list, orientation: str, opening: float) -> int:
    """One graded picture per hour, from the published layers: nobody waits in front of an hour that was not asked.

    The stage opens on the first hour of the list, so that one is `poster.webp`. Returns its size.
    """
    first = 0
    for when in keys:
        shown, view = load_exported(target, when, orientation)
        picture = compose.picture(shown, when, view, opening=opening)
        if when == keys[0]:
            first = _poster(picture, target / "poster.webp", LIMIT["poster"])
        else:
            _poster(picture, target / f"poster-{when}.webp", LIMIT["poster-hour"])
    return first


def regrade(scene_id: str) -> None:
    """The colour of the light enters after the render, and only the posters carry it: no layer is touched."""
    scene = json.loads((SCENES / scene_id / "scene.json").read_text())
    for orientation in ORIENTATIONS:
        size = _posters(SCENES / scene_id / orientation, scene["keys"], orientation, scene.get("opening", 1.0))
        print(f"{scene_id} {orientation}: {len(scene['keys'])} posters, the first with {size / KB:.0f} KB")


def load_exported(folder: Path, when: int | str, orientation: str, prefix: str = "") -> tuple[dict, Frame]:
    """The same linear layers the browser gets, read back from the published files."""
    data = {}
    for name, file in (("amb", "amb"), ("key", f"key-{when}"), ("glow", "glow")):
        if name != "glow" or (folder / f"{prefix}glow.avif").exists():
            picture = Image.open(folder / f"{prefix}{file}.avif").convert("RGB")
            data[name] = compose.decode(np.asarray(picture), name)
    rows, columns = data["amb"].shape[:2]
    height = Image.open(folder / f"{prefix}height.png").resize((columns, rows), Image.Resampling.BILINEAR)
    data["height"] = np.asarray(height, np.float32) / 255
    full = CONFIG["frames"][orientation]
    return data, Frame(orientation, columns, rows, full["spanCm"] / columns, tuple(full["centerCm"]))


def _low_sheet(keys: list[np.ndarray]) -> np.ndarray:
    """Every hour of the day on one picture, left to right and top to bottom, in the order of `keys`."""
    small = [np.asarray(_shrink(key, LOW_SIDE)) for key in keys]
    small += [np.zeros_like(small[0])] * (-len(small) % LOW_COLUMNS)
    rows = [np.concatenate(small[i : i + LOW_COLUMNS], 1) for i in range(0, len(small), LOW_COLUMNS)]
    return np.concatenate(rows)


def _export_variant(folder: Path, target: Path, orientation: str, keys: list, prefix: str, room: float) -> dict:
    """Writes the layers of one variant inside `room` bytes on screen, and returns the size of each file."""
    encoded, sizes = {}, {}
    for when in keys:
        data, _ = layers.load(folder, orientation, when, prefix)
        encoded[when] = compose.encode(data["key"], "key")
    height = _shrink((np.clip(data["height"], 0, 1) * 255 + 0.5).astype(np.uint8), LOW_SIDE)
    target.mkdir(parents=True, exist_ok=True)
    height.save(target / f"{prefix}height.png", optimize=True)
    sizes["height"] = (target / f"{prefix}height.png").stat().st_size
    room -= sizes["height"]
    # The shade is on screen at every hour and carries the stone behind the text.
    share = 0.30 if "glow" in data else 0.40
    for name in ("amb", "glow"):
        if name in data:
            sizes[name] = _write(
                target / f"{prefix}{name}.avif", _best_avif(compose.encode(data[name], name), room * share)
            )
    room -= sizes["amb"] + sizes.get("glow", 0)
    for when, key in encoded.items():
        sizes[f"key-{when}"] = _write(target / f"{prefix}key-{when}.avif", _best_avif(key, room))
    if len(keys) > 1:
        sizes["low"] = _write(target / f"{prefix}low.avif", _avif(_low_sheet(list(encoded.values())), LOW_QUALITY))
    return sizes


def _ready_hours(scene_id: str, source: str, wanted: list) -> list:
    """The hours whose frame shows the scene as it is now, in both orientations."""
    old = {j["layer"] for j in jobs([scene_id], ORIENTATIONS, source == "preview", False) if not is_done(j)}
    if missing := old & {"amb", "height", "glow"}:
        raise NotReady(f"{scene_id}: {', '.join(sorted(missing))} older than the scene; run farm.py first")
    hours = [k for k in wanted if f"key-{k}" not in old]
    if not hours:
        raise NotReady(f"{scene_id}: no hour is ready; run farm.py first")
    if len(hours) < len(wanted):
        print(f"{scene_id}: {len(hours)} of {len(wanted)} hours; the others are still to render")
    return hours


def export_scene(scene_id: str, source: str) -> dict:
    """Builds the whole scene aside and swaps it in at the end, so no screen ever loads half of it."""
    module = load_scene(scene_id)
    scene = {"keys": [], "variants": list(getattr(module, "VARIANTS", ("base",)))}
    keys = scene["keys"] = _ready_hours(scene_id, source, list(module.KEYS))
    problems, aside = [], RENDER / "export" / scene_id
    shutil.rmtree(aside, ignore_errors=True)
    limit = LIMIT["screen-with-variant" if len(scene["variants"]) > 1 else "screen"]
    for orientation in ORIENTATIONS:
        folder, target = RENDER / source / scene_id / orientation, aside / orientation
        screen = 0
        for variant in scene["variants"]:
            prefix = "" if variant == "base" else f"{variant}-"
            sizes = _export_variant(folder, target, orientation, keys, prefix, limit / len(scene["variants"]))
            screen += sizes["height"] + sizes["amb"] + sizes.get("glow", 0)
            screen += max(size for name, size in sizes.items() if name.startswith("key-"))
            if sizes.get("low", 0) > LIMIT["low"]:
                problems.append(f"{target}/{prefix}low.avif: {sizes['low'] / KB:.0f} KB")
        if screen > limit:
            problems.append(f"{target}: {screen / KB:.0f} KB on screen, limit {limit // KB} KB")
        poster = _posters(target, keys, orientation, getattr(module, "OPENING", 1.0))
        frame = CONFIG["frames"][orientation]
        scene[orientation] = {"width": frame["width"], "height": frame["height"], "poster": keys[0]}
        total = sum(f.stat().st_size for f in target.rglob("*.*"))
        print(
            f"{scene_id} {orientation}: {screen / KB:.0f} KB on screen, low {sizes.get('low', 0) / KB:.0f} KB, "
            f"poster {poster / KB:.0f} KB, folder {total / KB:.0f} KB"
        )
    if len(keys) > 1:
        scene["low"] = {"columns": LOW_COLUMNS, "rows": -(-len(keys) // LOW_COLUMNS)}
    for name in ("cells", "gnomon", "opening", "glow"):
        if (value := getattr(module, name.upper(), None)) is not None:
            scene[name] = value
    (aside / "scene.json").write_text(json.dumps(scene) + "\n")
    if problems:
        raise TooBig("\n".join(problems))
    shutil.rmtree(SCENES / scene_id, ignore_errors=True)
    SCENES.mkdir(parents=True, exist_ok=True)
    shutil.move(aside, SCENES / scene_id)
    return scene


# ---- what the stage knows ----


def _typescript(name: str, value, note: str) -> str:
    text = json.dumps(value, indent=2, ensure_ascii=False)
    # One line per list and per small object, so a change in a number is a one-line diff.
    text = re.sub(r"\[[^\[\]{}]*\]|\{[^\[\]{}]*\}", lambda m: re.sub(r"\s*\n\s*", " ", m.group()), text)
    text = re.sub(r"\[ (.*?) \]", r"[\1]", text)
    return f"/** {note} */\nexport const {name} = {text} as const;\n"


def _known(scene: dict) -> dict:
    """What the browser reads of a scene. The rest is the same in all of them, and stays in scene.json."""
    return {name: scene[name] for name in ("keys", "cells", "gnomon", "opening", "glow") if name in scene}


def write_data() -> None:
    header = "// Generated by art/export.py. Do not edit.\n\n"
    scenes = {p.parent.name: _known(json.loads(p.read_text())) for p in sorted(SCENES.glob("*/scene.json"))}
    STAGE.mkdir(parents=True, exist_ok=True)
    (STAGE / "manifest.generated.ts").write_text(
        header
        + _typescript(
            "MANIFEST",
            scenes,
            "Scenes ready in public/scenes: hours (the poster is the first) and objects of the answers.",
        )
    )
    window = {
        "paneAcrossCm": compose.PANE_ACROSS_CM,
        "paneAlongCm": compose.PANE_ALONG_CM,
        "pierCm": compose.PIER_CM,
        "barCm": compose.BAR_CM,
        "anchorCm": compose.ANCHOR_CM,
        "behind": compose.BEHIND,
        "leaves": compose.LEAVES,
        "bend": compose.BEND,
        "textMarginCm": compose.TEXT_MARGIN_CM,
        "fadeCm": compose.FADE_CM,
        "holdFadeCm": compose.HOLD_FADE_CM,
        "veilColor": compose.VEIL_COLOR,
        "ceiling": compose.CEILING,
    }
    camera = {k: CONFIG[k] for k in ("frames", "lintel", "text", "heightMaxCm")}
    # The flame is far brighter than white. Its scale goes inside the colour, so the browser multiplies once.
    flame = {name: [round(v * compose.SCALE["glow"], 3) for v in color] for name, color in LIGHT["flame"].items()}
    film = {
        "scale": {name: value for name, value in compose.SCALE.items() if name != "glow"},
        "gamma": compose.GAMMA,
        "contrast": compose.CONTRAST,
        "saturation": compose.SATURATION,
        "gain": compose.GAIN,
    }
    (STAGE / "light.generated.ts").write_text(
        header
        + "\n".join(
            [
                _typescript("SUN", LIGHT["sun"], "Light of each half hour. Angles in degrees, colours linear."),
                _typescript("LAMP", LIGHT["lamp"], "The lamp, from `fromMinutes` on."),
                _typescript("DUSK", LIGHT["dusk"], "What changes in the lamp while the window is still blue."),
                _typescript("FLAME", flame, "A candle, multiplied by the `glow` layer."),
                _typescript("CAMERA", camera, "Which centimetres of the table each picture covers."),
                _typescript("WINDOW", window, "Shape of the window in lib/compose.py."),
                _typescript("FILM", film, "How the layers were encoded and how the picture is graded."),
            ]
        )
    )


def write_references(scene_id: str, folder: Path) -> None:
    """The main hours as the browser must show them: published files in, `compose.picture` out.

    The shader is right when, at time 0 and with the default text area, it matches these pixel by pixel.
    """
    folder.mkdir(parents=True, exist_ok=True)
    for orientation in ORIENTATIONS:
        for when in MAIN_HOURS:
            if not (SCENES / scene_id / orientation / f"key-{when}.avif").exists():
                continue
            data, view = load_exported(SCENES / scene_id / orientation, when, orientation)
            path = folder / f"{scene_id}-{orientation}-{when}.png"
            opening = getattr(load_scene(scene_id), "OPENING", 1.0)
            Image.fromarray(compose.picture(data, when, view, opening=opening)).save(path)
            print("reference", path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenes", nargs="*")
    parser.add_argument("--from", dest="source", choices=("final", "preview"), default="final")
    parser.add_argument("--data", action="store_true", help="only the generated TypeScript")
    parser.add_argument("--posters", action="store_true", help="only the posters, from the published layers")
    parser.add_argument("--references", type=Path, help="also write the graded main hours here")
    options = parser.parse_args()
    failed = False
    if options.posters:
        for scene_id in options.scenes or sorted(p.parent.name for p in SCENES.glob("*/scene.json")):
            regrade(scene_id)
    elif not options.data:
        for scene_id in options.scenes or scene_ids():
            try:
                export_scene(scene_id, options.source)
            except (TooBig, NotReady) as problem:
                failed = True
                print(f"{type(problem).__name__}:\n{problem}", file=sys.stderr)
                continue
            if options.references:
                write_references(scene_id, options.references)
    write_data()
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
