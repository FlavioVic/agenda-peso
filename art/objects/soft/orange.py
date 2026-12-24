"""A navel orange, whole, turned so that the navel shows. Origin at the contact with the table."""

import numpy as np

from . import _kit as k

RADIUS = 0.375
# Towards the camera and the window, so that the fold of the navel catches light at any hour.
NAVEL = np.array([-0.30, 0.46, 0.84])


def _rind():
    s = k.Shader("orange.rind")
    broad = s.noise(5, 5, 0.6)
    color = s.mix(s.step(broad, 0.3, 0.7), (0.74, 0.165, 0.006), (0.82, 0.225, 0.010))
    color = s.mix(s.mul(s.attr("pale"), 0.45), color, (0.84, 0.34, 0.040))
    # Oil glands: a dimple each, darker because the rind is thinner over the oil.
    where = s.warp(0.004, 70)
    gland = s.voronoi(78, where, randomness=0.85)
    pick = s.node("SeparateColor", {0: s.voronoi(78, where, randomness=0.85, out="Color")}).outputs[0]
    dimple = s.mul(s.step(gland, 0.46, 0.06), s.step(pick, 0.0, 1.0, 0.45, 1.0))
    color = s.mix(s.mul(dimple, 0.42), color, (0.56, 0.085, 0.002))
    # Rubbed on a branch: a dry tan scar or two, never a clean edge.
    scar = s.step(s.add(s.noise(7, 7, 0.72, 0.8), s.mul(s.noise(38, 4, 0.7), 0.12)), 0.72, 0.76)
    color = s.mix(s.mul(scar, 0.65), color, (0.46, 0.26, 0.095))
    color = s.mix(s.attr("deep"), color, (0.30, 0.105, 0.018))
    s.set(
        Base_Color=color,
        Roughness=s.add(s.step(broad, 0.3, 0.7, 0.33, 0.45), s.mul(scar, 0.3)),
        Specular_IOR_Level=0.45,
        Coat_Weight=0.18,
        Coat_Roughness=0.22,
        Normal=s.bump(s.add(s.mul(dimple, -1.0), s.mul(s.noise(22, 3), 0.35)), 0.5, 0.005),
    )
    s.scatter(0.35, (1.0, 0.36, 0.05), 0.022)
    return s.mat


def _basis(axis):
    axis = axis / np.linalg.norm(axis)
    side = np.cross(axis, [0, 0, 1.0])
    side /= np.linalg.norm(side)
    return side, np.cross(axis, side), axis


def _navel(v, seed):
    """Height to add around the navel, how deep the fold is and how pale the rind. Distances in units on the rind."""
    side, up, axis = _basis(NAVEL)
    away = np.arccos(np.clip(v @ axis, -1, 1)) * RADIUS
    turn = np.arctan2(v @ up, v @ side)
    ring = np.stack([np.cos(turn), np.sin(turn), turn * 0 + seed], 1)
    edge = 0.043 * (1 + 0.24 * k.fbm(ring * 1.1, 2, seed=seed) + 0.10 * np.cos(5 * turn + 1))
    folds = 0.5 + 0.5 * np.cos(7 * turn + 2.2 * k.fbm(ring * 1.6, 2, seed=seed + 1))
    lip = 0.013 * np.exp(-(((away - 1.45 * edge) / 0.024) ** 2)) * (0.75 + 0.45 * folds)
    hole = -0.045 * k.smoothstep(1.12, 0.62, away / edge)
    # The second little fruit that a navel is, closed inside the first one.
    bud = 0.034 * np.sqrt(np.maximum(1 - (away / (0.62 * edge)) ** 2, 0)) * (0.8 + 0.25 * folds)
    pucker = -0.006 * folds * np.exp(-(((away - 1.9 * edge) / 0.045) ** 2))
    deep = k.smoothstep(1.05, 0.85, away / edge) * k.smoothstep(0.42, 0.66, away / edge)
    return lip + hole + bud + pucker, deep, np.exp(-((away / 0.085) ** 2))


def build(collection, seed=6):
    root = k.empty(collection, "orange")
    v, faces = k.cube_sphere(190)
    # Never a perfect ball: a little flat at the poles, soft shoulders where the segments push.
    _, _, axis = _basis(NAVEL)
    along = v @ axis
    shape = 1 - 0.045 * along**2 + 0.035 * k.fbm(v * 1.3 + seed, 3, seed=seed) + 0.006 * k.fbm(v * 7, 3, seed=seed + 3)
    rise, deep, pale = _navel(v, seed)
    P = v * (RADIUS * shape + rise)[:, None]
    P[:, 2] -= P[:, 2].min() + 0.003
    k.mesh_object(collection, "orange.body", P, faces, _rind(), {"deep": deep, "pale": pale}, parent=root)
    return root
