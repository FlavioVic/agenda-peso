"""Done: what the person has told us, on one table. Fruit always; cup, rope and clock if they were answered."""

from lib.lights import LAMP
from objects.hard import alarm_clock, jump_rope
from objects.soft import orange, pear
from scenes._served import cup_of_coffee, rest

KEYS = [630, 930, LAMP]
VARIANTS = ("base", "full")

LAYOUT = {
    "landscape": {
        "pear": (-1.4, -4.4, -28, 0.95), "orange": (0.8, -10.4, 200, 0.95),
        "cup": (-1.8, 7.8, -20, 0.78), "rope": (11.4, -8.0, -10, 0.57), "clock": (11.8, 7.2, -9, 0.74),
    },
    "portrait": {
        "pear": (-0.6, 4.6, -20, 0.8), "orange": (3.2, 0.2, 200, 0.8),
        "cup": (-9.6, 4.2, -20, 0.54), "rope": (0.4, -7.6, 270, 0.55), "clock": (10.5, 4.0, -8, 0.58),
    },
}  # fmt: skip
CELLS = {
    "landscape": {"cup": (-2.4, 7.1, 15.0, 14.9), "rope": (11.4, -8.5, 13.4, 14.5), "clock": (11.1, 7.4, 11.7, 13.7)},
    "portrait": {"cup": (-10.1, 3.8, 11.2, 10.9), "rope": (0.1, -8.4, 14.6, 11.8), "clock": (9.9, 4.3, 9.5, 11.3)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(pear.build(scene.collection), *at["pear"])
    rest(orange.build(scene.collection), *at["orange"])
    if variant == "full":
        rest(cup_of_coffee(scene.collection), *at["cup"])
        rest(jump_rope.build(scene.collection), *at["rope"])
        rest(alarm_clock.build(scene.collection, hour=22.0), *at["clock"])
