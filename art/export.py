"""Turns finished renders into the files the stage loads, and writes what the stage must know.

python3 art/export.py booking               final renders -> public/scenes/booking
python3 art/export.py booking --from preview    small stand-ins while the final ones are not ready
python3 art/export.py --data                only the generated TypeScript

Fails when a file is over its limit. Never lower the quality to fit: take an object out instead.
"""

import argparse
import io
import json
import re
import sys
from pathlib import Path

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

import numpy as np
from PIL import Image

from farm import MAIN_HOURS, ORIENTATIONS, RENDER, load_scene, scene_ids
from lib import compose, layers
from lib.camera import CONFIG, Frame
from lib.lights import LIGHT

REPOSITORY = ART.parent
SCENES = REPOSITORY / "public" / "scenes"
STAGE = REPOSITORY / "src" / "features" / "stage"
QUALITY, LOW_QUALITY = 55, 50
LOW_SIDE = 480
KB = 1024
LIMIT = {"low": 15 * KB, "poster": 90 * KB, "screen": 150 * KB, "screen-with-variant": 260 * KB}


class TooBig(Exception):
    pass


def _shrink(pixels: np.ndarray, side: int) -> Image.Image:
    image = Image.fromarray(pixels)
    ratio = side / max(image.size)
    return image if ratio >= 1 else image.resize([round(v * ratio) for v in image.size], Image.Resampling.BOX)


def _avif(image: Image.Image, path: Path, quality: int) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, quality=quality, speed=4, subsampling="4:2:0")
    return path.stat().st_size


def _poster(pixels: np.ndarray, path: Path) -> int:
    """The first thing on screen: as good as the limit allows."""
    for quality in range(82, 40, -4):
        buffer = io.BytesIO()
        Image.fromarray(pixels).save(buffer, "WEBP", quality=quality, method=6)
        if buffer.tell() <= LIMIT["poster"]:
            path.write_bytes(buffer.getvalue())
            return buffer.tell()
    raise TooBig(f"{path}: {buffer.tell() // KB} KB")


def load_exported(folder: Path, when: int | str, orientation: str) -> tuple[dict, Frame]:
    """The same linear layers the browser gets, read back from the published files."""
    amb = np.asarray(Image.open(folder / "amb.avif").convert("RGB"))
    key = np.asarray(Image.open(folder / f"key-{when}.avif").convert("RGB"))
    rows, columns = amb.shape[:2]
    height = Image.open(folder / "height.png").resize((columns, rows), Image.Resampling.BILINEAR)
    full = CONFIG["frames"][orientation]
    return (
        {
            "amb": compose.decode(amb, "amb"),
            "key": compose.decode(key, "key"),
            "height": np.asarray(height, np.float32) / 255,
        },
        Frame(orientation, columns, rows, full["spanCm"] / columns, tuple(full["centerCm"])),
    )


