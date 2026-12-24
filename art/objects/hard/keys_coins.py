"""A ring with house keys and a few coins, as they land when pockets are emptied."""

import math
import random

import numpy as np

from . import finish, kit, meshes, metals, outline, solids
from .wear import mark_wear

# radius, thickness, metal; the first is the two-metal coin everyone here has in a pocket
COINS = {"ring": (1.35, 0.195), "gold": (1.25, 0.225), "steel": (1.15, 0.185), "copper": (1.10, 0.165)}


def _relief(seed, r):
    """What is left of the stamping after years of pockets: a curved band, a few stars and the
    swell of something nobody can name. No figures, no letters, no face."""
    rng = random.Random(seed)
    turn = rng.uniform(0, math.pi)
    swell = [(rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), rng.uniform(0.12, 0.26)) for _ in range(5)]
    stars = [(-0.34, 0.30), (-0.10, 0.44), (0.16, 0.36), (-0.12, 0.20), (0.02, 0.32)]

    def rise(distance, soft):
        t = np.clip(-distance / soft + 0.5, 0, 1)
        return t * t * (3 - 2 * t)

    def height(x, y):
        u = (x * math.cos(turn) + y * math.sin(turn)) / r
        v = (-x * math.sin(turn) + y * math.cos(turn)) / r
        reach = np.hypot(u, v)
        arc = v + 0.16 + 0.35 * u**2
        band = sum(rise(np.abs(arc + 0.13 * k) - 0.040, 0.03) for k in (-1, 0, 1))
        dots = sum(rise(np.hypot(u - a, v - b) - 0.045, 0.03) for a, b in stars)
        soft = sum(np.exp(-((u - a) ** 2 + (v - b) ** 2) / (2 * s * s)) for a, b, s in swell)
        worn = 0.65 + 0.35 * np.sin(5 * u + seed) * np.cos(4 * v)
        return (0.016 * worn * (band + dots) + 0.010 * np.tanh(soft)) * rise(reach - 0.74, 0.06)

    return height


def _coin(name, r, thick, seed, inner=None):
    """Disc on its rim; `inner` leaves a hole for the core of the two-metal coin."""
    steps = 60
    start = inner or 0
    top = [(start + (r * 0.90 - start) * i / steps, thick * 0.84) for i in range(steps + 1)]
    rim = outline.rounded(
        [
            (r * 0.90, thick * 0.84),
            (r * 0.915, thick, 0.012),
            (r, thick, 0.035),
            (r, 0, 0.035),
            (r * 0.90, 0, 0.02),
            (start, 0),
        ],
        steps=4,
    )
    profile = (top + rim[1:])[::-1]
    mesh = solids.lathe(name, profile, segments=240, wear=False)
    relief = _relief(seed, r)

    def strike(co):
        lift = relief(co[:, 0], co[:, 1])
        beads = (
            0.008
            * (np.cos(np.arctan2(co[:, 1], co[:, 0]) * 70) > 0)
            * (np.abs(np.hypot(co[:, 0], co[:, 1]) / r - 0.855) < 0.018)
        )
        co[:, 2] += np.where(
            co[:, 2] > thick * 0.8, np.where(np.hypot(co[:, 0], co[:, 1]) < r * 0.89, lift + beads, 0), 0
        )
        return co

    meshes.bend(mesh, strike)
    return mark_wear(mesh, passes=1)


def coin(collection, kind="ring", seed=1):
    piece = kit.Assembly(collection, f"coin-{kind}")
    r, thick = COINS[kind]
    gold = metals.brass(turned=False, age=0.75)
    silver = metals.steel(shine=0.34)
    if kind == "ring":
        piece.add("ring", _coin("ring", r, thick, seed, inner=0.89), gold)
        core = _coin("core", 0.90, thick * 0.96, seed + 5)
        piece.add("core", core, silver)
    else:
        metal = {"gold": gold, "steel": silver, "copper": metals.steel(shine=0.32, tint=(0.36, 0.165, 0.085))}[kind]
        piece.add(kind, _coin(kind, r, thick, seed), metal)
    return piece.root


