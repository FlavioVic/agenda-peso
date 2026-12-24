"""Obstacles: the rush of the day, eating out and money. Lunch box, keys and coins."""

from objects.hard import keys_coins, lunchbox
from scenes._served import rest

KEYS = [600]

LAYOUT = {
    "landscape": {"lunchbox": (1.6, 5.2, -9), "keys": (8.6, -8.2, 14)},
    "portrait": {"lunchbox": (-5.2, 2.8, 6, 0.86), "keys": (9.2, -1.4, -75, 0.9)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(lunchbox.build(scene.collection), *at["lunchbox"])
    rest(keys_coins.build(scene.collection), *at["keys"])
