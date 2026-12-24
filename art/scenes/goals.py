"""Goals: eating better is the first answer, and the table fills with what the person wants."""

from objects.soft import banana, orange, pear
from scenes._served import rest

KEYS = [480]
VARIANTS = ("base", "full")

LAYOUT = {
    "landscape": {"pear": (-1.6, 7.2, -24, 1.15), "banana": (1.4, -6.4, 8), "orange": (10.8, 6.2, 200)},
    "portrait": {"pear": (-0.6, 0.4, 68, 1.05), "banana": (-9.3, 0.4, 100, 0.95), "orange": (9.6, 1.6, 200)},
}
CELLS = {
    "landscape": {"goals-1": (3.6, -6.6, 23.3, 10.2), "goals-2": (14.6, 5.1, 15.5, 11.9)},
    "portrait": {"goals-1": (-8.3, -0.4, 12.9, 19.9), "goals-2": (13.2, 0.7, 15.9, 12.3)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(pear.build(scene.collection), *at["pear"])
    if variant == "full":
        rest(banana.build(scene.collection), *at["banana"])
        rest(orange.build(scene.collection), *at["orange"])