def _key(teeth, bow="round"):
    """Flat cylinder-lock key along X, with the hole at the origin side."""
    head = outline.superellipse(2.5, 2.35, 2.3 if bow == "round" else 3.6, 72)
    head = [(x - 1.25, y) for x, y in head]
    right = [p for p in head if p[0] < -0.35 or abs(p[1]) > 0.62]
    upper = sorted([p for p in right if p[1] >= 0], key=lambda p: -math.atan2(p[1], p[0] + 1.25))
    lower = sorted([p for p in right if p[1] < 0], key=lambda p: -math.atan2(p[1], p[0] + 1.25))
    blade = [(0.15, 0.56), (0.55, 0.52), (0.55, 0.40), (3.05, 0.40), (3.35, 0.05)]
    cuts = []
    for i, depth in enumerate(teeth):
        x = 2.95 - i * 0.40
        cuts += [(x + 0.13, -0.42), (x, -0.42 + depth), (x - 0.10, -0.42 + depth)]
    ring = upper + blade + cuts + [(0.55, -0.42), (0.55, -0.56), (0.15, -0.58)] + lower
    hole = outline.circle(0.24, 40, centre=(-2.05, 0))
    body = solids.plate("key", [ring[::-1], hole], 0.21, 0.035, grid=0.25, steps=3)

    def mill(co):
        """The long groove of the blade."""
        x, y, z = co.T
        groove = np.clip((x - 0.9) / 0.2, 0, 1) * np.exp(-(((y - 0.10) / 0.075) ** 4))
        co[:, 2] -= np.where(z > 0.15, 0.07 * groove, 0)
        return co

    return meshes.bend(body, mill)


def _split_ring(r=1.45):
    turns, path = 2, []
    for i in range(turns * 72 + 1):
        a = outline.TAU * i / 72
        path.append((r * math.cos(a), r * math.sin(a), 0.12 + 0.145 * i / 72))
    return solids.rod("ring", path, 0.085, sides=14)


def keys(collection):
    piece = kit.Assembly(collection, "keys")
    nickel, brass = metals.steel(shine=0.66), metals.brass(turned=False, age=0.6)
    piece.add("ring", _split_ring(), metals.chrome(age=0.6))
    sets = [
        ((0.20, 0.08, 0.26, 0.14, 0.22), "round", nickel, -62, 0.05, 0),
        ((0.10, 0.24, 0.12, 0.28, 0.06), "square", brass, -22, 0.24, 3),
        ((0.22, 0.16, 0.06, 0.20, 0.26), "round", nickel, 14, 0.05, -2),
    ]
    for teeth, bow, metal, heading, z, tilt in sets:
        a = math.radians(heading)
        turn = piece.group("hang", at=(1.45 * math.cos(a), 1.45 * math.sin(a), z), turn=(tilt, 0, heading + tilt * 4))
        piece.add("key", _key(teeth, bow), metal, at=(2.05, 0, 0), parent=turn)
    leather = solids.plate(
        "tag",
        [
            outline.rounded(
                [(-0.5, -0.55, 0.4), (4.6, -0.95, 0.5), (4.6, 0.95, 0.5), (-0.5, 0.55, 0.4)], closed=True, steps=8
            ),
            outline.circle(0.2, 32),
        ],
        0.24,
        0.07,
        grid=0.3,
    )
    leather = meshes.bend(
        leather, lambda co: np.stack([co[:, 0], co[:, 1], co[:, 2] + 0.10 + 0.05 * np.sin(co[:, 0] * 1.1)], axis=1)
    )
    a = math.radians(158)
    piece.add("tag", leather, finish.leather(), at=(1.45 * math.cos(a), 1.45 * math.sin(a), 0.02), turn=(0, 0, 150))
    return piece.root


def build(collection):
    """Keys with five coins around them."""
    piece = kit.Assembly(collection, "keys-coins")
    parts = [
        (keys(collection), (-1.2, 1.6, 0), -20),
        (coin(collection, "ring", 1), (-3.4, -4.3, 0), 40),
        (coin(collection, "gold", 2), (-0.2, -5.4, 0), 110),
        (coin(collection, "steel", 3), (3.6, -4.9, 0), 200),
        (coin(collection, "copper", 4), (-5.7, -2.4, 0), 20),
        (coin(collection, "ring", 6), (1.5, -6.4, 0.10), 300),
    ]
    for part, (x, y, z), turn in parts:
        part.parent = piece.root
        part.location = (x * kit.CM, y * kit.CM, z * kit.CM)
        part.rotation_euler.z = math.radians(turn)
    parts[-1][0].rotation_euler.x = math.radians(5)
    return piece.root
