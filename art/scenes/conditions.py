"""Conditions: an appointment and an exam. Stethoscope over the envelope of results."""

from objects.hard import stethoscope
from objects.soft import envelope
from scenes._served import rest

KEYS = [720]

LAYOUT = {
    "landscape": {"envelope": (10.5, -4.0, 8), "stethoscope": (1.6, 1.4, -8, 1.0)},
    "portrait": {"envelope": (12.0, -1.6, 97), "stethoscope": (-3.4, 0.6, 80, 0.8)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(envelope.build(scene.collection), *at["envelope"])
    rest(stethoscope.build(scene.collection), *at["stethoscope"], z=0.25)
