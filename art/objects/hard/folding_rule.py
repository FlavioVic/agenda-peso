"""One-metre carpenter's folding rule, ten links, half open. Marks only, no figures."""

import math

from mathutils import Matrix, Vector

from . import finish, kit, metals, outline, printing, solids

PITCH, WIDTH, THICK = 10.0, 1.6, 0.30
OVERLAP = 0.95

# Heading of each link in degrees: an uneven zigzag, tighter towards the end still in the hand.
HEADINGS = [-61, 70, -74, 75, -78, 77, -81, 80, -84, 83]


def _link():
    """Wood strip with round ends, from joint to joint along X."""
    length = PITCH + 2 * OVERLAP
    ring = [(x + PITCH / 2, y) for x, y in outline.rounded_rect(length, WIDTH, WIDTH * 0.40, steps=10)]
    return solids.plate("link", [ring], THICK, 0.035, grid=(0.5, None), steps=3)


def _marks():
    spans = []
    top = WIDTH / 2 - 0.03
    for mm in range(1, 100):
        x = mm / 10
        if x < 0.85 or x > PITCH - 0.85:
            continue
        long = 0.62 if mm % 10 == 0 else 0.42 if mm % 5 == 0 else 0.24
        width = 0.046 if mm % 10 == 0 else 0.034 if mm % 5 == 0 else 0.022
        spans.append(((x, top), (x, top - long), width))
        spans.append(((x, -top), (x, -top + long), width))
    return printing.ticks("marks", spans, 0.02, THICK + 0.004)


def _joint():
    """Brass plate with a rivet, bent around the end of the link."""
    ring = [(x - 0.10, y) for x, y in outline.rounded_rect(1.66, WIDTH + 0.05, 0.80, steps=14)]
    return solids.plate("joint", [ring], 0.045, 0.018, steps=3, grid=0.3)


def build(collection, headings=HEADINGS):
    piece = kit.Assembly(collection, "folding-rule")
    link, marks, joint = _link(), _marks(), _joint()
    rivet = solids.lathe(
        "rivet",
        outline.rounded([(0.31, 0), (0.30, 0.05, 0.02), (0.19, 0.09, 0.05), (0.10, 0.075, 0.03), (0, 0.07)]),
        segments=48,
    )
    birch = finish.wood(light=(0.44, 0.285, 0.105), dark=(0.29, 0.165, 0.055), worn=0.75, shine=0.45)
    ink, brass = finish.ink(tone=(0.022, 0.018, 0.015)), metals.brass(turned=False, age=0.6)

    here, corners = Vector((0, 0, 0)), []
    for i, heading in enumerate(headings):
        level = (i % 2) * (THICK + 0.012)
        turn = Matrix.Rotation(math.radians(heading), 4, "Z")
        base = Matrix.Translation(here + Vector((0, 0, level))) @ turn
        piece.add("link", link, birch, matrix=base)
        piece.add("marks", marks, ink, matrix=base)
        there = here + turn @ Vector((PITCH, 0, 0))
        for at, flip in ((here, 0), (there, math.pi)):
            piece.add(
                "joint",
                joint,
                brass,
                matrix=Matrix.Translation(at + Vector((0, 0, level + THICK - 0.012)))
                @ turn
                @ Matrix.Rotation(flip, 4, "Z"),
            )
            piece.add("rivet", rivet, brass, matrix=Matrix.Translation(at + Vector((0, 0, level + THICK + 0.03))))
        corners += [here.copy(), there.copy()]
        here = there
    middle = [(min(c[k] for c in corners) + max(c[k] for c in corners)) / 2 for k in (0, 1)]
    piece.body.location = (-middle[0] * kit.CM, -middle[1] * kit.CM, 0)
    return piece.root
