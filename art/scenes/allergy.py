"""Allergy: milk, egg and peanut, three of the most common ones. The same table for a yes and for a no."""

from objects.hard import glassware
from objects.soft import allergens
from scenes._served import rest

KEYS = [840]

LAYOUT = {
    "landscape": {"milk": (8.4, 5.6, 0, 1.35), "egg": (-1.4, 2.6, 30, 1.35), "peanuts": (5.4, -7.6, 10, 1.5)},
    "portrait": {"milk": (6.8, 3.4, 0, 1.2), "egg": (-2.0, 3.6, 30, 1.2), "peanuts": (-7.6, -2.6, 10, 1.2)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(glassware.build(scene.collection), *at["milk"])
    rest(allergens.egg(scene.collection), *at["egg"])
    rest(allergens.peanuts(scene.collection), *at["peanuts"])
