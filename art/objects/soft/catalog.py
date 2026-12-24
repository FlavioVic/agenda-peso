"""Every organic object with its size and hour, for the checks and the contact sheet.

python3 art/objects/soft/catalog.py measure
python3 art/objects/soft/catalog.py sheet /home/user/render/objetos/sheet-soft.png [name ...]
"""

import importlib
import json
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))

# name: (items for preview.py, hour, tile in px at final density, centre in cm, longest side expected in cm, without the dish)
OBJECTS = {
    "lunch": ({"lunch": {"dish": "plate"}}, 12, (1000, 1000), (0, 0), 20.5),
    "pear": ({"pear": {"turn": -20}}, 9, (560, 460), (0, 0), 12.4),
    "cake": ({"cake": {"dish": "small-plate", "turn": -24}}, 9, (560, 460), (0, 0), 14.0),
    "coffee and bread": ({"coffee_bread": {"dish": "cup", "at": [6.5, 1]}}, 9, (900, 460), (-0.5, 0), 25.0),
    "papaya": ({"papaya": {"turn": 20}}, 9, (560, 460), (0, 0), 15.0),
    "olives": ({"hard.crockery": {"kind": "saucer"}, "leftovers": {"kind": "olives", "at": [0, 0, 0.42]}}, 9, (560, 460), (0, 0), 7.0),
    "finished plate": ({"leftovers": {"dish": "plate"}, "hard.cutlery": {"kind": "fork", "at": [1, -1, 2.0], "turn": 60}}, 9, (760, 700), (0, 0), 19.0),
    "egg on toast": ({"egg_bread": {"dish": "small-plate", "turn": 40}}, 9, (560, 540), (0, 0), 14.0),
    "biscuit pair": ({"biscuits": {"build": "pair"}}, 9, (560, 460), (0, 0), 11.0),
    "peanuts under a glass": ({"allergens": {"build": "handful"}, "hard.glassware": {"upside_down": True}}, 9, (560, 460), (0, 0), 5.0),
    "soup": ({"soup": {"dish": "bowl"}}, 9, (560, 540), (0, 0), 13.0),
    "banana and apple": ({"fruit": {}}, 9, (900, 540), (0.5, 0), 25.6),
    "egg and peanuts": ({"allergens": {"opened": True}}, 9, (560, 540), (0, -2), 17.5),
    "biscuits": ({"biscuits": {}}, 9, (900, 460), (0, 1), 26.5),
    "letter": ({"paper": {"kind": "letter", "turn": 38}}, 9, (560, 540), (0, 0), 21.0),
    "envelope": ({"paper": {"kind": "envelope", "turn": 10}}, 9, (560, 540), (0, 6), 29.4),
    "notebook": ({"paper#n": {"kind": "notebook", "turn": -8}}, 9, (900, 460), (0, 0), 21.9),
    "napkin": ({"paper#g": {"kind": "napkin", "turn": 18}}, 9, (560, 460), (3, 3), 19.8),
    "pen": ({"pens": {"turn": 26}}, 9, (560, 460), (0, 0), 14.2),
    "pencil": ({"pens#p": {"kind": "pencil", "turn": -30}}, 9, (560, 460), (0, 0), 14.2),
}
GAP = 8
# Columns of each row of the sheet; names in the same column are stacked.
ROWS = [
    [["lunch"], ["finished plate"], ["cake", "envelope"]],
    [["coffee and bread"], ["pear"], ["papaya"], ["olives"]],
    [["banana and apple"], ["egg on toast"], ["egg and peanuts"], ["soup"]],
    [["biscuits"], ["biscuit pair"], ["peanuts under a glass"], ["napkin"]],
    [["notebook"], ["pen"], ["pencil"], ["letter"]],
]


def measure():
    import bpy
    import numpy as np

    def bounds():
        bpy.context.view_layer.update()
        graph = bpy.context.evaluated_depsgraph_get()
        shapes, low, high = {}, np.full(3, np.inf), np.full(3, -np.inf)
        for item in graph.object_instances:
            if item.object.type != "MESH":
                continue
            key = item.object.name
            if key not in shapes:
                co = np.empty(len(item.object.data.vertices) * 3, np.float32)
                item.object.data.vertices.foreach_get("co", co)
                shapes[key] = co.reshape(-1, 3)
            if len(shapes[key]):
                m = np.array(item.matrix_world)
                points = shapes[key] @ m[:3, :3].T + m[:3, 3]
                low, high = np.minimum(low, points.min(0)), np.maximum(high, points.max(0))
        return low, high

    failed = False
    for name, (items, *_, expected) in OBJECTS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        for module, options in items.items():
            if module.startswith("hard."):
                continue
            options = {k: v for k, v in options.items() if k not in ("dish", "turn", "at")}
            source = importlib.import_module(f"objects.soft.{module.split('#')[0]}")
            start = time.time()
            root = getattr(source, options.pop("build", "build"))(scene.collection, **options)
            took = time.time() - start
        low, high = bounds()
        size = (high - low) * 10
        orphans = [o.name for o in scene.objects if o.parent is None and o != root]
        ok = abs(max(size[:2]) - expected) < expected * 0.12 and low[2] > -0.13 and not orphans
        failed |= not ok
        print(f"{'ok ' if ok else 'BAD'} {name:18} {size[0]:5.1f} x {size[1]:4.1f} x {size[2]:4.1f} cm, lowest {low[2] * 10:5.2f}, "
              f"{len(scene.objects)} objects, {took:4.1f} s {orphans or ''}", flush=True)
    return failed


def sheet(out, only=()):
    from PIL import Image, ImageDraw, ImageFont

    folder = Path(out).with_suffix("")
    folder.mkdir(parents=True, exist_ok=True)
    for name, (items, hour, size, look, _) in OBJECTS.items():
        path = folder / f"{name}.png"
        if path.exists() and name not in only:
            continue
        subprocess.run([sys.executable, "-W", "ignore", str(HERE / "preview.py"), json.dumps(items), "--hour", str(hour), "--px", *map(str, size),
                        "--look", *map(str, look), "--samples", "40", "--out", str(path)], check=True, stdout=subprocess.DEVNULL)
        print(name, flush=True)
    width = max(sum(OBJECTS[column[0]][2][0] + GAP for column in row) for row in ROWS)
    canvas = Image.new("RGB", (width, 0), (18, 18, 18))
    font, bottom = ImageFont.load_default(18), 0
    for row in ROWS:
        top, x = bottom, 0
        for column in row:
            y = top
            for name in column:
                tile = Image.open(folder / f"{name}.png")
                pen = ImageDraw.Draw(tile)
                pen.rectangle((0, 0, 20 + pen.textlength(name, font), 32), fill=(18, 18, 18))
                pen.text((10, 6), name, fill=(200, 200, 200), font=font)
                if y + tile.height > canvas.height:
                    canvas = canvas.crop((0, 0, width, y + tile.height))
                canvas.paste(tile, (x, y))
                y += tile.height + GAP
            x += tile.width + GAP
            bottom = max(bottom, y)
    canvas.save(out)


if __name__ == "__main__":
    if sys.argv[1] == "measure":
        sys.exit(measure())
    sheet(sys.argv[2], sys.argv[3:])
