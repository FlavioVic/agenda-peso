"""The paper of an open sewn book: two stacks that dive into the gutter and fan out at the fore edge.

Everything is in cm. `side` is -1 for the left page and 1 for the right one, `u` is the distance from the gutter.
"""

import numpy as np

from . import _kit as k

BOARD = 0.24
THICKNESS = 1.05
CORNER = 0.7


def _along(length, corner, count, ends=14):
    """Samples of -length/2..length/2 that crowd into the rounded corners."""
    half = length / 2
    bend = half - corner * (1 - np.cos(np.linspace(0, np.pi / 2, ends)))[::-1]
    bend = half - corner + (corner * np.sin(np.linspace(0, np.pi / 2, ends)))
    middle = np.linspace(-half + corner, half - corner, count)
    return np.concatenate([-bend[::-1], middle[1:-1], bend])


class Block:
    LOOSE = 5

    def __init__(self, width, height, turned, pressed=None, seed=4):
        self.width, self.height, self.pressed, self.seed = width, height, pressed, seed
        self.thick = {-1: THICKNESS * turned, 1: THICKNESS * (1 - turned)}
        # The middle fold of the open signature is sewn lower than both stacks, but not at the bottom.
        self.fold = BOARD + 0.42 * min(self.thick.values())
        self.splay = 0.40

    def _wave(self, x, y, scale, seed):
        p = np.stack([np.ravel(x) / scale, np.ravel(y) / scale, np.full(np.size(x), seed * 1.7)], 1)
        return k.fbm(p, 2, seed=self.seed + seed).reshape(np.shape(x))

    def lie(self, side, u, y):
        """Height of the open page, before any leaf lifts."""
        flat = BOARD + self.thick[side]
        rise = 0.86 * (1 - np.exp(-((np.maximum(u, 0) / 0.95) ** 1.2))) + 0.14 * (1 - np.exp(-np.maximum(u, 0) / 0.10))
        arch = 0.13 * np.exp(-(((u - 2.6) / 1.9) ** 2)) * (1 - np.exp(-((u / 0.9) ** 2)))
        z = self.fold + (flat - self.fold) * rise + arch - 0.05 * k.smoothstep(0.5 * self.width, self.width, u)
        free = k.smoothstep(0.5, 4, u)
        z = z + 0.045 * free * self._wave(u * side, y, 5.5, 1) + 0.010 * free * self._wave(u * side, y, 1.7, 2)
        if self.pressed:
            px, py = self.pressed
            near = k.smoothstep(4.6, 2.5, np.hypot(u * side - px, y - py)) * k.smoothstep(0.2, 1.5, u)
            level = BOARD + 0.5 * THICKNESS + 0.02
            z = z * (1 - near) + level * near
        return z

    def top(self, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        return np.where(x < 0, self.lie(-1, np.abs(x), y), self.lie(1, np.abs(x), y)) + 0.012 * self.LOOSE

    def _reach(self, y, corner=CORNER):
        """How far a leaf goes at height `y`: the outer corners are rounded."""
        into = np.clip(np.abs(y) - (self.height / 2 - corner), 0, corner)
        return self.width - corner + np.sqrt(np.maximum(corner**2 - into**2, 0))

    def leaf(self, side, order):
        """One loose sheet; order 0 is the one that is read. Returns verts, quads and uv."""
        nu, y = 230, _along(self.height, CORNER, 210)
        a = np.linspace(0, 1, nu) ** 1.15
        reach = self._reach(y)
        u = a[:, None] * reach[None, :]
        y = np.repeat(y[None, :], nu, 0)
        z = self.lie(side, u, y) + 0.012 * (self.LOOSE - order)
        rng = np.random.default_rng(self.seed * 31 + order + (7 if side > 0 else 0))
        # Each sheet springs up on its own towards the fore edge.
        lift = (0.11 - 0.018 * order) * rng.uniform(0.6, 1.1)
        far = k.smoothstep(0.45 * self.width, self.width, u)
        z = z + lift * far**2 * (1 + 0.8 * self._wave(u * 0 + order * 3, y, 7, 20 + order))
        if order == 0:
            z = self._used_corner(side, u, y, z)
        inset = 0.055 * (self.LOOSE - order) + rng.uniform(-0.012, 0.012)
        x = side * (u - inset * far)
        y = y * (1 - 0.0016 * rng.uniform(-1, 1))
        verts = np.stack([x, y, z], -1).reshape(-1, 3)
        across = u / self.width if side > 0 else 1 - u / self.width
        uv = np.stack([across, 0.5 + y / self.height], -1).reshape(-1, 2)
        return verts, k.grid_faces(*x.shape, flip=side < 0), uv

    def _used_corner(self, side, u, y, z):
        """The corner the thumb takes to turn the page: bowed up in a long curve, more on the right. A sharp fold reads as a stain."""
        away = self.width - u + self.height / 2 + y
        size, amount = (4.6, 0.46) if side > 0 else (4.2, 0.12)
        return z + amount * (np.maximum(size - away, 0) / size) ** 2.1

    def wall(self, side, layers=22, step=1.0):
        """The cut edges of the stack, one tread for each bundle of leaves, from the gutter round to the gutter."""
        half = self.height / 2
        arc = np.linspace(0, np.pi / 2, 12)
        run = np.linspace(0.02, self.width - CORNER, 90)
        rise = np.linspace(-half + CORNER, half - CORNER, 150)
        u = np.concatenate([run, self.width - CORNER + CORNER * np.sin(arc), np.full(148, self.width),
                            self.width - CORNER + CORNER * np.cos(arc), run[::-1]])  # fmt: skip
        y = np.concatenate([np.full(90, -half), -half + CORNER - CORNER * np.cos(arc), rise[1:-1],
                            half - CORNER + CORNER * np.sin(arc), np.full(90, half)])  # fmt: skip
        top = self.lie(side, u, y)
        rng = np.random.default_rng(self.seed + (3 if side > 0 else 5))
        far = k.smoothstep(0.45 * self.width, self.width, u)
        sign = np.sign(y) * k.smoothstep(half - 0.4, half - 0.05, np.abs(y))
        rows = []
        for i in range(layers):
            t = i / layers
            out = -0.30 + (self.splay + 0.30) * t + rng.normal(0, 0.014) + 0.012 * self._wave(u, y, 3, 40 + i)
            nudge = rng.normal(0, 0.012)
            for level in (t, (i + 1) / layers):
                z = top + (BOARD - top) * level
                rows.append(np.stack([side * (u + out * far), y + sign * (nudge - 0.02), z], 1))
        verts = np.stack(rows).reshape(-1, 3)
        return verts, k.grid_faces(len(rows), len(u), flip=side < 0)

    def tabs(self, side, months, now):
        """Month tabs on the fore edge: the ones gone by on the left, the ones to come on the right."""
        pitch = (self.height - 2 * CORNER) / months
        chosen = range(now) if side < 0 else range(now, months)
        for month in chosen:
            middle = self.height / 2 - CORNER - (month + 0.5) * pitch
            depth = (now - 1 - month) / now if side < 0 else (month - now) / (months - now)
            tone = 1.0 if month == now else 0.30 + 0.34 * (month % 2)
            yield *self._tab(side, middle, pitch * 0.93, 0.08 + 0.80 * depth), tone

    def _tab(self, side, middle, tall, depth):
        y = _along(tall, 0.16, 16, 8)
        into = np.clip(np.abs(y) - (tall / 2 - 0.16), 0, 0.16)
        end = self.width + 0.42 - 0.16 + np.sqrt(np.maximum(0.16**2 - into**2, 0))
        a = np.linspace(0, 1, 14)[:, None]
        start = self.width - 0.9
        u = start + a * (end - start)[None, :]
        y = middle + np.repeat(y[None, :], 14, 0)
        top = self.lie(side, np.full_like(u, self.width), y)
        z = top + (BOARD - top) * depth + 0.012 + 0.05 * a * (1 - depth)
        x = side * u
        return np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(*x.shape, flip=side < 0)
