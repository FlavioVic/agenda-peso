"""Measures: height and weight, to the letter. The folding rule and the brass weight."""

from objects.hard import folding_rule, weights
from scenes._served import rest

KEYS = [660]

LAYOUT = {
    "landscape": {"rule": (1.6, 0, 78), "weight": (12.4, 6.0, 10)},
    "portrait": {"rule": (0.0, -3.6, 3), "weight": (5.4, 6.4, 10)},
}


def build(scene, orientation: str, variant: str = "base") -> None:
    at = LAYOUT[orientation]
    rest(folding_rule.build(scene.collection), *at["rule"])
    rest(weights.build(scene.collection), *at["weight"])
