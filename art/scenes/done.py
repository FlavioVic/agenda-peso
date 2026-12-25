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
        "cup": (-1.8, 7.8, -20, 0.78), "rope": (10.6, -8.0, -10, 0.54), "clock": (11.8, 7.2, -9, 0.74),
    },
    "portrait": {
        "pear": (0.0, 4.9, -48, 0.8), "orange": (3.4, -3.4, 200, 0.8),
        "cup": (-9.0, 5.4, -20, 0.48), "rope": (-8.4, -5.0, 270, 0.42), "clock": (9.7, 4.9, -8, 0.58),
    },
}  # fmt: skip
CELLS = {
    "landscape": {"cup": (-2.4, 7.1, 15.0, 14.9), "rope": (10.5, -8.5, 12.8, 13.8), "clock": (11.1, 7.4, 11.7, 13.7)},
    "portrait": {"cup": (-9.5, 4.55, 10.4, 10.3), "rope": (-8.6, -5.4, 11.1, 9.2), "clock": (9.1, 4.6, 9.5, 11.9)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(pear.build(scene.collection), *at["pear"])
    rest(orange.build(scene.collection), *at["orange"])
    if variant == "full":
        rest(cup_of_coffee(scene.collection), *at["cup"])
        rest(jump_rope.build(scene.collection), *at["rope"])
        rest(alarm_clock.build(scene.collection, hour=22.0), *at["clock"])
