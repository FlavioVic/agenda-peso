"""Booked: the same planner, with the weight on the page of the day and the ribbon beside it."""

from lib.lights import LAMP
from scenes import booking

KEYS = [540, 630, 720, 930, 1050, LAMP]

# x, y and turn on the open pages. Thursday, the first column of the right page: from there the shadow stays
# on a phone at every one of these hours.
DAY = 3
WEIGHT = {"landscape": (3.1, 4.4, 10), "portrait": (2.6, 3.4, 10)}
FOOT = booking.feet(WEIGHT)


def build(scene, orientation: str, variant: str = "base") -> None:
    booking.set_table(scene, orientation, WEIGHT[orientation], ribbon=DAY)
