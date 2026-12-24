"""Low mechanical kitchen scale: enamelled body, spun steel pan, dial lying face up."""

import math

from . import finish, kit, outline

# For whoever arranges the scene: where things rest on the pan, in cm from the root.
PAN_CENTRE = (0.0, 4.2)
PAN_FLOOR = 4.62
PAN_RADIUS = 6.1
DIAL_CENTRE = (0.0, -7.7)

BODY_TOP = 3.6
PAN_EDGE = 7.9


def settle(target, frames=20, overshoot=0.42, swings=2.6):
    """Needle angles while the spring settles on `target`, for the landing sequence."""
    out = []
    for i in range(frames):
        t = i / (frames - 1)
        decay = math.exp(-4.6 * t) * (1 - t)
        out.append(target * (1 - decay * (math.cos(2 * math.pi * swings * t) * (1 - overshoot) + overshoot * (1 - t))))
    out[0], out[-1] = 0.0, target
    return out


def _body(piece, enamel, steel):
    wall = outline.rounded(
        [(0.45, 0.35), (0.22, 0.35, 0.05), (0.0, 0.62, 0.3), (0.32, BODY_TOP, 0.75), (2.4, BODY_TOP + 0.10)], steps=9
    )
    piece.add("body", kit.loft("body", 13.6, 21.2, 4.6, wall, centre=(0, -1.6)), enamel)
    foot = kit.lathe("foot", outline.rounded([(0, 0), (0.75, 0, 0.12), (0.62, 0.5), (0, 0.5)]), segments=48)
    for x in (-4.6, 4.6):
        for y in (-9.6, 6.4):
            piece.add("foot", foot, finish.rubber(), at=(x, y, 0))
    neck = kit.lathe(
        "neck", outline.rounded([(0, 3.5), (2.9, 3.5), (2.9, 3.78, 0.1), (1.9, 3.95, 0.2), (1.7, 4.4), (0, 4.4)])
    )
    piece.add("neck", neck, steel, at=(*PAN_CENTRE, 0))
    head = kit.plate("screw", [_slotted(0.34)], 0.14, 0.045)
    for i, x in enumerate((-4.85, 4.85)):
        piece.add("screw", head, finish.chrome(age=0.8), at=(x, -10.55, BODY_TOP + 0.02), turn=(0, 0, 35 + 70 * i))


def _slotted(r):
    """Round head with a slot cut from side to side, almost: two half discs joined in the middle."""
    a = math.asin(0.16)
    pts = [
        (r * math.cos(a + (math.pi - 2 * a) * i / 24), r * math.sin(a + (math.pi - 2 * a) * i / 24)) for i in range(25)
    ]
    half = pts + [(-r * 0.80, 0.16 * r), (-r * 0.80, -0.16 * r)]
    return half + [(-x, -y) for x, y in pts] + [(r * 0.80, -0.16 * r), (r * 0.80, 0.16 * r)]


def _pan(piece):
    shape = outline.rounded(
        [
            (0, PAN_FLOOR - 0.10),
            (5.9, PAN_FLOOR - 0.10, 0.7),
            (7.35, PAN_FLOOR + 0.98, 0.5),
            (PAN_EDGE - 0.12, PAN_FLOOR + 1.10, 0.08),
            (PAN_EDGE, PAN_FLOOR + 1.20, 0.10),
            (PAN_EDGE - 0.08, PAN_FLOOR + 1.36, 0.11),
            (PAN_EDGE - 0.28, PAN_FLOOR + 1.33, 0.09),
            (7.28, PAN_FLOOR + 1.13, 0.45),
            (5.95, PAN_FLOOR + 0.02, 0.75),
            (4.3, PAN_FLOOR, 0.05),
            (4.2, PAN_FLOOR + 0.045, 0.05),
            (4.05, PAN_FLOOR + 0.045, 0.05),
            (3.95, PAN_FLOOR, 0.05),
            (0, PAN_FLOOR),
        ],
        steps=8,
    )
    pan = piece.group("pan", at=(*PAN_CENTRE, 0))
    piece.add("pan-shell", kit.lathe("pan", shape, segments=256), finish.steel(brushed="round", shine=0.42), parent=pan)


