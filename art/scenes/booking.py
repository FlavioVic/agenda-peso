"""Choosing a time: a kitchen scale with a pear, and a brass weight whose shadow is the clock hand."""

from lib.lights import HOURS, LAMP
from lib.shapes import put
from objects.hard import scale, weights
from objects.soft import pear

KEYS = [*HOURS, LAMP]
# The page opens at dawn and the sun runs to the first free time, so the first picture is dawn.
POSTER = HOURS[0]

# x, y in cm and turn in degrees. The large weight stands clear so its shadow can go all the way round.
LAYOUT = {
    "landscape": {
        "scale": (2.5, 2.8, -58),
        "weights": {1000: (3.2, -10.6, 10), 200: (10.2, -6.9, 70), 100: (12.4, -10.3, 200)},
    },
    "portrait": {
        "scale": (0.6, 5.2, -99),
        "weights": {1000: (-8.8, -3.7, 10), 200: (-3.2, -4.6, 70), 100: (0.5, -5.2, 200)},
    },
}


def build(scene, orientation: str, variant: str = "base") -> None:
    layout = LAYOUT[orientation]
    balance = scale.build(scene.collection, needle=52)
    fruit = pear.build(scene.collection)
    fruit.parent = balance
    x, y = scale.PAN_CENTRE
    put(fruit, x - 1.6, y - 0.8, scale.PAN_FLOOR, turn_deg=38)
    put(balance, *layout["scale"][:2], turn_deg=layout["scale"][2])
    for grams, (x, y, turn) in layout["weights"].items():
        put(weights.build(scene.collection, grams=grams, age=0.25), x, y, turn_deg=turn)
