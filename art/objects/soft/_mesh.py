"""Meshes from numpy arrays."""

import math

import bpy
import numpy as np

from ._noise import TAU


def mesh_object(collection, name, verts, faces, material=None, attrs=None, smooth=True, parent=None):
    """`attrs`: name -> (n,) floats or (n, 3) colors, per vertex."""
    verts = np.asarray(verts, np.float32)
    faces = np.asarray(faces, np.int32)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    k = faces.shape[1]
    me.loops.add(faces.size)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", np.arange(0, faces.size, k, dtype=np.int32))
    if smooth:
        me.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    me.update(calc_edges=True)
    me.validate()
    for key, value in (attrs or {}).items():
        value = np.asarray(value, np.float32)
        if value.ndim == 1:
            me.attributes.new(key, "FLOAT", "POINT").data.foreach_set("value", value)
        else:
            rgba = np.ones((len(value), 4), np.float32)
            rgba[:, :3] = value
            me.attributes.new(key, "FLOAT_COLOR", "POINT").data.foreach_set("color", rgba.ravel())
    if material:
        me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def grid_faces(nu, nv, close_u=False, close_v=False, flip=False):
    u = np.arange(nu if close_u else nu - 1)
    v = np.arange(nv if close_v else nv - 1)
    u, v = np.meshgrid(u, v, indexing="ij")
    u, v = u.ravel(), v.ravel()
    u2, v2 = (u + 1) % nu, (v + 1) % nv
    f = np.stack([u * nv + v, u2 * nv + v, u2 * nv + v2, u * nv + v2], 1)
    return f[:, ::-1] if flip else f


def cube_sphere(n):
    """Unit sphere from a cube grid, so there is no pole to pinch. Returns verts and quads."""
    t = np.tan(np.linspace(-math.pi / 4, math.pi / 4, n + 1))
    a, b = np.meshgrid(t, t, indexing="ij")
    a, b = a.ravel(), b.ravel()
    one = np.ones_like(a)
    sides = [(one, a, b), (-one, b, a), (b, one, a), (a, -one, b), (a, b, one), (b, a, -one)]
    verts = np.concatenate([np.stack(s, 1) for s in sides])
    faces = np.concatenate([grid_faces(n + 1, n + 1) + i * (n + 1) ** 2 for i in range(6)])
    key = np.round(verts * 1e5).astype(np.int64)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    verts = verts[first]
    return verts / np.linalg.norm(verts, axis=1, keepdims=True), inverse.ravel()[faces]


def tube(path, radius, sides=12, caps=True):
    """Swept tube along (n, 3) `path` with per-point `radius`. Returns verts, quads."""
    path = np.asarray(path, float)
    radius = np.broadcast_to(np.asarray(radius, float), (len(path),))
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-12
    up = np.array([0, 0, 1.0]) if abs(tan[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    side = np.zeros_like(path)
    s = np.cross(tan[0], up)
    for i in range(len(path)):
        s = s - tan[i] * (s @ tan[i])
        s /= np.linalg.norm(s) + 1e-12
        side[i] = s
    bi = np.cross(tan, side)
    if caps:
        path = np.concatenate([path[:1], path, path[-1:]])
        side = np.concatenate([side[:1], side, side[-1:]])
        bi = np.concatenate([bi[:1], bi, bi[-1:]])
        radius = np.concatenate([[1e-5], radius, [1e-5]])
    a = np.linspace(0, TAU, sides, endpoint=False)
    v = path[:, None] + radius[:, None, None] * (
        np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * bi[:, None]
    )
    return v.reshape(-1, 3), grid_faces(len(path), sides, close_v=True)


def join(parts):
    """Merge (verts, faces) pairs that share the same face size."""
    vs, fs, n = [], [], 0
    for v, f in parts:
        vs.append(v)
        fs.append(np.asarray(f) + n)
        n += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def empty(collection, name, parent=None):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.1
    collection.objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def set_uv(ob, uv):
    """Per vertex (n, 2) coordinates, 0 to 1."""
    me = ob.data
    index = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", index)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32)[index].ravel())
