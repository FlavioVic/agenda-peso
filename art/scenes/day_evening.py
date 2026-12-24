"""A common day, evening: egg on bread, the dinner of many homes."""

import math

from lib.lights import LAMP
from objects.soft import egg_bread
from scenes._served import dish, rest

KEYS = [LAMP]

LAYOUT = {"landscape": (3.6, 0.6, 0, 1.2), "portrait": (0.0, 0.0, 0, 1.0)}


def build(scene, orientation: str, variant: str = "base") -> None:
    supper = dish(scene.collection, "small-plate", egg_bread.build(scene.collection), turn=math.radians(40))
    rest(supper, *LAYOUT[orientation])
