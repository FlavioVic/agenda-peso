"""A common day, lunch: rice, beans, collard greens and an egg."""

from objects.soft import lunch
from scenes._served import dish, rest

KEYS = [720]

LAYOUT = {"landscape": (3.2, 0.0, 0, 1.0), "portrait": (0.0, -1.0, 0, 0.82)}


def build(scene, orientation: str, variant: str = "base") -> None:
    rest(dish(scene.collection, "plate", lunch.build(scene.collection)), *LAYOUT[orientation])
