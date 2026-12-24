"""Quick look at food and paper under the light of an hour, at final pixel density.

python3 art/objects/soft/preview.py '{"pear": {"at": [0, 0], "turn": 20}}' --hour 9 --px 440 440 --out pear.png

`dish` puts a piece of the crockery under the food: "plate", "small-plate", "bowl" or "cup".
Names that start with `hard.` come from the other set, to judge both together.
Sun and room light are summed in one render. The window is not drawn unless --window is given.
"""

import argparse
import importlib
import json
import sys
import tempfile
import time
from pathlib import Path

import bpy
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from lib import camera, compose, exr, lights, passes, shapes  # noqa: E402
from objects.hard import crockery  # noqa: E402

# Dish of the crockery set, and the height, in cm, where the food goes. The cup is filled from the table up.
DISHES = {"plate": 0.72, "small-plate": 0.62, "bowl": 4.2, "cup": 0.0}


def light(scene, hour):
    row = lights.entry(round(hour * 60) if hour < 18.5 else lights.LAMP)
    lights.use(scene, "key-lamp" if row is lights.LIGHT["lamp"] else f"key-{row['minutes']}")
    for name in ("sun", "lamp"):
        scene.objects[name].data.color = row["sun"]
    for item in scene.objects:
        if item.name.startswith("pane-"):
            item.hide_render = False
            item.data.color = row["sky"]
    lights._set_room(scene, lights.Vector((0, 0.82, 0.57)), 0.035, 0.16)


def put(scene, items):
    for name, options in items.items():
        options = dict(options)
        at, turn, dish = options.pop("at", (0, 0)), options.pop("turn", 0), options.pop("dish", None)
        z = at[2] if len(at) > 2 else 0
        if dish:
            shapes.put(crockery.build(scene.collection, dish), at[0], at[1], z)
            z += DISHES[dish]
        name = name.split("#")[0]
        module = importlib.import_module(f"objects.{name}" if name.startswith("hard.") else f"objects.soft.{name}")
        shapes.put(getattr(module, options.pop("build", "build"))(scene.collection, **options), at[0], at[1], z, turn)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("items", help='{"module": {options, "at": [x, y], "turn": degrees, "dish": "plate"}}')
    p.add_argument("--hour", type=float, default=9)
    p.add_argument("--look", type=float, nargs=2, default=(0, 0), help="centre of the picture, in cm")
    p.add_argument("--px", type=int, nargs=2, default=(440, 440))
    p.add_argument("--zoom", type=float, default=1.0, help="1 is the density of the final picture")
    p.add_argument("--samples", type=int, default=28)
    p.add_argument("--window", action="store_true")
    p.add_argument("--flame", type=float, nargs=3, help="with --window, adds the glow layer; candle flame in cm")
    p.add_argument("--out", required=True)
    a = p.parse_args()

    if a.zoom != 1:
        frame = camera.CONFIG["frames"]["landscape"]
        frame["width"], frame["height"] = round(frame["width"] * a.zoom), round(frame["height"] * a.zoom)
    scene = passes.new_scene("landscape", a.samples)
    start = time.time()
    put(scene, json.loads(a.items))
    built = time.time() - start
    view = camera.crop(scene, "landscape", tuple(a.look), tuple(a.px))
    when = round(a.hour * 60) if a.hour < 18.5 else lights.LAMP
    with tempfile.TemporaryDirectory() as folder:
        if a.window:
            layers = {}
            took = 0
            names = {"amb": "amb", "key": f"key-{when}", "height": "height"}
            if a.flame:
                lights.place_flame(scene, a.flame)
                names["glow"] = "glow"
            for name, layer in names.items():
                took += passes.render(scene, layer, f"{folder}/{name}.exr")
                layers[name] = exr.read(f"{folder}/{name}.exr")
            layers["height"] = gaussian_filter(layers["height"][..., 0], 0.25 / view.cm_per_px)
            result = compose.picture(layers, when, view, box=None)
        else:
            light(scene, a.hour)
            scene.render.filepath = f"{folder}/shot.exr"
            with passes.render_lock():
                begin = time.time()
                bpy.ops.render.render(write_still=True)
                took = time.time() - begin
            shown = compose.film(exr.read(scene.render.filepath))
            result = (np.clip(shown + compose.grain(shown.shape[:2], shown), 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(result).save(a.out)
    print(f"built {built:.1f}s rendered {took:.1f}s -> {a.out}", flush=True)


if __name__ == "__main__":
    main()
