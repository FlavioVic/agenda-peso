"""One line: what the question is, and why this object belongs to it.

Copy to `scenes/<id>.py` (`day-morning` becomes `day_morning.py`) and run
`python3 art/farm.py --preview <id>`.
"""

from lib.shapes import put
from objects.hard import weights

KEYS = [540]  # minutes of the day, or lib.lights.LAMP
# VARIANTS = ("base", "full")                          two pictures: before and after an answer
# CELLS = {"portrait": {"pills": [x, y, w, h]}, ...}    in cm, in the same table as LAYOUT: middle and size of a
#                                                       rectangle with the object and its whole shadow
# OPENING = 0.1                                          shutters almost closed: a slit of light at the anchor
# GLOW = True                                           a candle: also call lights.place_flame

# x, y in cm from the middle of the light, turn in degrees.
LAYOUT = {
    "landscape": {"weight": (3, 0, 20)},
    "portrait": {"weight": (0, 4, 20)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    x, y, turn = LAYOUT[orientation]["weight"]
    put(weights.build(scene.collection), x, y, turn_deg=turn)
