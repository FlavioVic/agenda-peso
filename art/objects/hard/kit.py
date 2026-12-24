"""Mesh building blocks shared by the hard objects.

Objects are modelled in centimetres. `Assembly` converts to scene units once, in a
hidden "body" empty, so the root it returns has scale 1 and can be placed freely.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from lib.camera import CM

from .outline import TAU, circle
from .wear import mark_wear


class Assembly:
    """A root empty at the point that touches the table, with parts parented under it."""

    def __init__(self, collection, name):
        self.collection = collection
        self.name = name
        self.root = bpy.data.objects.new(name, None)
        self.root.empty_display_size = CM
        self.body = bpy.data.objects.new(f"{name}.body", None)
        self.body.scale = (CM, CM, CM)
        self.body.parent = self.root
        collection.objects.link(self.root)
        collection.objects.link(self.body)

    def add(self, name, mesh, material=None, at=(0, 0, 0), turn=(0, 0, 0), parent=None, matrix=None):
        part = bpy.data.objects.new(f"{self.name}.{name}", mesh)
        self.collection.objects.link(part)
        part.parent = parent or self.body
        part.matrix_local = matrix if matrix is not None else pose(at, turn)
        if material is not None and not mesh.materials:
            mesh.materials.append(material)
        return part

    def group(self, name, at=(0, 0, 0), turn=(0, 0, 0), parent=None):
        empty = bpy.data.objects.new(f"{self.name}.{name}", None)
        self.collection.objects.link(empty)
        empty.parent = parent or self.body
        empty.matrix_local = pose(at, turn)
        return empty

    def settle(self):
        """Lets the finished piece down until its lowest point touches the table."""
        lowest = min(
            float((np.array([v.co for v in part.data.vertices]) @ np.array(world)[2, :3] + world[2][3]).min())
            for part, world in ((o, self._matrix(o)) for o in self.root.children_recursive if o.type == "MESH")
        )
        self.body.location.z -= lowest * CM
        return self.root

    def _matrix(self, part):
        """Pose inside the body, in centimetres, without waiting for a scene update."""
        world = Matrix.Identity(4)
        while part is not self.body:
            world = part.matrix_basis @ world
            part = part.parent
        return world


def pose(at=(0, 0, 0), turn=(0, 0, 0)):
    """Location in centimetres and rotation in degrees."""
    return Matrix.Translation(at) @ Euler([math.radians(a) for a in turn]).to_matrix().to_4x4()


def _mesh(name, verts, faces, smooth_angle=40):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    smooth(mesh, smooth_angle)
    return mesh


def smooth(mesh, angle=40):
    mesh.shade_smooth()
    if angle < 180:
        mesh.set_sharp_from_angle(angle=math.radians(angle))
    return mesh


def _grid_faces(rows, columns, wrap_rows, wrap_columns):
    """Quads of a rows x columns grid, flattened row by row."""
    r = np.arange(rows if wrap_rows else rows - 1)
    c = np.arange(columns if wrap_columns else columns - 1)
    rr, cc = np.meshgrid(r, c, indexing="ij")
    r2, c2 = (rr + 1) % rows, (cc + 1) % columns
    quads = np.stack([rr * columns + cc, r2 * columns + cc, r2 * columns + c2, rr * columns + c2], axis=-1)
    return quads.reshape(-1, 4).tolist()


def lathe(name, profile, segments=192, wear=True, warp=None):
    """Revolves (radius, z) around Z. A point on the axis becomes a single vertex fan.

    `warp(angle, z)` returns a radius factor: hand-thrown pieces, flutes, knurling.
    """
    profile = [(max(0.0, r), z) for r, z in profile]
    verts, faces, rows = [], [], []
    for r, z in profile:
        if r < 1e-6:
            rows.append([len(verts)])
            verts.append((0, 0, z))
            continue
        rows.append(range(len(verts), len(verts) + segments))
        for i in range(segments):
            a = TAU * i / segments
            k = r * (warp(a, z) if warp else 1)
            verts.append((k * math.cos(a), k * math.sin(a), z))
    for low, high in zip(rows, rows[1:]):
        for i in range(segments):
            j = (i + 1) % segments
            if len(low) == 1 and len(high) == 1:
                break
            if len(low) == 1:
                faces.append((low[0], high[j], high[i]))
            elif len(high) == 1:
                faces.append((low[i], low[j], high[0]))
            else:
                faces.append((low[i], low[j], high[j], high[i]))
    mesh = _mesh(name, verts, faces)
    if wear:
        mark_wear(mesh)
    return mesh


def loft(name, width, depth, radius, profile, centre=(0, 0), wear=True, corner=14, side=8):
    """Body with a rounded-rectangle plan. `profile` lists (inset, z) from the bottom centre up,
    where the inset shrinks the plan."""
    verts, faces, rings = [], [], []
    for inset, z in profile:
        r = max(radius - inset, radius * 0.12)
        ring = _even_rect(width - 2 * inset, depth - 2 * inset, r, corner, side)
        rings.append((len(verts), len(ring)))
        verts += [(x + centre[0], y + centre[1], z) for x, y in ring]
    n = rings[0][1]
    for (a, _), (b, _) in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            faces.append((a + i, a + j, b + j, b + i))
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple(range(rings[-1][0], rings[-1][0] + n)))
    mesh = _mesh(name, verts, faces)
    if wear:
        mark_wear(mesh)
    return mesh


def _even_rect(width, height, radius, corner, side):
    out = []
    w, h = width / 2 - radius, height / 2 - radius
    centres = [(w, -h, -90), (w, h, 0), (-w, h, 90), (-w, -h, 180)]
    for k, (cx, cy, start) in enumerate(centres):
        for i in range(corner + 1):
            a = math.radians(start + 90 * i / corner)
            out.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
        nx, ny, begin = centres[(k + 1) % 4]
        a = math.radians(begin)
        end = (nx + radius * math.cos(a), ny + radius * math.sin(a))
        last = out[-1]
        for i in range(1, side):
            t = i / side
            out.append((last[0] + (end[0] - last[0]) * t, last[1] + (end[1] - last[1]) * t))
    return out


def tube(name, path, radius, sides=16, closed=False, caps=True, section=None, twist=0.0, up=(0, 0, 1)):
    """Sweeps a round (or custom `section` of (x, y) offsets) along a 3D path.

    `radius` is a number, one number per point, or a function of the position from 0 to 1.
    """
    path = np.asarray(path, float)
    count = len(path)
    tangent = np.gradient(path, axis=0)
    if closed:
        tangent = np.roll(path, -1, axis=0) - np.roll(path, 1, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    normal = np.zeros_like(path)
    seed = np.array(up, float)
    if abs(np.dot(seed, tangent[0])) > 0.95:
        seed = np.array((1.0, 0.0, 0.0)) if abs(tangent[0][0]) < 0.9 else np.array((0.0, 1.0, 0.0))
    normal[0] = seed - tangent[0] * np.dot(seed, tangent[0])
    normal[0] /= np.linalg.norm(normal[0])
    for i in range(1, count):
        n = normal[i - 1] - tangent[i] * np.dot(normal[i - 1], tangent[i])
        normal[i] = n / np.linalg.norm(n)
    side = np.cross(tangent, normal)
    ring = np.array(section if section is not None else circle(1.0, sides), float)
    sides = len(ring)
    s = np.linspace(0, 1, count)
    r = np.array([radius(t) for t in s]) if callable(radius) else np.broadcast_to(np.asarray(radius, float), count)
    angle = twist * s
    x = ring[None, :, 0] * np.cos(angle)[:, None] - ring[None, :, 1] * np.sin(angle)[:, None]
    y = ring[None, :, 0] * np.sin(angle)[:, None] + ring[None, :, 1] * np.cos(angle)[:, None]
    verts = path[:, None, :] + r[:, None, None] * (x[..., None] * side[:, None, :] + y[..., None] * normal[:, None, :])
    verts = verts.reshape(-1, 3)
    faces = _grid_faces(count, sides, closed, True)
    if caps and not closed:
        faces.append(tuple(range(sides)))
        faces.append(tuple(range((count - 1) * sides, count * sides))[::-1])
    mesh = _mesh(name, verts, faces, 50)
    fix_normals(mesh)
    return mesh


def rod(name, path, radius, sides=20, tip_steps=8):
    """A round bar with half-round ends."""
    path = np.asarray(path, float)
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    total = lengths[-1]
    # Extra rings close to both ends, spaced so that the tips come out round.
    ease = radius * (1 - np.cos(np.linspace(0, math.pi / 2, tip_steps, endpoint=False)))
    at = np.concatenate([ease, lengths[(lengths > radius) & (lengths < total - radius)], (total - ease)[::-1]])
    points = np.stack([np.interp(at, lengths, path[:, k]) for k in range(3)], axis=1)
    depth = np.clip(np.minimum(at, total - at) / radius, 0, 1)
    sizes = radius * np.sqrt(np.maximum(1e-4, 1 - (1 - depth) ** 2))
    return smooth(tube(name, points, sizes, sides=sides), 60)


def plate(name, outlines, thickness, bevel=0.05, grid=None, steps=4, wear=True, base=0.0):
    """Flat piece cut from 2D outlines (the first is the edge, the others are holes),
    with rounded edges. It rests on z = `base`. `grid` cuts it in cells of that size,
    needed for bending it later and for wear that stays near the edge."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    bevel = min(bevel, thickness * 0.49)
    curve.extrude = thickness / 2 - bevel
    curve.bevel_depth = bevel
    curve.bevel_resolution = steps
    curve.offset = -bevel
    for outline in outlines:
        line = curve.splines.new("POLY")
        line.points.add(len(outline) - 1)
        for point, (x, y) in zip(line.points, outline):
            point.co = (x, y, 0, 1)
        line.use_cyclic_u = True
    holder = bpy.data.objects.new(name, curve)
    mesh = bpy.data.meshes.new_from_object(holder)
    bpy.data.objects.remove(holder)
    bpy.data.curves.remove(curve)
    mesh.name = name
    mesh.transform(Matrix.Translation((0, 0, thickness / 2 + base)))
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    if grid:
        _cut_grid(bm, grid if isinstance(grid, tuple) else (grid, grid))
    bm.to_mesh(mesh)
    bm.free()
    fix_normals(mesh)
    smooth(mesh, 40)
    if wear:
        mark_wear(mesh)
    return mesh


