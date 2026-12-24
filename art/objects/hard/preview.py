"""Quick look at hard objects under the light of an hour, at final pixel density.

python3 art/objects/hard/preview.py '{"scale": {}, "weights": {"at": [9, 4], "turn": 20}}' \
    --hour 9 --look 0 0 --px 440 440 --out /home/user/render/objetos/scale.png

Sun and room light are summed in a single render, which is the same as composing the two
layers, at half the cost. The window is not drawn.
"""

import argparse
import importlib
import json
import math
import sys
import tempfile
import time
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from lib import camera, compose, lights, passes  # noqa: E402

CM = camera.CM


def light(scene, hour):
    """Sun or lamp of the hour plus the soft light of the room."""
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
        at, turn = options.pop("at", (0, 0)), options.pop("turn", 0)
        module = importlib.import_module(f"objects.hard.{name.split('#')[0]}")
        root = getattr(module, options.pop("build", "build"))(scene.collection, **options)
        root.location = (at[0] * CM, at[1] * CM, (at[2] if len(at) > 2 else 0) * CM)
        root.rotation_euler.z = math.radians(turn)


def shoot(scene, out):
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = f"{folder}/shot.exr"
        with passes.render_lock():
            start = time.time()
            bpy.ops.render.render(write_still=True)
            took = time.time() - start
        image = bpy.data.images.load(scene.render.filepath)
        image.colorspace_settings.name = "Non-Color"
        width, height = image.size
        pixels = np.empty(width * height * 4, np.float32)
        image.pixels.foreach_get(pixels)
        bpy.data.images.remove(image)
    display = compose.film(pixels.reshape(height, width, 4)[::-1, :, :3])
    display = display + compose.grain((height, width), display)
    Image.fromarray(np.clip(display * 255 + 0.5, 0, 255).astype("uint8")).save(out)
    return took


def main():
    p = argparse.ArgumentParser()
    p.add_argument("items", help='{"module": {options, "at": [x, y], "turn": degrees}}')
    p.add_argument("--hour", type=float, default=9)
    p.add_argument("--look", type=float, nargs=2, default=(0, 0), help="centre of the picture, in cm")
    p.add_argument("--px", type=int, nargs=2, default=(440, 440))
    p.add_argument("--zoom", type=float, default=1.0, help="1 is the density of the final picture")
    p.add_argument("--samples", type=int, default=28)
    p.add_argument("--out", required=True)
    a = p.parse_args()

    if a.zoom != 1:
        frame = camera.CONFIG["frames"]["landscape"]
        frame["width"], frame["height"] = round(frame["width"] * a.zoom), round(frame["height"] * a.zoom)
    scene = passes.new_scene("landscape", a.samples)
    light(scene, a.hour)
    before = set(scene.objects)
    start = time.time()
    put(scene, json.loads(a.items))
    built = time.time() - start
    camera.crop(scene, "landscape", tuple(a.look), tuple(a.px))
    took = shoot(scene, a.out)
    faces = sum(len(o.data.polygons) for o in set(scene.objects) - before if o.type == "MESH")
    print(f"built {built:.1f}s rendered {took:.1f}s faces {faces} -> {a.out}", flush=True)


if __name__ == "__main__":
    main()
