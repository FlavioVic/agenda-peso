"""Birth: a birthday, one slice of cake with the candle lit."""

import bpy

from lib import lights
from objects.soft import cake
from scenes._served import dish, rest

KEYS = [540]
OPENING = 0.85
GLOW = True

LAYOUT = {"landscape": (6.0, 0.6, -20), "portrait": (0.4, -0.6, -22, 0.88)}


def build(scene, orientation: str, variant: str = "base") -> None:
    slice_ = cake.build(scene.collection)
    rest(dish(scene.collection, "small-plate", slice_, x=0.5, y=-1.2), *LAYOUT[orientation])
    bpy.context.view_layer.update()
    lights.place_flame(scene, cake.flame_position(slice_))
