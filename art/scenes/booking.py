"""Choosing a time: an open planner, and a brass weight whose shadow crosses the week like a sundial."""

import math

from lib.camera import CONFIG
from lib.lights import HOURS, LAMP
from lib.shapes import put
from objects.hard import weights
from objects.soft import agenda, pens

KEYS = [*HOURS, LAMP]
# The page opens at dawn and the sun runs to the first free time, so the first picture is dawn.
POSTER = HOURS[0]

# `planner` is x, y and turn on the table. `weight` and `pencil` are x, y and turn on the open pages.
# The weight stands on the gutter, near the top: its shadow has a page on each side for the whole day.
LAYOUT = {
    "landscape": {
        "size": agenda.LANDSCAPE,
        "planner": (4.4, -0.6, -6),
        "weight": (0.2, 6.2, 10),
        "pencil": (8.0, -6.0, -36),
    },
    "portrait": {
        "size": agenda.PORTRAIT,
        "planner": (0.1, 0.0, -4),
        "weight": (0.0, 4.9, 10),
        "pencil": (7.6, -6.6, -42),
    },
}
PAGE_CM = 0.85


def feet(places: dict) -> dict:
    """Foot of a weight on the pages as the camera sees it on the table: x, y, radius and height, in cm."""
    found = {}
    for orientation, (px, py, _) in places.items():
        x, y, turn = LAYOUT[orientation]["planner"]
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        seen = CONFIG["distanceCm"] / (CONFIG["distanceCm"] - PAGE_CM)
        middle = CONFIG["frames"][orientation]["centerCm"]
        table = (x + px * c - py * s, y + px * s + py * c)
        at = [round(m + (v - m) * seen, 2) for v, m in zip(table, middle)]
        found[orientation] = [*at, weights.RADIUS, weights.HEIGHT]
    return found


FOOT = feet({orientation: at["weight"] for orientation, at in LAYOUT.items()})
# The stage turns the shadow around this between two hours, like a sundial.
GNOMON = FOOT


def set_table(scene, orientation: str, weight: tuple, ribbon="tail") -> None:
    """The open planner with the weight at `weight` (x, y and turn on the pages) and the pencil."""
    at = LAYOUT[orientation]
    planner = agenda.build(scene.collection, at["size"], ribbon=ribbon, pressed=weight[:2])
    agenda.lay(planner, weights.build(scene.collection), *weight, reach_cm=weights.RADIUS)
    agenda.lay(planner, pens.build(scene.collection, kind="pencil"), *at["pencil"])
    x, y, turn = at["planner"]
    put(planner, x, y, turn_deg=turn)


def build(scene, orientation: str, variant: str = "base") -> None:
    set_table(scene, orientation, LAYOUT[orientation]["weight"])
