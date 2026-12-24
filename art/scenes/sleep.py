"""Sleep: the bedside table at ten at night. Alarm clock and folded glasses."""

from lib.lights import LAMP
from objects.hard import alarm_clock, glasses
from scenes._served import rest

KEYS = [LAMP]

LAYOUT = {
    "landscape": {"clock": (5.4, 3.6, 7, 1.15), "glasses": (1.8, -9.0, -12)},
    "portrait": {"clock": (-5.2, 0.4, 8, 1.12), "glasses": (6.8, -2.0, 62, 0.9)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(alarm_clock.build(scene.collection, hour=22.0), *at["clock"])
    rest(glasses.build(scene.collection), *at["glasses"])
