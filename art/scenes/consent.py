"""Consent: a paper to read and sign, and the pen to sign it with."""

from objects.soft import letter, pens
from scenes._served import rest

KEYS = [420]

# The sheet is as wide as the light of each screen: on a phone, a slip; on a computer, a full page.
LAYOUT = {
    "landscape": {"size": (1.75, 2.35), "sheet": (3.6, 0.6, -5), "pen": (9.4, -2.6, 72)},
    "portrait": {"size": (2.05, 1.5), "sheet": (-0.4, 0.6, -4), "pen": (6.2, 0.6, 58)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(letter.build(scene.collection, size=at["size"]), *at["sheet"])
    rest(pens.build(scene.collection), *at["pen"], z=0.75)
