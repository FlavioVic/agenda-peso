"""Shared tools for the organic objects: numpy noise, meshes, shader graphs and scattering.

Units: 1 Blender unit = 10 cm, so CM = 0.1.
"""
import math

import bpy
import numpy as np
from scipy.spatial import cKDTree

CM = 0.1
TAU = 2 * math.pi


# ---------------------------------------------------------------- noise

def _hash(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


def perlin(p, seed=0):
    """Gradient noise in about [-1, 1] for an (n, 3) array."""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
                a = (h & 0xFFFF) / 65536 * TAU
                z = ((h >> 16) & 0xFFFF) / 32768 - 1
                r = np.sqrt(np.maximum(0, 1 - z * z))
                g = (r * np.cos(a) * (f[:, 0] - dx) + r * np.sin(a) * (f[:, 1] - dy) + z * (f[:, 2] - dz))
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + w * g
    return out * 1.6


def fbm(p, octaves=4, gain=0.5, lacunarity=2.03, seed=0):
    p = np.asarray(p, np.float64)
    out, amp, total = 0.0, 1.0, 0.0
    for o in range(octaves):
        out = out + amp * perlin(p, seed + o * 17)
        total += amp
        amp *= gain
        p = p * lacunarity + 11.3
    return out / total


def worley(p, cells):
    """Distance to the nearest and second nearest of `cells` ((m, 3) array), and the index of the nearest."""
    d, i = cKDTree(cells).query(p, k=2)
    return d[:, 0], d[:, 1], i[:, 0]


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, x):
    """Monotone-ish smooth interpolation through (x, y) pairs."""
    from scipy.interpolate import PchipInterpolator
    px, py = zip(*points)
    return PchipInterpolator(px, py)(x)


# ---------------------------------------------------------------- meshes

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
    v = path[:, None] + radius[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * bi[:, None])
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


# ---------------------------------------------------------------- shaders

class Shader:
    """Thin wrapper to write node graphs as expressions. Every method returns an output socket."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.bsdf = self.tree.nodes["Principled BSDF"]
        self.output = self.tree.nodes["Material Output"]
        self._coord = None

    def node(self, kind, inputs=None, **props):
        n = self.tree.nodes.new("ShaderNode" + kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.plug(n.inputs[k], v)
        return n

    def plug(self, socket, value):
        if value is None:
            return
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, (tuple, list)) and socket.type == "RGBA" and len(value) == 3:
            socket.default_value = (*value, 1)
        else:
            socket.default_value = value

    def set(self, **inputs):
        for k, v in inputs.items():
            self.plug(self.bsdf.inputs[k.replace("_", " ")], v)
        return self

    @property
    def coord(self):
        if self._coord is None:
            self._coord = self.node("TexCoord").outputs["Object"]
        return self._coord

    def attr(self, name, color=False, instancer=False):
        n = self.node("Attribute", attribute_name=name, attribute_type="INSTANCER" if instancer else "GEOMETRY")
        return n.outputs["Color" if color else "Fac"]

    def random(self):
        return self.attr("tint", instancer=True)

    def noise(self, scale, detail=4, rough=0.5, distortion=0.0, vector=None, color=False):
        n = self.node("TexNoise", {"Vector": vector or self.coord, "Scale": scale, "Detail": detail, "Roughness": rough, "Distortion": distortion})
        return n.outputs[1 if color else 0]

    def voronoi(self, scale, vector=None, feature="F1", randomness=1.0, out="Distance"):
        n = self.node("TexVoronoi", feature=feature)
        self.plug(n.inputs["Vector"], vector or self.coord)
        self.plug(n.inputs["Scale"], scale)
        self.plug(n.inputs["Randomness"], randomness)
        return n.outputs[out]

    def stretch(self, scale, vector=None, offset=(0, 0, 0), rotation=(0, 0, 0)):
        return self.node("Mapping", {"Vector": vector or self.coord, "Scale": scale, "Location": offset, "Rotation": rotation}).outputs[0]

    def warp(self, amount, scale, vector=None):
        vector = vector or self.coord
        n = self.noise(scale, 3, vector=vector, color=True)
        centered = self.node("VectorMath", {0: n, 1: (0.5, 0.5, 0.5)}, operation="SUBTRACT").outputs[0]
        scaled = self.node("VectorMath", {0: centered, "Scale": amount}, operation="SCALE").outputs[0]
        return self.node("VectorMath", {0: vector, 1: scaled}, operation="ADD").outputs[0]

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.node("Math", operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            self.plug(n.inputs[i], v)
        return n.outputs[0]

    def mul(self, a, b):
        return self.math("MULTIPLY", a, b)

    def add(self, a, b):
        return self.math("ADD", a, b)

    def step(self, x, lo, hi, out_lo=0.0, out_hi=1.0):
        """Smooth remap; lo may be greater than hi."""
        n = self.node("MapRange", {0: x, 1: lo, 2: hi, 3: out_lo, 4: out_hi}, interpolation_type="SMOOTHSTEP")
        return n.outputs[0]

    def ramp(self, fac, stops, mode="LINEAR"):
        n = self.node("ValToRGB", {0: fac})
        cr = n.color_ramp
        cr.interpolation = mode
        while len(cr.elements) < len(stops):
            cr.elements.new(0.5)
        for e, (pos, col) in zip(cr.elements, stops):
            e.position = pos
            e.color = (*col, 1) if len(col) == 3 else col
        return n.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        n = self.node("Mix", data_type="RGBA", blend_type=blend, clamp_factor=True)
        self.plug(n.inputs[0], fac)
        self.plug(n.inputs[6], a)
        self.plug(n.inputs[7], b)
        return n.outputs[2]

    def hsv(self, color, h=0.5, s=1.0, v=1.0):
        return self.node("HueSaturation", {"Hue": h, "Saturation": s, "Value": v, "Color": color}).outputs[0]

    def bump(self, height, strength=0.3, distance=0.01, normal=None):
        n = self.node("Bump", {"Height": height, "Strength": strength, "Distance": distance})
        if normal:
            self.plug(n.inputs["Normal"], normal)
        return n.outputs[0]

    def scatter(self, weight, radius, scale):
        """Subsurface: `radius` is the RGB ratio, `scale` the red mean free path in units."""
        return self.set(Subsurface_Weight=weight, Subsurface_Radius=radius, Subsurface_Scale=scale)


# ---------------------------------------------------------------- scattering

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


def instance(collection, name, prototypes, points, eulers, sizes=None, picks=None, tint=None, parent=None, seed=0):
    """Place light copies of `prototypes` (objects) on `points`. Prototypes leave the visible scene."""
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
    me.attributes.new("euler", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", np.asarray(eulers, np.float32).ravel())
    me.attributes.new("size", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", sizes.astype(np.float32).ravel())
    me.attributes.new("pick", "INT", "POINT").data.foreach_set("value", np.asarray(picks, np.int32))
    me.attributes.new("tint", "FLOAT", "POINT").data.foreach_set("value", np.asarray(tint, np.float32))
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

    def height(self, x, y):
        i = np.clip(((np.asarray(x) - self.cx + self.half) / self.cell).astype(int), 0, self.n - 1)
        j = np.clip(((np.asarray(y) - self.cy + self.half) / self.cell).astype(int), 0, self.n - 1)
        return self.h[i, j]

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