def _dial(piece, needle):
    dial = piece.group("dial", at=(*DIAL_CENTRE, BODY_TOP + 0.02))
    ring = outline.rounded(
        [
            (3.62, 0.0),
            (4.18, 0.0, 0.05),
            (4.18, 0.40, 0.12),
            (3.98, 0.62, 0.14),
            (3.78, 0.60, 0.1),
            (3.62, 0.34),
            (3.62, 0.0),
        ],
        steps=6,
    )
    piece.add("bezel", kit.lathe("bezel", ring, segments=256), finish.chrome(age=0.7), parent=dial)
    card = kit.lathe("card", [(0, 0.17), (2.0, 0.17), (3.64, 0.17)], wear=False)
    piece.add("card", card, finish.paint_face(), parent=dial)
    marks = kit.dial_ticks(100, 3.38, major=10, long=0.62, short=0.24, wide=0.060, thin=0.024)
    marks += [s for i, s in enumerate(kit.dial_ticks(20, 3.38, major=99, short=0.42, thin=0.036)) if i % 2]
    piece.add("marks", kit.ticks("marks", marks, 0.03, 0.180), finish.ink(), parent=dial)
    rim = [
        ((3.44 * math.cos(a), 3.44 * math.sin(a)), (3.44 * math.cos(b), 3.44 * math.sin(b)))
        for a, b in ((outline.TAU * i / 180, outline.TAU * (i + 1) / 180) for i in range(180))
    ]
    piece.add("rim", kit.ticks("rim", rim, 0.022, 0.179), finish.ink(), parent=dial)
    zero = kit.ticks("zero", [((0, 2.40), (0, 2.52), 0.16), ((0, 2.52), (0, 2.62), 0.08)], 0.1, 0.18)
    piece.add("zero", zero, finish.ink(), parent=dial)

    hand = outline.rounded(
        [
            (-0.028, 3.12, 0.02),
            (0.028, 3.12, 0.02),
            (0.085, 0.0),
            (0.075, -0.75, 0.02),
            (0.19, -1.18, 0.12),
            (0.0, -1.38, 0.12),
            (-0.19, -1.18, 0.12),
            (-0.075, -0.75, 0.02),
            (-0.085, 0.0),
        ][::-1],
        closed=True,
        steps=5,
    )
    pointer = piece.group("needle", at=(0, 0, 0.30), turn=(0, 0, -needle), parent=dial)
    piece.add(
        "hand",
        kit.plate("hand", [hand], 0.045, 0.015, steps=2),
        finish.plastic(tone=(0.022, 0.021, 0.02)),
        parent=pointer,
    )
    hub = outline.rounded([(0, 0), (0.34, 0), (0.34, 0.08, 0.04), (0.16, 0.17, 0.08), (0, 0.18)])
    piece.add("hub", kit.lathe("hub", hub, segments=64), finish.brass(age=0.4), parent=pointer)
    dome = [
        (
            3.80 * math.sin(t * 0.36) / math.sin(0.36),
            0.44 + 0.34 * (math.cos(t * 0.36) - math.cos(0.36)) / (1 - math.cos(0.36)),
        )
        for t in [i / 24 for i in range(25)]
    ]
    piece.add("glass", kit.lathe("glass", dome[::-1], wear=False), finish.pane(), parent=dial)


def build(collection, needle=0.0):
    """`needle` in degrees, clockwise from zero at the top of the dial."""
    piece = kit.Assembly(collection, "scale")
    _body(piece, finish.enamel(), finish.steel(shine=0.3))
    _pan(piece)
    _dial(piece, needle)
    return piece.root
