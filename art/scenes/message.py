"""Message: a place to write. One page of a pocket pad with a pencil on it."""

from lib.lights import LAMP
from objects.soft import pens, pocketbook
from scenes._served import rest

KEYS = [LAMP]

LAYOUT = {
    "landscape": {"pad": (3.6, 0.0, -7, 1.5), "pencil": (6.4, -3.4, 52)},
    "portrait": {"pad": (0.0, -1.6, -5, 1.4), "pencil": (4.4, -2.4, 48)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(pocketbook.build(scene.collection), *at["pad"])
    rest(pens.build(scene.collection, kind="pencil"), *at["pencil"], z=1.0)
