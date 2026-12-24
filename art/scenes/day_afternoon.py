"""A common day, afternoon: coffee and two biscuits."""

from objects.soft import biscuits
from scenes._served import cup_of_coffee, rest

KEYS = [960]

LAYOUT = {
    "landscape": {"cup": (2.0, 3.6, -150, 1.15), "biscuits": (9.8, -7.6, 20, 1.25)},
    "portrait": {"cup": (-5.0, 1.4, -150), "biscuits": (7.4, -1.6, 20)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(cup_of_coffee(scene.collection), *at["cup"])
    rest(biscuits.build(scene.collection), *at["biscuits"])
