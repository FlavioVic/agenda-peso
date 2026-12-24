"""One camera for the whole product: straight down, same height, two crops.

Everything in `art/` is written in centimetres and converted with `CM`.
"""

import json
from dataclasses import dataclass
from pathlib import Path

import bpy

CONFIG = json.loads((Path(__file__).parents[1] / "camera.json").read_text())
CM = 1 / CONFIG["unitCm"]
HEIGHT_MAX_CM = CONFIG["heightMaxCm"]


@dataclass(frozen=True)
class Frame:
    """A picture of the table: size in pixels, and which centimetres it covers."""

    orientation: str
    width: int
    height: int
    cm_per_px: float
    center: tuple[float, float]

    def pixel(self, x_cm: float, y_cm: float) -> tuple[float, float]:
        """Where a point of the table lands, in pixels from the top left."""
        return (
            self.width / 2 + (x_cm - self.center[0]) / self.cm_per_px,
            self.height / 2 - (y_cm - self.center[1]) / self.cm_per_px,
        )

    def scaled(self, factor: float) -> "Frame":
        width, height = round(self.width * factor), round(self.height * factor)
        return Frame(self.orientation, width, height, self.cm_per_px * self.width / width, self.center)


def frame(orientation: str) -> Frame:
    f = CONFIG["frames"][orientation]
    return Frame(orientation, f["width"], f["height"], f["spanCm"] / f["width"], tuple(f["centerCm"]))


def place(scene, orientation: str) -> None:
    f = frame(orientation)
    distance = CONFIG["distanceCm"]
    data = bpy.data.cameras.new("camera")
    data.sensor_width = data.sensor_height = CONFIG["sensorMm"]
    data.sensor_fit = "HORIZONTAL"
    data.lens = CONFIG["sensorMm"] * distance / CONFIG["frames"][orientation]["spanCm"]
    data.dof.use_dof = True
    data.dof.focus_distance = (distance - CONFIG["focusCm"]) * CM
    # Blender reads one unit as a metre; ours is 10 cm, so the stop is scaled to keep a real lens.
    data.dof.aperture_fstop = CONFIG["fStop"] * CM
    camera = bpy.data.objects.new("camera", data)
    camera.location = (f.center[0] * CM, f.center[1] * CM, distance * CM)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = f.width, f.height


def crop(scene, orientation: str, center_cm, size_px) -> Frame:
    """Render only a window of the final frame, at final pixel density."""
    f = frame(orientation)
    cx, cy = f.pixel(*center_cm)
    x0 = max(0, min(f.width - size_px[0], round(cx - size_px[0] / 2)))
    y0 = max(0, min(f.height - size_px[1], round(cy - size_px[1] / 2)))
    r = scene.render
    r.use_border = r.use_crop_to_border = True
    r.border_min_x, r.border_max_x = x0 / f.width, (x0 + size_px[0]) / f.width
    r.border_min_y, r.border_max_y = 1 - (y0 + size_px[1]) / f.height, 1 - y0 / f.height
    center = (
        f.center[0] + (x0 + size_px[0] / 2 - f.width / 2) * f.cm_per_px,
        f.center[1] - (y0 + size_px[1] / 2 - f.height / 2) * f.cm_per_px,
    )
    return Frame(orientation, size_px[0], size_px[1], f.cm_per_px, center)
