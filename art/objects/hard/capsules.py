"""Closed amber jar on its side with a blister card, and the two capsules taken today."""

import itertools
import math
import random

import numpy as np
from mathutils import Matrix

from . import clear, finish, kit, meshes, metals, outline, solids

# Hard capsule, size 0, closed: 21.7 mm long, cap 7.6 mm and body 7.3 mm wide.
LENGTH, CAP, BODY = 2.17, 0.382, 0.366
JAR_RADIUS, JAR_LENGTH = 2.55, 9.2

# The two capsules missing from the card: where they rest next to it, heading, turn on their axis.
DAILY = [(4.85, -3.65, 28, 40), (6.55, -4.80, 71, 205)]


def _shell(radius, length, end):
    """Half of a capsule along X, open at the origin."""
    dome = [(radius * math.sin(a), length - end + end * math.cos(a)) for a in (math.pi / 2 * i / 14 for i in range(15))]
    return dome


def _half(name, radius, length, lip):
    dome = _shell(radius, length, radius * 1.02)
    wall = [(radius, length - radius * 1.02 - 0.02), (radius * 0.997, length * 0.35)]
    if lip:
        wall += [(radius * 0.985, 0.16), (radius * 0.972, 0.13), (radius * 0.985, 0.10)]
    wall += [(radius, 0.012), (radius - 0.010, 0.0), (radius - 0.03, 0.0)]
    mesh = solids.lathe(name, (dome + wall)[::-1], segments=56)
    mesh.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    return mesh


def capsule_mesh():
    """Cap over body, with the seam where one slides over the other. The axis is X."""
    cap = _half("cap", CAP, LENGTH * 0.52, True)
    cap.transform(Matrix.Translation((-0.02, 0, 0)))
    body = _half("body", BODY, LENGTH * 0.50, False)
    body.transform(Matrix.Rotation(math.pi, 4, "Z"))
    cap.materials.append(clear.gelatin(tone=(0.27, 0.115, 0.042)))
    body.materials.append(clear.gelatin(tone=(0.62, 0.55, 0.44)))
    return meshes.join("capsule", [cap, body])


def daily(collection):
    """The two capsules of the day, in place beside the card. Same origin as `build`."""
    piece = kit.Assembly(collection, "capsules")
    mesh = capsule_mesh()
    for x, y, heading, spin in DAILY:
        piece.add("capsule", mesh, at=(x, y, CAP), turn=(spin, 0, heading))
    return piece.root


def _jar():
    r, n = JAR_RADIUS, JAR_LENGTH
    wall = 0.17
    outside = [
        (0, 0.20),
        (1.7, 0.16, 0.3),
        (1.9, 0.0, 0.1),
        (r - 0.05, 0.0, 0.34),
        (r, 0.6),
        (r, 6.6),
        (r, 7.05, 0.8),
        (1.86, 7.62, 0.35),
        (1.80, 7.9, 0.1),
        (1.98, 7.98, 0.07),
        (1.98, 8.14, 0.07),
        (1.80, 8.2, 0.05),
        (1.80, 8.42, 0.05),
        (1.92, 8.5, 0.06),
        (1.92, 8.62, 0.06),
        (1.80, 8.70, 0.05),
        (1.80, n, 0.09),
    ]
    inside = [(1.58, n, 0.09), (1.58, 7.7, 0.4), (r - wall, 6.9, 0.7), (r - wall, 0.42, 0.42), (0, 0.46)]
    return solids.lathe("jar", outline.rounded(outside + inside, steps=7), segments=192, wear=False)


def _lid():
    def ribs(angle, z):
        return 1 + 0.012 * max(-0.6, math.cos(angle * 60)) if 0.12 < z < 1.18 else 1

    r = 2.12
    shape = outline.rounded(
        [
            (0, 1.42),
            (1.55, 1.42, 0.05),
            (1.62, 1.37, 0.05),
            (r - 0.02, 1.37, 0.16),
            (r, 1.18),
            (r, 1.17),
            (r, 0.65),
            (r, 0.13),
            (r, 0.12),
            (r, 0, 0.05),
            (1.96, 0, 0.04),
            (1.96, 1.2, 0.05),
            (0, 1.2),
        ],
        steps=6,
    )
    return solids.lathe("lid", shape, segments=600, warp=ribs)


