"""Sign in: the key opens, and the scale is the trade of who comes in. Only staff ever see it."""

from objects.hard import brass_key, scale
from scenes._served import rest

KEYS = [420]

LAYOUT = {
    "landscape": {"scale": (5.6, -0.8, -5), "key": (-8.0, 3.4, 62)},
    "portrait": {"scale": (2.8, 1.0, 34, 0.76), "key": (-9.4, 1.6, 78)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(scale.build(scene.collection), *at["scale"])
    rest(brass_key.build(scene.collection), *at["key"])
