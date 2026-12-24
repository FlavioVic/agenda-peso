"""Quick look at food and paper under the light of an hour, at final pixel density.

python3 art/objects/soft/preview.py pear --turn 20 --hour 9 --px 440 440 --out pear.png
python3 art/objects/soft/preview.py lunch --dish plate --hour 12 --look -3 0 --px 600 600 --out lunch.png

`--dish` puts a piece of the crockery under the food. Sun and room light are summed in one render, without the window:
the hardest test for a model, and the cheapest one. For the picture the visitor sees, use `lib.preview`.
"""

import argparse
import importlib
import sys
import tempfile
import time
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from lib import camera, compose, exr, lights, passes, shapes
from objects.hard import crockery

# Dish of the crockery set, and the height, in cm, where the food goes. The cup holds 5.65 cm of coffee.
DISHES = {"plate": 0.72, "small-plate": 0.62, "saucer": 0.42, "cup": 5.65}


def light(scene, hour):
    """Everything on at once: the sun of the hour, or the lamp, over the soft light of the room."""
    row = lights.entry(round(hour * 60) if hour < 18.5 else lights.LAMP)
    lights.use(scene, "key-lamp" if row is lights.LIGHT["lamp"] else f"key-{row['minutes']}")
    for name in ("sun", "lamp"):
        scene.objects[name].data.color = row["sun"]
    for item in scene.objects:
        if item.name.startswith("pane-"):
            item.hide_render = False
            item.data.color = row["sky"]
    lights._set_room(scene, lights.Vector((0, 0.82, 0.57)), 0.035, 0.16)


def place(scene, items):
    for module, options, dish, at, turn in items:
        if dish:
            shapes.put(crockery.build(scene.collection, dish), at[0], at[1])
        source = importlib.import_module(f"objects.soft.{module}")
        shapes.put(source.build(scene.collection, **options), *at, turn)


def shoot(items, out, hour=9, look=(0, 0), size=(440, 440), samples=28):
    """`items` are (module, options, dish, (x, y, z), turn). One render, one picture."""
    scene = passes.new_scene("landscape", samples)
    start = time.time()
    place(scene, items)
    built = time.time() - start
    camera.crop(scene, "landscape", look, size)
    light(scene, hour)
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = f"{folder}/shot.exr"
        with passes.render_lock():
            start = time.time()
            bpy.ops.render.render(write_still=True)
        shown = compose.film(exr.read(scene.render.filepath))
    shown = np.clip(shown + compose.grain(shown.shape[:2], shown), 0, 1)
    Image.fromarray((shown * 255 + 0.5).astype(np.uint8)).save(out)
    print(f"built {built:.1f}s rendered {time.time() - start:.1f}s -> {out}", flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("module")
    p.add_argument("--kind", help="for pens: fountain_pen or pencil")
    p.add_argument("--dish", choices=DISHES)
    p.add_argument("--turn", type=float, default=0)
    p.add_argument("--hour", type=float, default=9, help="0 to 24; after 18h30 it is the lamp")
    p.add_argument("--look", type=float, nargs=2, default=(0, 0), help="centre of the picture, in cm")
    p.add_argument("--px", type=int, nargs=2, default=(440, 440))
    p.add_argument("--samples", type=int, default=28)
    p.add_argument("--out", required=True)
    a = p.parse_args()
    options = {"kind": a.kind} if a.kind else {}
    shoot([(a.module, options, a.dish, (0, 0, DISHES.get(a.dish, 0)), a.turn)], a.out, a.hour, a.look, a.px, a.samples)


if __name__ == "__main__":
    main()
