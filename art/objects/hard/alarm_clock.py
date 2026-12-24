"""Twin-bell alarm clock lying on its back, so that the face is what the camera sees."""

import math

from mathutils import Matrix, Vector

from . import clear, finish, kit, metals, outline, printing, solids

FACE = 3.72


def _hand(length, width, tail, tip=0.35):
    """Spade-free baton hand, wider at a third of the way, with room for the luminous strip."""
    return outline.rounded(
        [
            (-width * tip / 2, length, 0.02),
            (-width / 2, length * 0.45),
            (-width * 0.36, 0),
            (-width * 0.42, -tail, 0.04),
            (width * 0.42, -tail, 0.04),
            (width * 0.36, 0),
            (width / 2, length * 0.45),
            (width * tip / 2, length, 0.02),
        ],
        closed=True,
        steps=4,
    )


def _pointer(piece, name, face, length, width, tail, degrees, z, glow=True):
    turn = piece.group(name, at=(0, 0, z), turn=(0, 0, -degrees), parent=face)
    black = finish.plastic(tone=(0.016, 0.016, 0.017))
    piece.add(name, solids.plate(name, [_hand(length, width, tail)], 0.045, 0.015, steps=2), black, parent=turn)
    if glow:
        strip = outline.rounded(
            [
                (-width * 0.11, length * 0.90),
                (-width * 0.24, length * 0.45),
                (-width * 0.17, length * 0.16),
                (width * 0.17, length * 0.16),
                (width * 0.24, length * 0.45),
                (width * 0.11, length * 0.90),
            ],
            closed=True,
        )
        lume = finish.plastic(tone=(0.44, 0.47, 0.33), rough=0.7)
        piece.add("lume", solids.plate("lume", [strip], 0.05, 0.02, steps=2, base=0.004), lume, parent=turn)


def _bell():
    outer = [(1.80 * math.sin(a), 0.10 + 1.36 * math.cos(a) ** 0.92) for a in (math.pi / 2 * i / 28 for i in range(28))]
    inner = [(r * 0.955, z - 0.075) for r, z in outer[::-1]]
    dome = [(r, z) for r, z in outer] + [(1.84, 0.05), (1.85, 0.0), (1.80, -0.035), (1.74, -0.02)] + inner
    return solids.lathe("bell", dome, segments=192)


