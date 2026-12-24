"""Medication: what the person takes. A closed jar and a blister card; on a yes, the two capsules of the day."""

from objects.hard import capsules
from scenes._served import rest

KEYS = [780]
VARIANTS = ("base", "full")

LAYOUT = {
    "landscape": {"jar": (9.6, 6.0, -14, 1.35), "card": (1.0, -5.6, 8, 1.35), "daily": (4.0, -4.0, 0, 1.35)},
    "portrait": {"jar": (9.4, 4.0, -12, 1.2), "card": (-7.4, 1.2, 10, 1.2), "daily": (-0.4, 0.4, 0, 1.2)},
}
CELLS = {
    "landscape": {"capsules": (11.5, -10.1, 6.2, 5.8)},
    "portrait": {"capsules": (6.2, -5.0, 5.6, 5.4)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(capsules.jar(scene.collection), *at["jar"])
    rest(capsules.blister(scene.collection), *at["card"])
    if variant == "full":
        rest(capsules.daily(scene.collection), *at["daily"])
