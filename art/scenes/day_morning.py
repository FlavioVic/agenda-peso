"""A common day, morning: coffee with milk and a French roll."""

from objects.soft import french_roll
from scenes._served import cup_of_coffee, rest

KEYS = [450]

LAYOUT = {
    "landscape": {"cup": (6.6, 5.0, -20, 1.15), "roll": (1.6, -8.4, 18, 1.15)},
    "portrait": {"cup": (6.4, 1.6, -20), "roll": (-6.6, -0.4, 52)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(cup_of_coffee(scene.collection), *at["cup"])
    rest(french_roll.build(scene.collection), *at["roll"])