def _cut_grid(bm, steps):
    for axis, step in enumerate(steps):
        if not step:
            continue
        values = [v.co[axis] for v in bm.verts]
        low, high = min(values), max(values)
        normal = Vector((axis == 0, axis == 1, 0))
        for k in range(1, int((high - low) / step) + 1):
            at = low + k * step
            if at >= high - 1e-4:
                break
            geometry = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geometry, dist=1e-5, plane_co=normal * at, plane_no=normal)


def fix_normals(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()


def bend(mesh, move):
    """Moves every vertex by `move(array of xyz) -> array of xyz`."""
    co = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", co)
    co = np.asarray(move(co.reshape(-1, 3).copy()), float)
    mesh.vertices.foreach_set("co", co.reshape(-1))
    mesh.update()
    return mesh


def weld(mesh, angle=60):
    """Closes the seams left by `join` and points every face outwards."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return smooth(mesh, angle)


def join(name, meshes, matrices=None):
    """One mesh from many, keeping each one's material and attributes."""
    bm = bmesh.new()
    materials = []
    for i, mesh in enumerate(meshes):
        start = len(bm.faces)
        copy = mesh.copy()
        if matrices is not None:
            copy.transform(matrices[i])
        bm.from_mesh(copy)
        bm.faces.ensure_lookup_table()
        slots = list(mesh.materials) or [None]
        for face in bm.faces[start:]:
            m = slots[min(face.material_index, len(slots) - 1)]
            if m not in materials:
                materials.append(m)
            face.material_index = materials.index(m)
        bpy.data.meshes.remove(copy)
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    for m in materials:
        if m is not None:
            out.materials.append(m)
    for mesh in set(meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    return out


def ticks(name, spans, width, z):
    """Printed marks as hairline quads: `spans` is a list of ((x1, y1), (x2, y2)[, width])."""
    verts, faces = [], []
    for span in spans:
        a, b = Vector(span[0]), Vector(span[1])
        w = (span[2] if len(span) > 2 else width) / 2
        side = (b - a).normalized().orthogonal() * w
        k = len(verts)
        verts += [(*(a - side), z), (*(a + side), z), (*(b + side), z), (*(b - side), z)]
        faces.append((k, k + 1, k + 2, k + 3))
    mesh = _mesh(name, verts, faces)
    if mesh.polygons and mesh.polygons[0].normal.z < 0:
        mesh.flip_normals()
    return mesh


def dial_ticks(count, outer, major=5, long=0.5, short=0.28, wide=0.05, thin=0.025, start=0.0, sweep=360.0):
    """Spans for a round dial, clockwise from 12 o'clock plus `start` degrees."""
    spans = []
    full = abs(sweep - 360) < 1e-6
    for i in range(count if full else count + 1):
        a = math.radians(90 - start - sweep * i / count)
        big = i % major == 0
        inner = outer - (long if big else short)
        c, s = math.cos(a), math.sin(a)
        spans.append(((outer * c, outer * s), (inner * c, inner * s), wide if big else thin))
    return spans
