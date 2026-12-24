"""Activity: movement and water. A skipping rope and a bottle, the same for a yes and for a no."""

from objects.hard import bottle, jump_rope
from scenes._served import rest

KEYS = [1020]

LAYOUT = {
    "landscape": {"rope": (3.0, -4.2, 0, 0.88), "bottle": (10.0, 11.0, 187)},
    "portrait": {"rope": (-4.6, 0.6, 90, 0.82), "bottle": (10.6, 0.0, 86, 0.74)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(jump_rope.build(scene.collection), *at["rope"])
    rest(bottle.build(scene.collection), *at["bottle"])
