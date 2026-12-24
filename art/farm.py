"""Renders the scenes, one frame at a time, and picks up where it stopped.

python3 art/farm.py --preview booking      a quarter of the size, a few hours, and a contact sheet
python3 art/farm.py --minutes 9            final frames in order of priority; repeat until it says "done"
python3 art/farm.py --status               what is missing
python3 art/farm.py --recheck booking      a shared source changed: keep the frames if the picture did not

A frame is skipped while its signature holds: the sources of the scene, the camera and the angle of
that hour. Changing a colour in `light.json` costs nothing here, because colour is applied later.
"""

import argparse
import ast
import hashlib
import importlib
import json
import sys
import time
from pathlib import Path

ART = Path(__file__).resolve().parent
sys.path.insert(0, str(ART))

from lib import passes
from lib.lights import LAMP, LIGHT, entry

RENDER = Path("/home/user/render")
PRIORITY = [
    "booking", "booked", "goals", "birth", "medication",
    "day-morning", "day-lunch", "day-afternoon", "day-evening", "sleep", "done",
]  # fmt: skip
ORIENTATIONS = ("portrait", "landscape")
# Seen first: enough to judge a scene before the rest of the day is rendered.
MAIN_HOURS = (420, 540, 720, 930, 1050, LAMP)
PREVIEW_SCALE = 0.25
NOT_IN_PICTURE = {"compose.py", "preview.py", "exr.py", "layers.py"}


def scene_ids() -> list[str]:
    ids = [p.stem.replace("_", "-") for p in (ART / "scenes").glob("[a-z]*.py")]
    return sorted(ids, key=lambda i: (PRIORITY.index(i) if i in PRIORITY else len(PRIORITY), i))


def load_scene(scene_id: str):
    return importlib.import_module(f"scenes.{scene_id.replace('-', '_')}")


def layers_of(module, only_main: bool) -> list[tuple[str, str]]:
    """(variant, layer) pairs a scene needs."""
    keys = list(module.KEYS)
    if len(keys) > 8:
        main = [k for k in keys if k in MAIN_HOURS]
        keys = main if only_main else [*main, *(k for k in keys if k not in main)]
    names = ["amb", "height", *(f"key-{k}" for k in keys)]
    if getattr(module, "GLOW", False):
        names.append("glow")
    return [(variant, name) for variant in getattr(module, "VARIANTS", ("base",)) for name in names]


# ---- signatures ----


def _imports(path: Path) -> set[Path]:
    """Files under `art/` that a file imports directly."""
    found = set()
    package = path.parent.relative_to(ART).parts
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.ImportFrom):
            base = package[: len(package) - node.level + 1] if node.level else ()
            parts = (*base, *(node.module.split(".") if node.module else ()))
            targets = [parts, *((*parts, alias.name) for alias in node.names)]
        elif isinstance(node, ast.Import):
            targets = [tuple(alias.name.split(".")) for alias in node.names]
        else:
            continue
        found |= {f for t in targets if t and (f := ART.joinpath(*t).with_suffix(".py")).is_file()}
    return found


def _sources(path: Path) -> list[Path]:
    seen, queue = set(), [path, ART / "lib" / "passes.py"]
    while queue:
        current = queue.pop()
        if current not in seen and current.name not in NOT_IN_PICTURE:
            seen.add(current)
            queue += _imports(current)
    return sorted(seen)


def _meaning(path: Path) -> bytes:
    """The code without comments and spacing: tidying a file must not cost a night of rendering."""
    return ast.dump(ast.parse(path.read_text())).encode()


def _setup(orientation: str, variant: str, layer: str, samples: int, scale: float) -> str:
    """Everything a frame depends on that is not code."""
    kind, _, when = layer.partition("-")
    sun = entry(when) if kind == "key" else {}
    angles = [sun.get(k) for k in ("azimuth", "elevation", "positionCm")] + [(ART / "camera.json").read_text()]
    if when == LAMP:
        angles.append(LIGHT["lamp"]["pool"]["centerCm"])
    return hashlib.sha256(repr((orientation, variant, layer, samples, scale, angles)).encode()).hexdigest()[:16]


# ---- the queue ----


def jobs(scene_filter: list[str], orientations, preview: bool, only_main: bool):
    samples = passes.SAMPLES["preview" if preview else "final"]
    scale = PREVIEW_SCALE if preview else 1.0
    root = RENDER / ("preview" if preview else "final")
    for orientation in orientations:
        for scene_id in scene_ids():
            if scene_filter and scene_id not in scene_filter:
                continue
            module = load_scene(scene_id)
            sources = [_meaning(p) for p in _sources(Path(module.__file__))]
            for variant, layer in layers_of(module, only_main):
                name = layer if variant == "base" else f"{variant}-{layer}"
                path = root / scene_id / orientation / f"{name}.exr"
                setup = _setup(orientation, variant, layer, samples, scale)
                mark = hashlib.sha256(b"".join([setup.encode(), *sources])).hexdigest()[:16]
                yield {
                    "scene": scene_id, "orientation": orientation, "variant": variant, "layer": layer,
                    "path": path, "setup": setup, "mark": mark, "samples": samples, "scale": scale,
                }  # fmt: skip


def _note(job) -> dict:
    note = job["path"].with_suffix(".json")
    return json.loads(note.read_text()) if job["path"].exists() and note.exists() else {}


def is_done(job) -> bool:
    return _note(job).get("mark") == job["mark"]


