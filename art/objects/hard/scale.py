"""Low mechanical kitchen scale: enamelled body, spun steel pan, dial lying face up.

The dial must never pass for a clock: the scale is an open arc with a beginning and an end, and
it carries figures and "kg". Because of the figures it stays off every screen a patient sees.
"""

import itertools
import math

from . import clear, finish, kit, meshes, metals, outline, printing, solids

# Middle of the pan and of the dial, in cm from the root.
PAN_CENTRE = (0.0, 4.2)
PAN_FLOOR = 4.62
DIAL_CENTRE = (0.0, -7.7)

FACE, INK, HAND = (0.013, 0.0165, 0.0155), (0.62, 0.585, 0.50), (0.58, 0.36, 0.115)
KILOS, SWEEP = 10, 270  # the empty quarter faces whoever reads the dial

BODY_TOP = 3.6
PAN_EDGE = 7.9


def _body(piece, enamel, steel):
    wall = outline.rounded(
        [(0.45, 0.35), (0.22, 0.35, 0.05), (0.0, 0.62, 0.3), (0.32, BODY_TOP, 0.75), (2.4, BODY_TOP + 0.10)], steps=9
    )
    piece.add("body", solids.loft("body", 13.6, 21.2, 4.6, wall, centre=(0, -1.6)), enamel)
    foot = solids.lathe("foot", outline.rounded([(0, 0), (0.75, 0, 0.12), (0.62, 0.5), (0, 0.5)]), segments=48)
    for x in (-4.6, 4.6):
        for y in (-9.6, 6.4):
            piece.add("foot", foot, finish.rubber(), at=(x, y, 0))
    neck = solids.lathe(
        "neck", outline.rounded([(0, 3.5), (2.9, 3.5), (2.9, 3.78, 0.1), (1.9, 3.95, 0.2), (1.7, 4.4), (0, 4.4)])
    )
    piece.add("neck", neck, steel, at=(*PAN_CENTRE, 0))
    head = solids.plate("screw", [_slotted(0.34)], 0.14, 0.045)
    for i, x in enumerate((-4.85, 4.85)):
        piece.add("screw", head, metals.chrome(age=0.8), at=(x, -10.55, BODY_TOP + 0.02), turn=(0, 0, 35 + 70 * i))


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
    piece.add(
        "pan-shell", solids.lathe("pan", shape, segments=256), metals.steel(brushed="round", shine=0.42), parent=pan
    )


def _along(kilos):
    """Angle on the dial, in radians, anticlockwise from the right."""
    return math.radians(90 + SWEEP / 2 - SWEEP * kilos / KILOS)


def _printing(ink):
    """Marks every 100 g inside an arc, figures outside it, where the pointer cannot cover them."""
    edge = 2.66
    spans = printing.dial_ticks(
        KILOS * 10, edge, major=10, long=0.56, short=0.24, wide=0.080, thin=0.024, start=-SWEEP / 2, sweep=SWEEP
    )
    spans += [((c * edge, s * edge), (c * (edge - 0.38), s * (edge - 0.38)), 0.042) for c, s in _directions(0.5, 1)]
    ends = [_directions(k / 20, KILOS)[0] for k in range(KILOS * 20 + 1)]
    spans += [((a[0] * edge, a[1] * edge), (b[0] * edge, b[1] * edge), 0.034) for a, b in itertools.pairwise(ends)]
    parts = [printing.ticks("marks", spans, 0.03, 0.180)]
    for kilo, (c, s) in enumerate(_directions(0, 1)):
        parts.append(printing.lettering(str(kilo), 0.72, at=(c * 3.10, s * 3.10, 0.180)))
    parts.append(printing.lettering("kg", 0.92, at=(0, -2.30, 0.180)))
    for part in parts:
        part.materials.append(ink)
    return meshes.join("printing", parts)


def _directions(first, step):
    return [
        (math.cos(_along(k)), math.sin(_along(k))) for k in (first + step * i for i in range(KILOS + 1)) if k <= KILOS
    ]


def _dial(piece):
    dial = piece.group("dial", at=(*DIAL_CENTRE, BODY_TOP + 0.02))
    ring = outline.rounded(
        [(3.62, 0.0), (4.02, 0.0, 0.05), (4.02, 0.26, 0.10), (3.86, 0.44, 0.10), (3.70, 0.42, 0.08), (3.62, 0.30)],
        steps=6,
    )
    piece.add("bezel", solids.lathe("bezel", ring, segments=256), metals.steel(shine=0.5), parent=dial)
    card = solids.lathe("card", [(0, 0.17), (2.0, 0.17), (3.64, 0.17)], wear=False)
    piece.add("card", card, finish.paint_face(tone=FACE), parent=dial)
    piece.add("printing", _printing(finish.ink(tone=INK)), parent=dial)

    # One broad pointer with no tail, painted: nothing on a clock has this shape.
    hand = outline.rounded([(-0.16, 0.0), (0.16, 0.0), (0.03, 2.40, 0.025), (-0.03, 2.40, 0.025)], closed=True, steps=4)
    pointer = piece.group("needle", at=(0, 0, 0.27), turn=(0, 0, math.degrees(_along(0)) - 90), parent=dial)
    piece.add("hand", solids.plate("hand", [hand], 0.045, 0.015, steps=2), finish.plastic(tone=HAND), parent=pointer)
    hub = outline.rounded([(0, 0), (0.48, 0), (0.48, 0.07, 0.04), (0.41, 0.11, 0.04), (0, 0.12)])
    piece.add("hub", solids.lathe("hub", hub, segments=96), finish.plastic(tone=HAND), parent=pointer)
    dome = [
        (
            3.72 * math.sin(t * 0.30) / math.sin(0.30),
            0.38 + 0.22 * (math.cos(t * 0.30) - math.cos(0.30)) / (1 - math.cos(0.30)),
        )
        for t in [i / 24 for i in range(25)]
    ]
    piece.add("glass", solids.lathe("glass", dome[::-1], wear=False), clear.pane(), parent=dial)


def build(collection):
    """Empty pan, pointer at zero. The dial faces -Y."""
    piece = kit.Assembly(collection, "scale")
    _body(piece, finish.enamel(tone=(0.0125, 0.0200, 0.0182)), metals.steel(shine=0.3))
    _pan(piece)
    _dial(piece)
    return piece.root
