"""Pattern: olives, the food so many people leave aside."""

import math

from objects.hard import fork
from objects.soft import olives
from scenes._served import dish, rest

KEYS = [900]

LAYOUT = {
    "landscape": {"saucer": (2.2, 1.6, 0, 1.15), "fork": (12.6, -0.6, 82)},
    "portrait": {"saucer": (-4.0, 0.8, 0, 1.0), "fork": (9.2, 0.4, 72, 0.9)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(dish(scene.collection, "saucer", olives.build(scene.collection), turn=math.radians(20)), *at["saucer"])
    rest(fork.build(scene.collection), *at["fork"])
