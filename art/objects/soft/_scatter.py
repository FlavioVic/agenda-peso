"""Many light copies of a few meshes, and piles where each one rests on what is already there."""

import math

import bpy
import numpy as np


def _instancer_tree():
    name = "soft.instances"
    tree = bpy.data.node_groups.get(name)
    if tree:
        return tree
    tree = bpy.data.node_groups.new(name, "GeometryNodeTree")
    tree.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    tree.interface.new_socket("Prototypes", in_out="INPUT", socket_type="NodeSocketCollection")
    tree.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n, link = tree.nodes, tree.links.new
    gin, gout = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    info = n.new("GeometryNodeCollectionInfo")
    info.inputs["Separate Children"].default_value = True
    info.inputs["Reset Children"].default_value = True
    link(gin.outputs[1], info.inputs["Collection"])
    inst = n.new("GeometryNodeInstanceOnPoints")
    inst.inputs["Pick Instance"].default_value = True

    def named(key, kind):
        a = n.new("GeometryNodeInputNamedAttribute")
        a.data_type = kind
        a.inputs["Name"].default_value = key
        return next(o for o in a.outputs if o.enabled and o.name == "Attribute")

    link(gin.outputs[0], inst.inputs["Points"])
    link(info.outputs[0], inst.inputs["Instance"])
    link(named("pick", "INT"), inst.inputs["Instance Index"])
    euler = n.new("FunctionNodeEulerToRotation")
    link(named("euler", "FLOAT_VECTOR"), euler.inputs[0])
    link(euler.outputs[0], inst.inputs["Rotation"])
    link(named("size", "FLOAT_VECTOR"), inst.inputs["Scale"])
    link(inst.outputs[0], gout.inputs[0])
    return tree