def jar(collection, count=16, seed=4):
    """Closed, lying along +X, with the lid towards the origin."""
    piece = kit.Assembly(collection, "jar")
    along = Matrix.Translation((-JAR_LENGTH, 0, JAR_RADIUS)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    # The shade is met four times on the way to the table: red here would end as a pool of blood.
    amber = clear.glass(
        tint=(0.68, 0.47, 0.15), depth=6.0, shade=(0.77, 0.64, 0.49), wavy=0.012, focus=1.05, streaks=0.2
    )
    piece.add("glass", _jar(), amber, matrix=along)
    white = finish.plastic(tone=(0.56, 0.545, 0.51), rough=0.34)
    piece.add("lid", _lid(), white, matrix=along @ Matrix.Translation((0, 0, 7.98)))
    _fill(piece, count, seed)
    return piece.root


def _fill(piece, count, seed):
    """Capsules resting in the belly of the jar: a first row on the glass, others on top."""
    rng = random.Random(seed)
    mesh = capsule_mesh()
    inner = JAR_RADIUS - 0.17
    for i in range(count):
        layer = 0 if i < count * 0.6 else 1
        along = -JAR_LENGTH + 1.5 + (i % 5) * 1.12 + rng.uniform(-0.2, 0.2) + layer * 0.5
        side = (i // 5 - 1) * 0.86 + rng.uniform(-0.12, 0.12) if layer == 0 else rng.uniform(-0.75, 0.75)
        lift = JAR_RADIUS - math.sqrt(max(0.1, (inner - CAP) ** 2 - side**2)) + layer * 0.80
        tilt = math.degrees(math.asin(side / (inner - CAP)))
        piece.add(
            "inside",
            mesh,
            at=(along, side, lift),
            turn=(tilt + rng.uniform(0, 360), rng.uniform(-8, 8), rng.uniform(-70, 70)),
        )


def _bubble(burst=False):
    """One thermoformed pocket, a little wider than the capsule and flat on top."""
    count, rings = 64, []
    shape = [(math.sin(a), 0.05 + 0.76 * math.cos(a) ** 0.55) for a in (math.pi / 2 * i / 18 for i in range(18))]
    shape += [(1.005, 0.05), (1.03, 0.012), (1.10, 0.0)]
    rng = random.Random(3)
    dents = [(rng.uniform(-0.9, 0.9), rng.uniform(-0.3, 0.3), rng.uniform(0.15, 0.32)) for _ in range(5)]
    verts, faces = [], []
    for r, z in shape:
        ring = []
        for i in range(count):
            a = outline.TAU * i / count
            x = math.copysign(0.86, math.cos(a)) * (abs(math.cos(a)) > 1e-9) + 0.56 * r * math.cos(a)
            flat = 0.86 * (1 - r) if r < 1 else 0
            x -= math.copysign(flat, math.cos(a)) * (abs(math.cos(a)) > 1e-9)
            y = 0.56 * r * math.sin(a)
            h = z
            if burst:
                for dx, dy, depth in dents:
                    h -= z * depth * 1.6 * math.exp(-((x - dx) ** 2 + (y - dy) ** 2) / 0.16)
            ring.append(len(verts))
            verts.append((x, y, max(h, 0.02 if z > 0.02 else 0)))
        rings.append(ring)
    for a, b in itertools.pairwise(rings):
        faces += [(a[i], b[i], b[(i + 1) % count], a[(i + 1) % count]) for i in range(count)]
    return meshes.from_data("bubble", verts, faces, 180)


def blister(collection, columns=5, used=(4, 9)):
    """Card of 2 x 5 pockets. `used` lists the empty, crushed ones."""
    piece = kit.Assembly(collection, "blister")
    pitch_x, pitch_y = 1.62, 3.05
    width, depth = columns * pitch_x + 0.55, 2 * pitch_y + 0.35

    def curl(co):
        return _curl(co, width)

    places = [
        ((i % columns - (columns - 1) / 2) * pitch_x, (0.5 if i < columns else -0.5) * pitch_y)
        for i in range(columns * 2)
    ]
    torn = [_tear(i, *places[i]) for i in used]
    sheet = solids.plate("sheet", [outline.rounded_rect(width, depth, 0.42), *torn], 0.035, 0.012, grid=0.25, steps=2)
    piece.add("sheet", meshes.bend(sheet, curl), metals.foil())
    film = solids.plate(
        "film", [outline.rounded_rect(width, depth, 0.42)], 0.02, 0.006, grid=0.25, steps=2, base=0.036, wear=False
    )
    cover = clear.pane(tint=(0.955, 0.96, 0.96), haze=0.10, gloss=0.03)
    pocket = clear.pane(tint=(0.95, 0.955, 0.955), haze=0.25, gloss=0.10)
    piece.add("film", meshes.bend(film, curl), cover)
    mesh, whole, crushed = capsule_mesh(), _bubble(), _bubble(burst=True)
    rng = random.Random(8)
    for i, (x, y) in enumerate(places):
        z = float(curl(np.array([[x, y, 0.055]]))[0, 2])
        piece.add("bubble", crushed if i in used else whole, pocket, at=(x, y, z), turn=(0, 0, 90))
        if i not in used:
            piece.add(
                "capsule",
                mesh,
                at=(x + rng.uniform(-0.05, 0.05), y + rng.uniform(-0.1, 0.1), z + CAP + 0.02),
                turn=(rng.uniform(0, 360), 0, 90 + 180 * (rng.random() > 0.5) + rng.uniform(-3, 3)),
            )
    return piece.root


def _curl(co, width):
    co = np.asarray(co, float)
    co[:, 2] += 0.10 * (2 * co[:, 0] / width) ** 2 + 0.04 * np.sin(co[:, 1] * 1.1 + 0.6) ** 2
    return co


def _tear(seed, x, y):
    """Ragged hole in the foil under a used pocket, as a counter-clockwise outline."""
    rng = random.Random(seed)
    ring = [
        (x + v * (0.70 + 0.32 * rng.random()), y + u * (0.80 + 0.20 * rng.random()))
        for u, v in outline.superellipse(2.2, 0.84, 2.4, 30)
    ]
    return ring[::-1]


def build(collection):
    """Jar and blister card. The loose capsules are `daily`, a cell of their own."""
    piece = kit.Assembly(collection, "medication")
    for part, (x, y), turn in ((jar(collection), (3.2, 4.6), -14), (blister(collection), (-3.2, -3.6), 8)):
        part.parent = piece.root
        part.location = (x * kit.CM, y * kit.CM, 0)
        part.rotation_euler.z = math.radians(turn)
    return piece.root
