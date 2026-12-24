"""Every organic object with its size and hour, for the checks and the contact sheet.

python3 art/objects/soft/catalog.py measure
python3 art/objects/soft/catalog.py sheet sheet-soft.png [0, 1 or 2, to redo one table]
"""

import importlib
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))

# name: (module, options, dish, longest side expected in cm without the dish)
OBJECTS = {
    "agenda, phone": ("agenda", {}, None, 25.7),
    "lunch": ("lunch", {}, "plate", 20.5),
    "coffee": ("coffee", {}, "cup", 7.8),
    "french roll": ("french_roll", {}, None, 16.0),
    "egg on a roll": ("egg_bread", {}, "small-plate", 14.0),
    "biscuits": ("biscuits", {}, None, 9.5),
    "cake": ("cake", {}, "small-plate", 14.0),
    "pear": ("pear", {}, None, 12.4),
    "banana": ("banana", {}, None, 16.5),
    "orange": ("orange", {}, None, 7.6),
    "olives": ("olives", {}, "saucer", 7.6),
    "egg and peanuts": ("allergens", {}, None, 15.0),
    "letter": ("letter", {}, None, 21.0),
    "envelope": ("envelope", {}, None, 29.4),
    "pocketbook": ("pocketbook", {}, None, 14.7),
    "pen": ("pens", {}, None, 14.2),
    "pencil": ("pens", {"kind": "pencil"}, None, 14.2),
}
# Tables for the contact sheet, each one as large as the frame: name, x, y in cm and turn in degrees.
TABLES = (
    (("lunch", -13, 1, 0), ("coffee", 9.5, 9, 0), ("biscuits", 21, 9, 0), ("cake", 16, -7, -24)),
    (
        ("french roll", -18, 10.5, 12), ("egg on a roll", -17, -6.5, 40), ("pear", -3.5, 11, -20), ("orange", -2, 0, 0),
        ("banana", 1, -11, 12), ("olives", 8.5, 9, 0), ("egg and peanuts", 18, -9, 0), ("pocketbook", 21.5, 7, -6),
    ),
    (
        ("agenda, phone", -14, 6, -3), ("letter", 11, 9, 86), ("envelope", 10, -8, 94),
        ("pen", -17, -8.5, 14), ("pencil", -17, -14, 6),
    ),
)  # fmt: skip
HOUR = 9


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
    for name, (module, options, _, expected) in OBJECTS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        source = importlib.import_module(f"objects.soft.{module}")
        start = time.time()
        root = source.build(scene.collection, **options)
        took = time.time() - start
        low, high = bounds()
        size = (high - low) * 10
        orphans = [o.name for o in scene.objects if o.parent is None and o != root]
        ok = abs(max(size[:2]) - expected) < expected * 0.12 and low[2] > -0.13 and not orphans
        failed |= not ok
        print(
            f"{'ok ' if ok else 'BAD'} {name:16} {size[0]:5.1f} x {size[1]:4.1f} x {size[2]:4.1f} cm, "
            f"lowest {low[2] * 10:5.2f}, {len(scene.objects)} objects, {took:4.1f} s {orphans or ''}",
            flush=True,
        )
    return failed


def sheet(out, only=None):
    """Every table at final density under plain morning sun, one render each, stacked in one picture."""
    from PIL import Image

    from lib import camera
    from objects.soft.preview import DISHES, shoot

    # The tables are drawn around the middle of the picture, which is not the origin of the scene.
    left, up = camera.CONFIG["frames"]["landscape"]["centerCm"]
    pictures = []
    for number, table in enumerate(TABLES):
        path = Path(out).with_suffix(f".{number}.png")
        if only is None or only == number or not path.exists():
            items = []
            for name, x, y, turn in table:
                module, options, dish, _ = OBJECTS[name]
                items.append((module, options, dish, (x + left, y + up, DISHES.get(dish, 0)), turn))
            shoot(items, path, HOUR, (left, up), size=(1920, 1200), samples=16)
        pictures.append(Image.open(path))
    canvas = Image.new("RGB", (pictures[0].width, sum(p.height for p in pictures)))
    top = 0
    for picture in pictures:
        canvas.paste(picture, (0, top))
        top += picture.height
    canvas.save(out)


if __name__ == "__main__":
    if sys.argv[1] == "measure":
        sys.exit(measure())
    sheet(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else None)
