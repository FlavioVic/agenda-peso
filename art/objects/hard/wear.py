"""Where a surface gets rubbed and where it gathers dirt, read from its curvature."""

import numpy as np


def mark_wear(mesh, passes=2):
    """Writes `edge` (convex) and `cavity` (concave) per vertex, for the wear in `finish`.

    The value is curvature, not angle, so it does not depend on how finely the mesh is cut:
    a corner of 1 mm radius reads 1, one of 5 mm reads about 0.2.
    """
    n = len(mesh.vertices)
    co, no = np.empty(n * 3), np.empty(n * 3)
    mesh.vertices.foreach_get("co", co)
    mesh.vertices.foreach_get("normal", no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    edges = np.empty(len(mesh.edges) * 2, np.int64)
    mesh.edges.foreach_get("vertices", edges)
    a, b = edges.reshape(-1, 2).T
    span = co[b] - co[a]
    length = np.maximum(np.linalg.norm(span, axis=1), 1e-9)
    # Bend across each edge, positive when the surface curves away from the normal.
    turn = ((no[b] - no[a]) * span).sum(1) / length
    curve = turn / np.maximum(length, 0.02)
    weight = np.ones(n)
    for end in (a, b):
        np.add.at(weight, end, 1)
    for name, sign in (("edge", 1), ("cavity", -1)):
        value = np.zeros(n)
        for end in (a, b):
            np.maximum.at(value, end, sign * curve)
        value = np.clip(value * 0.1, 0, 1.5)
        for _ in range(passes):
            spread = value.copy()
            np.add.at(spread, a, value[b])
            np.add.at(spread, b, value[a])
            value = spread / weight
        mark(mesh, **{name: np.clip(value, 0, 1)})
    return mesh


def mark(mesh, **layers):
    """Stores one number per vertex under each name, for the finish to read."""
    for name, value in layers.items():
        layer = mesh.attributes.get(name) or mesh.attributes.new(name, "FLOAT", "POINT")
        layer.data.foreach_set("value", np.asarray(value, np.float32))
    return mesh
