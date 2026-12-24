"""Every hard object with the sizes it must have, for the contact sheet and the checks.

python3 art/objects/hard/catalog.py measure
python3 art/objects/hard/catalog.py sheet /home/user/render/objetos/sheet.png [--full] ["--only=corda;halter"]
"""

import importlib
import sys
import tempfile
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from lib import camera, passes  # noqa: E402
from lib.camera import CM  # noqa: E402
from objects.hard import preview  # noqa: E402

COLUMNS, CAPTION, PAPER = 6, 30, (12, 12, 13)

# label: (module, builder, options, expected longest side in cm, hour of its scene,
#         centre of the 100% crop in cm)
OBJECTS = {
    "balança": ("scale", "build", {"needle": 24}, 24.7, 9, (0, -6)),
    "pesos": ("weights", "build_set", {}, 20.0, 9, (3.5, 0)),
    "frasco, cartela, cápsulas": ("capsules", "build", {}, 16.5, 13, (0, -3)),
    "despertador": ("alarm_clock", "build", {}, 13.1, 9, (0, 2)),
    "óculos": ("glasses", "build", {}, 14.0, 9, (0, 0)),
    "estetoscópio": ("stethoscope", "build", {}, 25.4, 12, (6, -7)),
    "metro": ("folding_rule", "build", {}, 25.2, 11, (-5, 0)),
    "corda": ("jump_rope", "build", {}, 21.9, 17, (-2, -5)),
    "halter": ("dumbbell", "build", {}, 17.6, 17, (-3, 0)),
    "garrafa": ("bottle", "build", {}, 23.2, 17, (6, 0)),
    "chaves e moedas": ("keys_coins", "build", {}, 14.2, 10, (0, -1)),
    "chave de latão": ("brass_key", "build", {}, 11.6, 9, (0, 0)),
    "garfo": ("cutlery", "build", {"kind": "fork"}, 20.0, 15, (4, 0)),
    "faca": ("cutlery", "build", {"kind": "knife"}, 21.7, 12, (4, 0)),
    "colher": ("cutlery", "build", {"kind": "spoon"}, 19.1, 20, (4, 0)),
    "copo de água": ("glassware", "build", {"content": "water"}, 8.8, 16, (0, 0)),
    "copo de leite": ("glassware", "build", {"content": "milk"}, 8.8, 14, (0, 0)),
    "copo virado": ("glassware", "build", {"upside_down": True}, 8.8, 14, (0, 0)),
    "prato raso": ("crockery", "build", {"kind": "plate"}, 26.0, 12, (9, -8)),
    "prato pequeno": ("crockery", "build", {"kind": "small-plate"}, 19.0, 9, (5, -4)),
    "tigela": ("crockery", "build", {"kind": "bowl"}, 15.0, 20, (0, 0)),
    "xícara e pires": ("crockery", "build", {"kind": "cup"}, 15.0, 7.5, (0, 0)),
    "marmita": ("lunchbox", "build", {}, 20.5, 10, (3, 2)),
}


def _bounds(collection):
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for item in collection.objects:
        if item.type == "MESH":
            world = item.evaluated_get(graph).matrix_world
            co = np.empty(len(item.data.vertices) * 3)
            item.data.vertices.foreach_get("co", co)
            points.append(co.reshape(-1, 3) @ np.array(world.to_3x3()).T + np.array(world.translation))
    points = np.concatenate(points) / CM
    return points.min(0), points.max(0)


def measure():
    """Each object alone in an empty file: size, contact with the table, time and leftovers."""
    failed = False
    print(f"{'objeto':28}{'cm (x, y, z)':>22}{'base':>7}{'faces':>9}{'s':>6}  sobra")
    for label, (module, builder, options, expected, *_rest) in OBJECTS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        collection = bpy.data.collections.new("test")
        bpy.context.scene.collection.children.link(collection)
        build = getattr(importlib.import_module(f"objects.hard.{module}"), builder)
        start = time.time()
        root = build(collection, **options)
        spent = time.time() - start
        low, high = _bounds(collection)
        size = high - low
        faces = sum(len(o.data.polygons) for o in collection.objects if o.type == "MESH")
        stray = [o.name for o in bpy.data.objects if o.name not in collection.objects]
        stray += [m.name for m in bpy.data.meshes if not m.users] + [c.name for c in bpy.data.curves]
        ok = abs(size.max() - expected) <= 0.03 * expected and abs(low[2]) < 0.06 and spent < 5 and not stray
        ok = ok and high[2] <= camera.HEIGHT_MAX_CM and root.matrix_world.translation == Vector((0, 0, 0))
        failed |= not ok
        dims = " x ".join(f"{v:.1f}" for v in size)
        print(
            f"{label:28}{dims:>22}{low[2]:>7.2f}{faces:>9}{spent:>6.1f}  {stray or 'nenhuma'}{'' if ok else '   <- conferir'}"
        )
    return failed


def sheet(out, full=False, only=()):
    """All at the same scale at 9h, or with `full` a 100% crop of each at the hour of its scene.
    `only` renders those again and keeps the rest of the picture on disk."""
    for module, *_ in OBJECTS.values():
        # Loaded together, so that editing a file during a long run cannot mix two versions.
        importlib.import_module(f"objects.hard.{module}")
    cell, zoom, samples = (480, 1.0, 24) if full else (400, 0.42, 20)
    frame = camera.CONFIG["frames"]["landscape"]
    original = (frame["width"], frame["height"])
    frame["width"], frame["height"] = (round(v * zoom) for v in original)
    rows = -(-len(OBJECTS) // COLUMNS)
    page = Image.new("RGB", (COLUMNS * cell, rows * (cell + CAPTION)), PAPER)
    if only:
        page.paste(Image.open(out))
    draw = ImageDraw.Draw(page)
    font = ImageFont.truetype("DejaVuSans.ttf", 16)
    for i, (label, (module, builder, options, _, hour, focus)) in enumerate(OBJECTS.items()):
        x, y = (i % COLUMNS) * cell, (i // COLUMNS) * (cell + CAPTION)
        if not only or label in only:
            scene = passes.new_scene("landscape", samples)
            preview.light(scene, hour if full else 9)
            # A row of pieces starts at its origin; everything else is centred on it.
            start = -10 if builder == "build_set" else 0
            preview.put(scene, {module: {"build": builder, "at": [start, 0], **options}})
            camera.crop(scene, "landscape", (focus[0] + start, focus[1]) if full else (0, 0), (cell, cell))
            with tempfile.NamedTemporaryFile(suffix=".png") as shot:
                preview.shoot(scene, shot.name)
                page.paste(Image.open(shot.name), (x, y))
            print(label, flush=True)
        draw.rectangle((x, y + cell, x + cell, y + cell + CAPTION), fill=PAPER)
        draw.text((x + 8, y + cell + 6), label, fill=(200, 198, 190), font=font)
        page.save(out)
    frame["width"], frame["height"] = original


if __name__ == "__main__":
    if sys.argv[1] == "measure":
        sys.exit(measure())
    chosen = [a.partition("=")[2].split(";") for a in sys.argv if a.startswith("--only=")]
    sheet(sys.argv[2], full="--full" in sys.argv, only=chosen[0] if chosen else ())
