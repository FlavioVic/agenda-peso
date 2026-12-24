"""What holds the leaves of the planner: cloth cover, headbands, sewing thread and ribbon. In cm."""

import numpy as np
from scipy.interpolate import CubicSpline

from . import _kit as k
from . import _planner as printed
from ._leaves import BOARD

CM = k.CM
CLOTH = ((0.007, 0.0095, 0.011), (0.015, 0.019, 0.021))
RIBBON = ((0.34, 0.165, 0.028), (0.50, 0.26, 0.05))
OVERHANG = 0.46


def _cloth():
    s = k.Shader("agenda.cloth")
    warp = s.noise(1, 2, 0.6, vector=s.stretch((260, 22, 40)))
    weft = s.noise(1, 2, 0.6, vector=s.stretch((22, 260, 40)))
    weave = s.math("MULTIPLY", s.add(warp, weft), 0.5)
    color = s.mix(s.step(weave, 0.34, 0.66), *CLOTH)
    rub = s.mul(s.attr("worn"), s.step(s.noise(26, 5, 0.65), 0.35, 0.7))
    s.set(
        Base_Color=s.mix(rub, color, (0.085, 0.082, 0.076)),
        Roughness=0.78,
        Sheen_Weight=0.15,
        Specular_IOR_Level=0.3,
        Normal=s.bump(weave, 0.5, 0.006),
    )
    return s.mat


def _rim(half_x, half_y, radius, straight=60, bend=14):
    """Closed rounded rectangle, anticlockwise, with outward normals."""
    points, normals = [], []
    for i, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        angle = np.linspace(-np.pi / 2, 0, bend) + i * np.pi / 2
        n = np.stack([np.cos(angle), np.sin(angle)], 1)
        points.append(np.array([sx * (half_x - radius), sy * (half_y - radius)]) + radius * n)
        normals.append(n)
    p, n = np.concatenate(points), np.concatenate(normals)
    p, n = np.concatenate([p, p[:1]]), np.concatenate([n, n[:1]])
    at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    dense = np.unique(np.concatenate([at, np.linspace(0, at[-1], straight * 4)]))[:-1]
    pick = lambda v: np.stack([np.interp(dense, at, v[:, 0]), np.interp(dense, at, v[:, 1])], 1)
    return pick(p), pick(n)


def cover(collection, block, root):
    p, n = _rim(block.width + OVERHANG, block.height / 2 + 0.30, 0.55)
    turn = np.linspace(0, np.pi / 2, 6)
    inwards = np.concatenate([[0.10, 0.03, 0], 0.09 * (1 - np.cos(turn)), [0.35, 1.2, 3.0]])
    level = np.concatenate([[0.0, 0.01, 0.05], BOARD - 0.09 + 0.09 * np.sin(turn), [BOARD, BOARD, BOARD]])
    rows, worn = [], []
    for d, z in zip(inwards, level):
        at = p - n * d
        groove = 0.10 * np.exp(-(((np.abs(at[:, 0]) - 0.75) / 0.16) ** 2)) * (z > BOARD * 0.5)
        rows.append(np.stack([at[:, 0], at[:, 1], z - groove], 1))
        corner = np.exp(-(((np.abs(p[:, 0]) - block.width) ** 2 + (np.abs(p[:, 1]) - block.height / 2) ** 2) / 0.9))
        worn.append((0.25 + 0.75 * corner) * np.exp(-(((d - 0.05) / 0.07) ** 2)) * (z > 0.02))
    verts = np.stack(rows).reshape(-1, 3)
    faces = k.grid_faces(len(rows), len(p), close_v=True)
    k.mesh_object(collection, "agenda.cover", verts * CM, faces, _cloth(), {"worn": np.concatenate(worn)}, parent=root)


def headbands(collection, block, root):
    """The little striped roll sewn at the head and the foot of the spine."""
    s = k.Shader("agenda.headband")
    x = s.node("SeparateXYZ", {0: s.coord}).outputs[0]
    stripe = s.step(s.math("PINGPONG", x, 0.006), 0.0022, 0.0038)
    s.set(Base_Color=s.mix(stripe, (0.55, 0.5, 0.4), RIBBON[0]), Roughness=0.6)
    for end in (-1, 1):
        across = np.linspace(-0.62, 0.62, 40)
        path = np.stack(
            [across, np.full(40, end * (block.height / 2 + 0.03)), block.fold - 0.10 - 0.16 * (across / 0.62) ** 2], 1
        )
        k.mesh_object(collection, "agenda.headband", *_scaled(k.tube(path, 0.075, 10)), s.mat, parent=root)


def _scaled(mesh):
    return mesh[0] * CM, mesh[1]


