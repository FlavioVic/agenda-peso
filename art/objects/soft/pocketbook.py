"""Wire-bound pocket pad, one ruled page in sight, the cover folded behind. Origin at the centre of the page.

Portrait, bound at the top and the size of a hand: nothing in it can be taken for the planner.
"""

import numpy as np

from . import _kit as k
from . import _paper as paper

WIDTH, HEIGHT, THICK = 0.98, 1.42, 0.052
CORNER = 0.055
# The wire: radius of the loop, distance between two loops and from the holes to the edge.
LOOP, PITCH, MARGIN = 0.050, 0.0425, 0.048
RISE = 0.030


def _leaf_height(y):
    """The wire holds the top of the pad off the table; the foot rests on it."""
    return RISE * k.smoothstep(-0.25 * HEIGHT, 0.5 * HEIGHT, y)


def _holes():
    count = int((WIDTH - 0.10) / PITCH)
    return (np.arange(count) - (count - 1) / 2) * PITCH


def _page():
    s = paper.stock("pocketbook.page", (0.62, 0.60, 0.545), 0.9, 0.08)
    xyz = s.node("SeparateXYZ", {0: s.coord}).outputs
    line = s.math("PINGPONG", s.add(xyz[1], 0.005), 0.035)
    inside = s.step(xyz[1], HEIGHT / 2 - 0.185, HEIGHT / 2 - 0.190)
    inside = s.mul(inside, s.step(xyz[1], -HEIGHT / 2 + 0.060, -HEIGHT / 2 + 0.065))
    worn = s.step(s.noise(13, 4), 0.25, 0.55, 0.6, 1.0)
    ruled = s.mul(s.mul(s.step(line, 0.0026, 0.0010), inside), worn)
    s.set(Base_Color=s.mix(s.mul(ruled, 0.42), paper.base_color(s), (0.16, 0.21, 0.27)))
    return paper.let_light_through(s, 0.08)


def _board():
    s = k.Shader("pocketbook.board")
    fibre = s.noise(70, 5, 0.7, 0.6, vector=s.stretch((1, 0.4, 1)))
    s.set(
        Base_Color=s.mix(fibre, (0.085, 0.070, 0.054), (0.155, 0.130, 0.100)),
        Roughness=0.9,
        Normal=s.bump(fibre, 0.3, 0.004),
    )
    return s.mat


def _wire():
    s = k.Shader("pocketbook.wire")
    rub = s.noise(30, 5, 0.6)
    s.set(
        Base_Color=(0.020, 0.021, 0.024),
        Metallic=0.6,
        Roughness=s.step(rub, 0.3, 0.7, 0.26, 0.42),
        Coat_Weight=0.3,
        Coat_Roughness=0.2,
    )
    return s.mat


def _outline(y, half_width, half_height):
    """Half the width of a sheet with rounded corners at height `y`."""
    into = np.clip(np.abs(y) - (half_height - CORNER), 0, CORNER)
    return half_width - CORNER + np.sqrt(np.maximum(CORNER**2 - into**2, 0))


def _rows(half_height, count):
    """Heights that crowd into the corners, so that they stay round."""
    bend = CORNER * np.sin(np.linspace(0, np.pi / 2, 12))
    edge = half_height - CORNER + bend
    return np.concatenate([-edge[::-1], np.linspace(-edge[0], edge[0], count)[1:-1], edge])


def _flat(shrink, count=330):
    y = _rows(HEIGHT / 2 - shrink, count)
    u = np.linspace(-1, 1, 260)
    x = u[:, None] * _outline(y, WIDTH / 2 - shrink, HEIGHT / 2 - shrink)[None, :]
    return x, np.repeat(y[None, :], len(u), 0)


def _leaves(collection, root, page, seed, count=5):
    rng = np.random.default_rng(seed)
    holes = _holes()
    for order in range(count - 1, -1, -1):
        x, y = _flat(0.0015 * rng.uniform(0, 1))
        z = _leaf_height(y) + THICK - 0.0018 * order
        free = k.smoothstep(HEIGHT / 2 - 0.10, -HEIGHT / 2, y)
        z = z + free * (0.0045 * paper.waves(x, y, 1.6, seed + order) + 0.0010 * paper.waves(x, y, 5, seed + 9))
        # Thumbed at the foot: the first leaves lift towards one corner, each a little less.
        corner = np.maximum(x / WIDTH + 0.5 + (0.5 - y / HEIGHT) - (1.52 + 0.03 * order), 0)
        z = z + (0.42 - 0.07 * order) * corner**1.7
        ink = np.zeros_like(x)
        if order == 0:
            near = np.abs(x[..., None] - holes).min(-1)
            ink = 1.0 * ((near < 0.0095) & (np.abs(y - (HEIGHT / 2 - MARGIN)) < 0.0095))
        x = x + 0.0010 * rng.normal()
        paper.sheet(collection, "pocketbook.leaf", x, y, z, page, root, ink=ink, thick=0.0009)


def _block(collection, root):
    """Everything under the loose leaves: cut edges, then the board and the cover folded back."""
    s = k.Shader("pocketbook.edge")
    leaves = s.noise(1, 5, 0.7, vector=s.stretch((1.0, 1.0, 420)))
    s.set(Base_Color=s.ramp(leaves, [(0.32, (0.36, 0.34, 0.30)), (0.62, (0.62, 0.60, 0.54))]), Roughness=0.92)
    for name, low, high, grow, material in (
        ("pocketbook.block", 0.012, THICK - 0.010, 0.0, s.mat),
        ("pocketbook.board", 0.001, 0.0125, 0.010, _board()),
    ):
        y = _rows(HEIGHT / 2 + grow, 60)
        right = np.stack([_outline(y, WIDTH / 2 + grow, HEIGHT / 2 + grow), y], 1)
        ring = np.concatenate([right, right[::-1] * (-1, 1)])
        up = _leaf_height(ring[:, 1])
        middle = ring * (0.0, 1.0)
        rows = [
            np.column_stack([ring, up + low]),
            np.column_stack([ring, up + high]),
            np.column_stack([middle, up + high]),
        ]
        ob = k.mesh_object(
            collection,
            name,
            np.concatenate(rows),
            k.grid_faces(3, len(ring), close_v=True),
            material,
            smooth=False,
            parent=root,
        )
        ob.modifiers.new("edges", "EDGE_SPLIT")


def _binding(collection, root, wire):
    """Double wire: two strands through each hole, bowed over the edge of the pad."""
    # Centred so that the loop meets the page exactly at the holes.
    middle_y, middle_z = HEIGHT / 2 - 0.0065, LOOP + 0.004
    parts = []
    for x in _holes():
        for strand in (-1, 1):
            a = np.linspace(-0.6 * np.pi, 1.1 * np.pi, 36)
            apart = strand * (0.0062 + 0.0018 * np.cos(a))
            path = np.stack([x + apart, middle_y - LOOP * np.cos(a), middle_z + LOOP * np.sin(a)], 1)
            parts.append(k.tube(path, 0.0034, 8))
    verts, faces = k.join(parts)
    k.mesh_object(collection, "pocketbook.wire", verts, faces, wire, parent=root)


def build(collection, seed=3):
    root = k.empty(collection, "pocketbook")
    _block(collection, root)
    _leaves(collection, root, _page(), seed)
    _binding(collection, root, _wire())
    return root