def build(collection, hour=22.0, alarm=6.5):
    """`hour` moves both hands. The root rests where the back of the case touches the table."""
    piece = kit.Assembly(collection, "alarm-clock")
    case = piece.group("case", at=(0, 0, 0.62), turn=(5.0, 0, 0))
    paint = finish.enamel(tone=(0.0095, 0.0098, 0.0105), chips=0.45)
    plated = metals.chrome(age=0.6)

    shell = outline.rounded(
        [
            (0, 0.06),
            (3.6, 0.06, 0.1),
            (4.15, 0.22, 0.35),
            (4.36, 0.9, 0.3),
            (4.36, 3.5, 0.2),
            (4.18, 3.72, 0.1),
            (3.9, 3.72),
        ],
        steps=9,
    )
    piece.add("shell", solids.lathe("shell", shell, segments=224), paint, parent=case)
    ring = outline.rounded(
        [
            (3.74, 3.36),
            (4.46, 3.36, 0.06),
            (4.50, 3.62, 0.1),
            (4.30, 3.98, 0.22),
            (3.98, 4.02, 0.12),
            (3.74, 3.60),
            (3.74, 3.36),
        ],
        steps=8,
    )
    piece.add("bezel", solids.lathe("bezel", ring, segments=224), plated, parent=case)

    face = piece.group("face", at=(0, 0, 3.40), parent=case)
    piece.add("card", solids.lathe("card", [(0, 0), (2, 0), (3.8, 0)], wear=False), finish.paint_face(), parent=face)
    marks = printing.dial_ticks(60, 3.46, major=99, short=0.20, thin=0.030)
    piece.add("minutes", printing.ticks("minutes", marks[1:] + marks[:1], 0.03, 0.006), finish.ink(), parent=face)
    hours = []
    for i in range(12):
        a = math.radians(90 - 30 * i)
        c, s = math.cos(a), math.sin(a)
        quarter = i % 3 == 0
        hours.append(
            (
                (3.46 * c, 3.46 * s),
                ((2.56 if quarter else 2.82) * c, (2.56 if quarter else 2.82) * s),
                0.20 if quarter else 0.12,
            )
        )
    piece.add("hours", printing.ticks("hours", hours, 0.1, 0.007), finish.ink(), parent=face)

    _pointer(piece, "alarm-hand", face, 1.55, 0.09, 0.3, alarm * 30, 0.05, glow=False)
    _pointer(piece, "hour-hand", face, 2.05, 0.30, 0.55, (hour % 12) * 30, 0.13)
    _pointer(piece, "minute-hand", face, 3.10, 0.24, 0.70, (hour % 1) * 360, 0.22)
    hub = solids.lathe("hub", outline.rounded([(0, 0), (0.2, 0), (0.2, 0.34, 0.05), (0, 0.36)]), segments=48)
    piece.add("hub", hub, metals.brass(age=0.4), parent=face)
    dome = [
        (
            3.86 * math.sin(0.30 * i / 24) / math.sin(0.30),
            0.42 + 0.30 * (math.cos(0.30 * i / 24) - math.cos(0.30)) / (1 - math.cos(0.30)),
        )
        for i in range(24, -1, -1)
    ]
    piece.add("glass", solids.lathe("glass", dome, wear=False), clear.pane(), parent=face)

    bell, stem = (
        _bell(),
        solids.lathe(
            "stem",
            outline.rounded(
                [
                    (0, -0.9),
                    (0.16, -0.9),
                    (0.16, 1.5),
                    (0.30, 1.5, 0.03),
                    (0.30, 1.62, 0.05),
                    (0.15, 1.72, 0.06),
                    (0, 1.73),
                ]
            ),
            segments=48,
        ),
    )
    for side in (-1, 1):
        a = math.radians(90 + 33 * side)
        out = Vector((math.cos(a), math.sin(a), 0))
        aim = Matrix.Translation(out * 4.95 + Vector((0, 0, 1.95))) @ out.to_track_quat("Z", "Y").to_matrix().to_4x4()
        piece.add("bell", bell, metals.brass(age=0.45), parent=case, matrix=aim)
        piece.add("stem", stem, plated, parent=case, matrix=aim)
        a = math.radians(-90 + 34 * side)
        out = Vector((math.cos(a), math.sin(a), 0))
        aim = Matrix.Translation(out * 4.2 + Vector((0, 0, 1.6))) @ out.to_track_quat("Z", "Y").to_matrix().to_4x4()
        foot = solids.lathe(
            "foot",
            outline.rounded([(0.20, 0), (0.24, 0.9), (0.40, 1.15, 0.15), (0.36, 1.42, 0.14), (0, 1.5)]),
            segments=48,
        )
        piece.add("foot", foot, plated, parent=case, matrix=aim)

    hammer = solids.rod("hammer-arm", outline.resample([(0, 4.2, 1.95), (0, 6.15, 1.95)], 0.2), 0.075)
    piece.add("hammer-arm", hammer, plated, parent=case)
    head = solids.lathe(
        "hammer", outline.rounded([(0, -0.55), (0.30, -0.55, 0.08), (0.30, 0.55, 0.08), (0, 0.55)]), segments=48
    )
    piece.add("hammer", head, plated, parent=case, matrix=kit.pose((0, 6.0, 1.95), (0, 90, 0)))
    arch = outline.spline(
        [
            (-2.75, 5.75, 1.95),
            (-2.55, 7.0, 1.95),
            (-1.35, 7.95, 1.95),
            (0, 8.2, 1.95),
            (1.35, 7.95, 1.95),
            (2.55, 7.0, 1.95),
            (2.75, 5.75, 1.95),
        ],
        18,
    )
    piece.add("handle", solids.rod("handle", arch, 0.15), plated, parent=case)
    for x in (-1.6, 1.6):
        key = solids.lathe(
            "key", outline.rounded([(0, 0.1), (0.5, 0.1), (0.5, -0.45, 0.1), (0, -0.5)][::-1]), segments=48
        )
        piece.add("key", key, metals.brass(age=0.7), at=(x, -0.6, 0), parent=case)
    return piece.settle()
