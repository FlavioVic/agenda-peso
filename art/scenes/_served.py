"""What several scenes share: how a piece takes its place, and food already in its dish."""

from lib.camera import CM
from lib.shapes import put
from objects.hard import crockery
from objects.soft import coffee

# How high the food rests in each dish, in cm.
FILL = {"plate": 0.72, "small-plate": 0.62, "saucer": 0.42, "cup": 5.65}


def rest(piece, x: float, y: float, turn: float = 0, size: float = 1, z: float = 0):
    """Put `piece` on the table; `size` pulls the camera back for a piece longer than the light of a phone."""
    piece.scale = (size, size, size)
    return put(piece, x, y, z, turn)


def dish(collection, kind: str, food, x=0.0, y=0.0, turn=0.0):
    """A dish with `food` in it, placed as one piece. `x`, `y` and `turn` are of the food inside the dish."""
    ware = crockery.build(collection, kind)
    food.parent = ware
    food.location = (x * CM, y * CM, FILL[kind] * CM)
    food.rotation_euler[2] = turn
    return ware


def cup_of_coffee(collection):
    return dish(collection, "cup", coffee.build(collection))