def _log(text: str) -> None:
    line = f"{time.strftime('%H:%M:%S')} {text}"
    print(line, flush=True)
    with open(RENDER / "log" / f"farm-{time.strftime('%Y%m%d')}.log", "a") as handle:
        handle.write(line + "\n")


def run(queue: list[dict], minutes: float | None) -> bool:
    """Returns True when nothing is left."""
    start, built, scene, spent = time.time(), None, None, []
    deadline = start + minutes * 60 if minutes else None
    for position, job in enumerate(queue):
        slowest = max(spent, default=0)
        if deadline and time.time() + slowest > deadline:
            _log(f"stopped on time, {len(queue) - position} frames left")
            return False
        stage = (job["scene"], job["orientation"], job["variant"])
        if stage != built:
            for stale in job["path"].parent.glob("*.*.exr"):
                stale.unlink()
            scene = passes.new_scene(job["orientation"], job["samples"], job["scale"])
            load_scene(job["scene"]).build(scene, job["orientation"], job["variant"])
            built = stage
        waiting = time.time()
        try:
            seconds = passes.render(scene, job["layer"], job["path"], deadline)
        except passes.OutOfTime:
            _log(f"stopped waiting for the lock, {len(queue) - position} frames left")
            return False
        spent.append(seconds)
        note = {"mark": job["mark"], "setup": job["setup"], "samples": job["samples"], "seconds": round(seconds, 1)}
        job["path"].with_suffix(".json").write_text(json.dumps(note))
        waited = time.time() - waiting - seconds
        _log(f"{' '.join(stage)} {job['layer']} {seconds:.1f}s (waited {waited:.0f}s) {position + 1}/{len(queue)}")
    return True


def recheck(queue: list[dict]) -> None:
    """Renders one stale frame per scene and orientation again; if no pixel moved, the others are kept too.

    The objects library is shared: without this, touching one object would cost every scene its night.
    """
    import numpy as np

    from lib import exr

    groups: dict[tuple, list[dict]] = {}
    for job in queue:
        if _note(job).get("setup") == job["setup"]:
            groups.setdefault((job["scene"], job["orientation"], job["variant"]), []).append(job)
    for stage, stale in groups.items():
        witness = next((job for job in stale if job["layer"].startswith("key-")), stale[0])
        scene = passes.new_scene(witness["orientation"], witness["samples"], witness["scale"])
        load_scene(witness["scene"]).build(scene, witness["orientation"], witness["variant"])
        again = witness["path"].with_suffix(".again.exr")
        passes.render(scene, witness["layer"], again)
        same = np.array_equal(exr.read(again), exr.read(witness["path"]))
        again.unlink()
        for job in stale if same else ():
            job["path"].with_suffix(".json").write_text(json.dumps({**_note(job), "mark": job["mark"]}))
        _log(f"{' '.join(stage)} {len(stale)} frames {'kept' if same else 'must be rendered again'}")


def contact_sheet(scene_id: str) -> Path:
    """Every hour of a preview, graded, portrait and landscape side by side."""
    import numpy as np
    from PIL import Image

    from lib import compose, layers

    module, rows = load_scene(scene_id), []
    hours = [k.partition("-")[2] for _, k in layers_of(module, True) if k.startswith("key-")]
    for hour in dict.fromkeys(hours):
        when = hour if hour == LAMP else int(hour)
        row = []
        for orientation in ORIENTATIONS:
            folder = RENDER / "preview" / scene_id / orientation
            prefix = "full-" if (folder / "full-amb.exr").exists() else ""
            data, view = layers.load(folder, orientation, when, prefix)
            picture = Image.fromarray(compose.picture(data, when, view, opening=getattr(module, "OPENING", 1.0)))
            row.append(np.asarray(picture.resize((round(picture.width * 300 / picture.height), 300))))
        rows.append(np.concatenate(row, 1))
    rows += [np.zeros_like(rows[0])] * (len(rows) % 2)
    sheet = np.concatenate([np.concatenate(rows[i : i + 2], 1) for i in range(0, len(rows), 2)])
    path = RENDER / "preview" / scene_id / "sheet.png"
    Image.fromarray(sheet).save(path)
    return path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scenes", nargs="*", help="only these scenes")
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--orientation", choices=ORIENTATIONS)
    parser.add_argument("--main", action="store_true", help="only the main hours, at final size")
    parser.add_argument("--minutes", type=float, help="stop cleanly before this much time has passed")
    parser.add_argument("--status", action="store_true")
    parser.add_argument("--recheck", action="store_true", help="keep frames whose picture did not change")
    options = parser.parse_args()
    (RENDER / "log").mkdir(parents=True, exist_ok=True)

    orientations = (options.orientation,) if options.orientation else ORIENTATIONS
    everything = list(jobs(options.scenes, orientations, options.preview, options.preview or options.main))
    queue = [job for job in everything if not is_done(job)]
    print(f"{len(everything) - len(queue)} of {len(everything)} frames ready")
    if options.status:
        for job in queue:
            print("missing", job["scene"], job["orientation"], job["variant"], job["layer"])
        return
    if options.recheck:
        recheck(queue)
        return
    if run(queue, options.minutes):
        if options.preview and not options.orientation:
            for scene_id in dict.fromkeys(job["scene"] for job in everything):
                print("sheet", contact_sheet(scene_id))
        print("done")


if __name__ == "__main__":
    main()