def instance(
    collection, name, prototypes, points, eulers, sizes=None, picks=None, tint=None, extra=None, parent=None, seed=0
):
    """Place light copies of `prototypes` (objects) on `points`. Prototypes leave the visible scene.

    `tint` and whatever is in `extra` (name -> one float per copy) are read in the shader as instancer attributes.
    """
    rng = np.random.default_rng(seed)
    n = len(points)
    sizes = np.ones((n, 3)) if sizes is None else np.asarray(sizes, float)
    if sizes.ndim == 1:
        sizes = np.repeat(sizes[:, None], 3, 1)
    picks = rng.integers(0, len(prototypes), n) if picks is None else picks
    tint = rng.random(n) if tint is None else tint
    library = bpy.data.collections.new(name + ".prototypes")
    # Collection Info sorts children by name.
    for i, ob in enumerate(prototypes):
        ob.name = f"{name}.{i:02d}"
        for c in list(ob.users_collection):
            c.objects.unlink(ob)
        library.objects.link(ob)
    me = bpy.data.meshes.new(name)
    me.vertices.add(n)
    me.vertices.foreach_set("co", np.asarray(points, np.float32).ravel())
    me.attributes.new("euler", "FLOAT_VECTOR", "POINT").data.foreach_set(
        "vector", np.asarray(eulers, np.float32).ravel()
    )
    me.attributes.new("size", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", sizes.astype(np.float32).ravel())
    me.attributes.new("pick", "INT", "POINT").data.foreach_set("value", np.asarray(picks, np.int32))
    for key, value in {"tint": tint, **(extra or {})}.items():
        me.attributes.new(key, "FLOAT", "POINT").data.foreach_set("value", np.asarray(value, np.float32))
    ob = bpy.data.objects.new(name, me)
    collection.objects.link(ob)
    if parent:
        ob.parent = parent
    mod = ob.modifiers.new("instances", "NODES")
    mod.node_group = _instancer_tree()
    key = next(i.identifier for i in mod.node_group.interface.items_tree if i.name == "Prototypes")
    getattr(mod.properties.inputs, key).value = library
    return ob


def basis_euler(x, y, z):
    """XYZ euler angles of rotation matrices whose columns are x, y, z ((n, 3) each)."""
    ey = np.arcsin(np.clip(-x[:, 2], -1, 1))
    ex = np.arctan2(y[:, 2], z[:, 2])
    ez = np.arctan2(x[:, 1], x[:, 0])
    return np.stack([ex, ey, ez], 1)


class Pile:
    """Drops small bodies one by one on a height field, so that each one rests on what is already there.

    Cheaper and steadier than a rigid body simulation, and only the visible top matters from above.
    """

    def __init__(self, center, half, cell, floor):
        """`floor(x, y)` gives the ground height; the map covers a square of side 2*half around center."""
        self.cell, self.half = cell, half
        self.cx, self.cy = center
        self.n = int(2 * half / cell) + 1
        g = np.linspace(-half, half, self.n)
        self.x, self.y = np.meshgrid(g + self.cx, g + self.cy, indexing="ij")
        self.h = floor(self.x, self.y).astype(float)
        self.ground = self.h.copy()

    def cells(self, x, y):
        i = np.clip(((np.asarray(x) - self.cx + self.half) / self.cell).astype(int), 0, self.n - 1)
        j = np.clip(((np.asarray(y) - self.cy + self.half) / self.cell).astype(int), 0, self.n - 1)
        return i, j

    def height(self, x, y):
        return self.h[self.cells(x, y)]

    def drop(self, x, y, yaw, length, width, thick, sink=0.25, max_tilt=0.9, relax=0):
        """Rest an ellipsoid (full sizes) at x, y. Returns centre and orthonormal axes."""
        a, b, c = length / 2, width / 2, thick / 2
        for _ in range(relax):
            e = a * 0.7
            gx = self.height(x + e, y) - self.height(x - e, y)
            gy = self.height(x, y + e) - self.height(x, y - e)
            s = math.hypot(gx, gy) / (2 * e)
            if s < 0.35:
                break
            x, y = x - gx / (2 * e) * a * 0.6, y - gy / (2 * e) * a * 0.6
        r = max(a, b)
        i0, i1 = int((x - r - self.cx + self.half) / self.cell), int((x + r - self.cx + self.half) / self.cell) + 2
        j0, j1 = int((y - r - self.cy + self.half) / self.cell), int((y + r - self.cy + self.half) / self.cell) + 2
        i0, j0 = max(i0, 0), max(j0, 0)
        i1, j1 = min(i1, self.n), min(j1, self.n)
        if i1 - i0 < 2 or j1 - j0 < 2:
            return None
        X, Y, H = self.x[i0:i1, j0:j1] - x, self.y[i0:i1, j0:j1] - y, self.h[i0:i1, j0:j1]
        cs, sn = math.cos(yaw), math.sin(yaw)
        u, v = X * cs + Y * sn, -X * sn + Y * cs
        q = 1 - (u / a) ** 2 - (v / b) ** 2
        m = q > 0
        if m.sum() < 4:
            return None
        hm, um, vm = H[m], u[m], v[m]
        # Tilt from a least squares plane, biased to the highest support points.
        w = 1 + 6 * (hm > np.quantile(hm, 0.6))
        A = np.stack([um, vm, np.ones_like(um)], 1) * w[:, None]
        (gu, gv, _), *_ = np.linalg.lstsq(A.T @ A + 1e-9 * np.eye(3), A.T @ (hm * w), rcond=None)
        gu, gv = np.clip(gu, -max_tilt, max_tilt), np.clip(gv, -max_tilt, max_tilt)
        under = c * np.sqrt(q[m])
        lift = hm - (gu * um + gv * vm) + under
        z = np.quantile(lift, 1 - sink)
        top = z + gu * u + gv * v + c * np.sqrt(np.maximum(q, 0))
        H[m] = np.maximum(H, top)[m]
        ax = np.array([cs, sn, gu])
        ax /= np.linalg.norm(ax)
        n = np.array([-(gu * cs - gv * sn), -(gu * sn + gv * cs), 1.0])
        n /= np.linalg.norm(n)
        ay = np.cross(n, ax)
        ay /= np.linalg.norm(ay)
        return np.array([x, y, z]), ax, ay, np.cross(ax, ay)