def export_scene(scene_id: str, source: str) -> dict:
    module = load_scene(scene_id)
    scene = {"keys": [], "variants": list(getattr(module, "VARIANTS", ("base",)))}
    problems = []
    for orientation in ORIENTATIONS:
        folder, target = RENDER / source / scene_id / orientation, SCENES / scene_id / orientation
        if target.exists():
            for old in [*target.glob("*.*"), *target.glob("low/*.*")]:
                old.unlink()
        keys = [k for k in module.KEYS if (folder / f"key-{k}.exr").exists()]
        sizes: dict[str, int] = {}
        for variant in scene["variants"]:
            prefix = "" if variant == "base" else f"{variant}-"
            for when in keys:
                data, view = layers.load(folder, orientation, when, prefix)
                key = compose.encode(data["key"], "key")
                sizes[f"{prefix}key-{when}"] = _avif(Image.fromarray(key), target / f"{prefix}key-{when}.avif", QUALITY)
                if len(keys) > 1:
                    low = _avif(_shrink(key, LOW_SIDE), target / "low" / f"{prefix}key-{when}.avif", LOW_QUALITY)
                    if low > LIMIT["low"]:
                        problems.append(f"{target}/low/{prefix}key-{when}.avif: {low / KB:.0f} KB")
            sizes[f"{prefix}amb"] = _avif(
                Image.fromarray(compose.encode(data["amb"], "amb")), target / f"{prefix}amb.avif", QUALITY
            )
            if "glow" in data:
                sizes[f"{prefix}glow"] = _avif(
                    Image.fromarray(compose.encode(data["glow"], "glow")), target / f"{prefix}glow.avif", QUALITY
                )
            height = _shrink((np.clip(data["height"], 0, 1) * 255 + 0.5).astype(np.uint8), LOW_SIDE)
            height.save(target / f"{prefix}height.png", optimize=True)
            sizes[f"{prefix}height"] = (target / f"{prefix}height.png").stat().st_size
        first = getattr(module, "POSTER", keys[0])
        shown, view = load_exported(target, first, orientation)
        sizes["poster"] = _poster(compose.picture(shown, first, view), target / "poster.webp")

        heaviest = max(v for k, v in sizes.items() if k.startswith("key-"))
        screen = sum(v for k, v in sizes.items() if "key-" not in k and k != "poster") + heaviest
        if len(scene["variants"]) > 1:
            screen += max(v for k, v in sizes.items() if k.startswith("full-key-"))
        limit = LIMIT["screen-with-variant" if len(scene["variants"]) > 1 else "screen"]
        if screen > limit:
            problems.append(f"{target}: {screen / KB:.0f} KB on screen, limit {limit // KB} KB")
        scene[orientation] = {"width": view.width, "height": view.height, "poster": first}
        scene["keys"] = keys
        total = sum(f.stat().st_size for f in target.rglob("*.*"))
        print(
            f"{scene_id} {orientation}: {screen / KB:.0f} KB on screen, poster {sizes['poster'] / KB:.0f} KB, folder {total / KB:.0f} KB"
        )
    if cells := getattr(module, "CELLS", None):
        scene["cells"] = cells
    (SCENES / scene_id / "scene.json").write_text(json.dumps(scene) + "\n")
    if problems:
        raise TooBig("\n".join(problems))
    return scene


# ---- what the stage knows ----


def _typescript(name: str, value, note: str) -> str:
    text = json.dumps(value, indent=2, ensure_ascii=False)
    # One line per list and per small object, so a change in a number is a one-line diff.
    text = re.sub(r"\[[^\[\]{}]*\]|\{[^\[\]{}]*\}", lambda m: re.sub(r"\s*\n\s*", " ", m.group()), text)
    text = re.sub(r"\[ (.*?) \]", r"[\1]", text)
    return f"/** {note} */\nexport const {name} = {text} as const;\n"


def write_data() -> None:
    header = "// Generated by art/export.py. Do not edit.\n\n"
    scenes = {p.parent.name: json.loads(p.read_text()) for p in sorted(SCENES.glob("*/scene.json"))}
    STAGE.mkdir(parents=True, exist_ok=True)
    (STAGE / "manifest.generated.ts").write_text(
        header
        + _typescript(
            "MANIFEST", scenes, "Scenes ready in public/scenes: hours, size in pixels and hour of the poster."
        )
    )
    window = {
        "paneAcrossCm": compose.PANE_ACROSS_CM,
        "paneAlongCm": compose.PANE_ALONG_CM,
        "barCm": compose.BAR_CM,
        "crossingCm": compose.CROSSING_CM,
        "leaves": compose.LEAVES,
        "bendMax": compose.BEND_MAX,
        "textMarginCm": compose.TEXT_MARGIN_CM,
    }
    camera = {k: CONFIG[k] for k in ("frames", "text", "heightMaxCm")}
    film = {
        "scale": compose.SCALE,
        "gamma": compose.GAMMA,
        "contrast": compose.CONTRAST,
        "saturation": compose.SATURATION,
    }
    (STAGE / "light.generated.ts").write_text(
        header
        + "\n".join(
            [
                _typescript("SUN", LIGHT["sun"], "Light of each half hour. Angles in degrees, colours linear."),
                _typescript("LAMP", LIGHT["lamp"], "The lamp, from `fromMinutes` on."),
                _typescript("FLAME", LIGHT["flame"], "A candle, multiplied by the `glow` layer."),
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
            Image.fromarray(compose.picture(data, when, view)).save(path)
            print("reference", path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenes", nargs="*")
    parser.add_argument("--from", dest="source", choices=("final", "preview"), default="final")
    parser.add_argument("--data", action="store_true", help="only the generated TypeScript")
    parser.add_argument("--references", type=Path, help="also write the graded main hours here")
    options = parser.parse_args()
    failed = False
    if not options.data:
        for scene_id in options.scenes or scene_ids():
            try:
                export_scene(scene_id, options.source)
            except TooBig as problem:
                failed = True
                print(f"over the limit:\n{problem}", file=sys.stderr)
            if options.references:
                write_references(scene_id, options.references)
    write_data()
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