def thread(collection, block, root, stations=6):
    """Long stitches of linen thread along the open fold, going in and out of the same holes."""
    s = k.Shader("agenda.thread")
    twist = s.noise(1, 2, vector=s.stretch((40, 160, 40), rotation=(0, 0, 0.5)))
    s.set(Base_Color=s.ramp(twist, [(0.35, (0.42, 0.36, 0.26)), (0.65, (0.72, 0.66, 0.54))]), Roughness=0.7)
    holes = np.linspace(-0.40, 0.40, stations) * block.height
    parts = []
    for i in range(stations - 1):
        a, b = holes[i] + 0.06, holes[i + 1] - 0.06
        t = np.linspace(0, 1, 40)
        dip = np.minimum(np.minimum(t, 1 - t) / 0.05, 1)
        z = block.fold + 0.012 * block.LOOSE + 0.05 * np.sqrt(dip) - 0.03
        parts.append(k.tube(np.stack([0.012 * np.sin(t * 9 + i), a + (b - a) * t, z], 1), 0.034, 8))
    k.mesh_object(collection, "agenda.thread", *_scaled(k.join(parts)), s.mat, parent=root)


def _satin():
    s = k.Shader("agenda.ribbon")
    uv = s.node("SeparateXYZ", {0: s.node("UVMap").outputs[0]}).outputs
    ribs = s.math("SINE", s.mul(uv[1], 900.0))
    selvage = s.math("MAXIMUM", s.step(uv[0], 0.10, 0.05), s.step(uv[0], 0.90, 0.95))
    color = s.mix(s.step(s.noise(18, 3), 0.3, 0.7), *RIBBON)
    s.set(
        Base_Color=s.mix(s.mul(selvage, 0.5), color, RIBBON[0]),
        Roughness=0.42,
        Sheen_Weight=0.3,
        Anisotropic=0.5,
        Specular_IOR_Level=0.45,
        Normal=s.bump(ribs, 0.12, 0.004),
    )
    return s.mat


def _path(points, count=240):
    points = np.asarray(points, float)
    t = np.linspace(0, 1, len(points))
    fine = np.linspace(0, 1, count)
    return CubicSpline(t, points)(fine)


def ribbon(collection, block, root, where, wide=0.62):
    half = block.height / 2
    if where == "tail":
        # Marks a week further on: comes out between the leaves, right of the fold.
        line = _path(
            [(1.5, -half + 2.2), (1.62, -half + 0.6), (1.75, -half - 0.6), (2.05, -half - 2.2), (1.7, -half - 3.7)]
        )
        deep = 0.45
    else:
        # Hangs from the headband and runs down the inner side of one day.
        side = -1 if where < printed.DAYS else 1
        x = side * (printed.Layout(block.width, block.height).days(side)[where % printed.DAYS][0] + 0.45)
        line = _path([(0.05, half + 0.05), (0.45 * x, half * 0.62), (0.92 * x, half * 0.2), (x, -half * 0.3), (0.98 * x, -half * 0.75),
                      (0.99 * x, -half - 0.6), (1.03 * x + 0.3, -half - 2.9)])  # fmt: skip
        deep = 0.0
    x, y = line[:, 0], line[:, 1]
    along = np.gradient(line, axis=0)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    normal = np.stack([-along[:, 1], along[:, 0]], 1)
    rows = []
    across = np.linspace(-1, 1, 13)
    for c in across:
        px, py = x + normal[:, 0] * c * wide / 2, y + normal[:, 1] * c * wide / 2
        rows.append(np.stack([px, py, _drape(block, px, py, deep) + 0.02 * (1 - c**2)], 1))
    verts = np.stack(rows)
    # Cut on a slant so that it does not fray.
    cut = 0.55 * (across + 1) / 2
    verts[:, -30:, :2] -= along[-1] * np.linspace(0, 1, 30)[None, :, None] * cut[:, None, None]
    length = np.linspace(0, 1, verts.shape[1])
    uv = np.stack(np.broadcast_arrays((across[:, None] + 1) / 2, length[None, :]), -1).reshape(-1, 2)
    ob = k.mesh_object(
        collection,
        "agenda.ribbon",
        verts.reshape(-1, 3) * CM,
        k.grid_faces(*verts.shape[:2], flip=True),
        _satin(),
        parent=root,
    )
    k.set_uv(ob, uv)


def _drape(block, x, y, deep):
    """Height of a ribbon over the pages, over the edge of the cover and down to the table."""
    half = block.height / 2
    page = block.top(x, np.clip(y, -half, half)) + 0.02
    page = page * (1 - deep) + BOARD * deep
    beyond = -half - y
    over = page + (BOARD + 0.06 - page) * k.smoothstep(-0.05, 0.30, beyond)
    return over + (0.03 - over) * k.smoothstep(0.28, 1.5, beyond)
