"""Closed two-clip metal lunch box, the "marmita" taken to work."""

from . import finish, kit, outline

LENGTH, WIDTH, HEIGHT = 17.5, 12.0, 5.2


def build(collection):
    piece = kit.Assembly(collection, "lunchbox")
    steel = finish.steel(brushed="long", shine=0.44)
    box = outline.rounded(
        [(0.8, 0.0), (0.35, 0.0, 0.3), (0.12, 0.35, 0.2), (0.05, HEIGHT - 1.05), (0.05, HEIGHT - 1.0)], steps=8
    )
    piece.add("box", kit.loft("box", LENGTH, WIDTH, 2.6, box), steel)
    lid = outline.rounded(
        [
            (0.02, HEIGHT - 1.15),
            (-0.12, HEIGHT - 1.15, 0.05),
            (-0.12, HEIGHT - 0.25, 0.10),
            (0.0, HEIGHT, 0.22),
            (0.75, HEIGHT, 0.10),
            (0.95, HEIGHT - 0.16, 0.10),
            (1.25, HEIGHT - 0.16, 0.10),
            (1.45, HEIGHT + 0.02, 0.12),
            *((1.6 + 0.27 * i, HEIGHT + 0.02 + 0.16 * (1 - (1 - i / 12) ** 2)) for i in range(13)),
        ],
        steps=8,
    )
    piece.add("lid", kit.loft("lid", LENGTH, WIDTH, 2.6, lid), steel)
    for side in (-1, 1):
        _clip(piece, side)
    return piece.root


def _clip(piece, side):
    """Sprung wire bail and tab on the short side."""
    wire = finish.chrome(age=0.7)
    x = side * (LENGTH / 2 + 0.2)
    hook = [
        (x, -1.9, 2.2),
        (x + side * 0.25, -1.9, 3.8),
        (x - side * 0.05, -1.75, HEIGHT + 0.10),
        (x - side * 0.75, -1.5, HEIGHT + 0.20),
        (x - side * 0.95, 0, HEIGHT + 0.16),
        (x - side * 0.75, 1.5, HEIGHT + 0.20),
        (x - side * 0.05, 1.75, HEIGHT + 0.10),
        (x + side * 0.25, 1.9, 3.8),
        (x, 1.9, 2.2),
    ]
    piece.add("bail", kit.rod("bail", outline.resample(outline.spline(hook, 14), 0.1), 0.11, sides=16), wire)
    tab = kit.plate("tab", [outline.rounded_rect(1.5, 3.0, 0.35)], 0.12, 0.05, grid=0.3)
    tab = kit.bend(tab, lambda co: _curved(co, side))
    piece.add("tab", tab, finish.steel(shine=0.6), at=(x + side * 0.55, 0, 2.9))


def _curved(co, side):
    co[:, 2] += -0.55 * (co[:, 0] * side) - 0.12 * co[:, 0] ** 2
    return co
