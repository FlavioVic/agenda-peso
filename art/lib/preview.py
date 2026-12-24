"""One call from a `build` function to a graded picture, for whoever is modelling an object."""

import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

from . import camera, compose, exr, passes


def picture(build, out, when=540, orientation="landscape", width=480, samples=20, crop=None, windowed=True):
    """Render `build(scene)` on the table and save it as the visitor will see it.

    `width` shrinks the whole frame. `crop=((x_cm, y_cm), (w_px, h_px))` shows a piece at 100% instead.
    `windowed=False` leaves the window out: plain sun, the hardest test for a model.
    """
    full = camera.frame(orientation)
    scale = 1.0 if crop else width / full.width
    scene = passes.new_scene(orientation, samples, scale)
    build(scene)
    view = camera.crop(scene, orientation, *crop) if crop else full.scaled(scale)
    layers, seconds = {}, []
    with tempfile.TemporaryDirectory() as folder:
        for name, layer in (("amb", "amb"), ("key", f"key-{when}"), ("height", "height")):
            path = Path(folder) / f"{layer}.exr"
            seconds.append(round(passes.render(scene, layer, path), 1))
            layers[name] = exr.read(path)
    layers["height"] = layers["height"][..., 0]
    rows, columns = layers["amb"].shape[:2]
    view = camera.Frame(orientation, columns, rows, view.cm_per_px, view.center)
    box = None if windowed else {"left": -9, "right": -9, "top": 9, "bottom": 9}
    if windowed:
        result = compose.picture(layers, when, view, box=box)
    else:
        light = compose_entry(when)
        color = layers["amb"] * np.array(light["sky"]) + layers["key"] * np.array(light["sun"])
        result = (compose.film(color.astype(np.float32)) * 255 + 0.5).astype(np.uint8)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(result).save(out)
    print("seconds", dict(zip(("amb", "key", "height"), seconds)), out, flush=True)
    return result


def compose_entry(when):
    from .lights import entry

    return entry(when)
