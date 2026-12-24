"""Rice, beans, shredded collard greens and a fried egg.

Origin at the centre of the plate well, 0.72 cm above the table for the dinner plate of the crockery set.
"""

import numpy as np

from . import _beans, _egg, _greens, _rice
from . import _food as food
from . import _kit as k

# Distance from the centre and height above the well, on the upper face of the dinner plate.
WELL = [
    (0.0, 0.0),
    (0.6, 0.0),
    (0.8, 0.004),
    (0.85, 0.006),
    (0.89, 0.012),
    (0.92, 0.029),
    (0.94, 0.044),
    (0.97, 0.065),
    (0.99, 0.077),
    (1.05, 0.095),
    (1.13, 0.115),
    (1.2, 0.133),
    (1.27, 0.15),
    (1.4, 0.15),
]


def plate_floor(x, y, well=WELL):
    return k.spline(well, np.minimum(np.hypot(x, y), well[-1][0]).ravel()).reshape(np.shape(x))


def build(collection, seed=4, floor=plate_floor):
    root = k.empty(collection, "lunch")
    pile = k.Pile((0, 0), 1.05, 0.0065, floor)
    _rice.heap(collection, pile, (-0.30, 0.26), (0.62, 0.52), 0.25, turn=0.5, seed=seed, parent=root)
    # The beans stop where the egg will lie, and wet the foot of the rice.
    egg = {"center": (-0.24, 0.32), "radius": 0.42, "seed": seed}
    under_egg = 1.96 - food.inside_share(pile, egg["center"], _egg.outline(egg["radius"], seed))
    _beans.ladle(collection, pile, (0.40, -0.06), (0.50, 0.68), blocked=under_egg, parent=root)
    _greens.heap(collection, pile, (-0.32, -0.50), (0.46, 0.28), parent=root)
    _egg.fried_egg(collection, pile, parent=root, **egg)
    return root
