"""Closed amber jar on its side, blister card, and the two capsules of the day landing."""

import math
import random

import numpy as np
from mathutils import Matrix, Vector

from . import finish, kit, outline

# Hard capsule, size 0, closed: 21.7 mm long, cap 7.6 mm and body 7.3 mm wide.
LENGTH, CAP, BODY = 2.17, 0.382, 0.366
JAR_RADIUS, JAR_LENGTH = 2.55, 9.2
FRAMES = 20

# The two capsules taken out of the card: where they rest, heading, drift before stopping.
DAILY = [(-0.75, 0.55, 28, (-0.6, 1.3)), (0.95, -0.60, 71, (0.5, -1.2))]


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
    mesh = kit.lathe(name, (dome + wall)[::-1], segments=56)
    mesh.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    return mesh


def capsule_mesh():
    """Cap over body, with the seam where one slides over the other. The axis is X."""
    cap = _half("cap", CAP, LENGTH * 0.52, True)
    cap.transform(Matrix.Translation((-0.02, 0, 0)))
    body = _half("body", BODY, LENGTH * 0.50, False)
    body.transform(Matrix.Rotation(math.pi, 4, "Z"))
    cap.materials.append(finish.gelatin(tone=(0.36, 0.115, 0.045)))
    body.materials.append(finish.gelatin(tone=(0.62, 0.55, 0.44)))
    return kit.join("capsule", [cap, body])


def landing(frame, index):
    """Pose at `frame` (0 to 19): dropped from the hand, one small bounce, then a short roll
    with the spin that matches the distance. The last frame is the resting picture."""
    x, y, heading, (dx, dy) = DAILY[index]
    begin = 0.16 * index

    def place(t):
        s = max(0.0, min(1.0, (t - begin) / (1 - begin)))
        fall, bounce = 0.30, 0.56
        if s < fall:
            z = 5.5 * (1 - (s / fall) ** 2)
        elif s < bounce:
            u = (s - fall) / (bounce - fall)
            z = 0.75 * 4 * u * (1 - u)
        else:
            z = 0.0
        left = (1 - s) ** 2.4
        yaw = math.radians(heading + 46 * left * (1 if index else -1))
        tilt = 0.5 * left if s < bounce else 0.0
        lean = (LENGTH / 2 - CAP) * math.sin(tilt)
        return Vector((x - dx * left, y - dy * left, CAP + max(z, lean))), yaw, tilt

    spin, steps = 0.0, 80
    here, yaw, tilt = place(0.0)
    for k in range(1, steps + 1):
        there, turned, tilt = place(frame / (FRAMES - 1) * k / steps)
        spin -= (there - here).dot(Vector((-math.sin(yaw), math.cos(yaw), 0))) / CAP
        here, yaw = there, turned
    return (
        Matrix.Translation(here)
        @ Matrix.Rotation(yaw, 4, "Z")
        @ Matrix.Rotation(tilt, 4, "Y")
        @ Matrix.Rotation(spin, 4, "X")
    )


def daily(collection, frame=FRAMES - 1):
    """The two capsules of the day. Origin between them."""
    piece = kit.Assembly(collection, "capsules")
    mesh = capsule_mesh()
    for i in range(len(DAILY)):
        piece.add(f"capsule-{i}", mesh, matrix=landing(frame, i))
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
    return kit.lathe("jar", outline.rounded(outside + inside, steps=7), segments=192, wear=False)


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
    return kit.lathe("lid", shape, segments=600, warp=ribs)


def jar(collection, count=16, seed=4):
    """Closed, lying along +X, with the lid towards the origin."""
    piece = kit.Assembly(collection, "jar")
    along = Matrix.Translation((-JAR_LENGTH, 0, JAR_RADIUS)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    amber = finish.glass(
        tint=(0.82, 0.40, 0.065), depth=4.0, shade=(0.62, 0.29, 0.075), wavy=0.012, focus=1.2, streaks=0.3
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
    for a, b in zip(rings, rings[1:]):
        faces += [(a[i], b[i], b[(i + 1) % count], a[(i + 1) % count]) for i in range(count)]
    return kit._mesh("bubble", verts, faces, 180)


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
    sheet = kit.plate("sheet", [outline.rounded_rect(width, depth, 0.42), *torn], 0.035, 0.012, grid=0.25, steps=2)
    piece.add("sheet", kit.bend(sheet, curl), finish.foil())
    film = kit.plate(
        "film", [outline.rounded_rect(width, depth, 0.42)], 0.02, 0.006, grid=0.25, steps=2, base=0.036, wear=False
    )
    clear = finish.pane(tint=(0.955, 0.96, 0.96), haze=0.10, gloss=0.03)
    pocket = finish.pane(tint=(0.95, 0.955, 0.955), haze=0.25, gloss=0.10)
    piece.add("film", kit.bend(film, curl), clear)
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


def build(collection, answered=True, frame=FRAMES - 1):
    """Jar and blister; when `answered`, also the two capsules missing from the card."""
    piece = kit.Assembly(collection, "medication")
    parts = [(jar(collection), (3.2, 4.6), -14), (blister(collection), (-3.2, -3.6), 8)]
    if answered:
        parts.append((daily(collection, frame), (5.6, -4.2), 0))
    for part, (x, y), turn in parts:
        part.parent = piece.root
        part.location = (x * kit.CM, y * kit.CM, 0)
        part.rotation_euler.z = math.radians(turn)
    return piece.root
