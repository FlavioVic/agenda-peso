"""Small language to write a shader tree as expressions, with the marks every finish shares."""

import math
import random

import bpy

from lib.camera import CM


class Graph:
    """Thin wrapper to write a node tree as expressions."""

    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.bsdf = self.tree.nodes["Principled BSDF"]
        self.output = self.tree.nodes["Material Output"]
        self._point = None

    def node(self, kind, *values, out=0, **settings):
        made = self.tree.nodes.new(f"ShaderNode{kind}")
        for key, value in settings.items():
            setattr(made, key, value)
        for index, value in enumerate(values):
            if value is not None:
                self.put(made.inputs[index], value)
        return made.outputs[out] if out is not None else made

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        elif isinstance(value, tuple) and len(value) == 3 and socket.type == "RGBA":
            socket.default_value = (*value, 1)
        else:
            socket.default_value = value

    def set(self, **sockets):
        names = {
            "color": "Base Color",
            "rough": "Roughness",
            "metal": "Metallic",
            "normal": "Normal",
            "ior": "IOR",
            "clear": "Transmission Weight",
            "coat": "Coat Weight",
            "coat_rough": "Coat Roughness",
            "coat_normal": "Coat Normal",
            "sss": "Subsurface Weight",
            "sss_scale": "Subsurface Scale",
            "sss_radius": "Subsurface Radius",
            "sheen": "Sheen Weight",
            "sheen_rough": "Sheen Roughness",
            "aniso": "Anisotropic",
            "aniso_turn": "Anisotropic Rotation",
            "tangent": "Tangent",
            "spec": "Specular IOR Level",
            "glow": "Emission Strength",
            "glow_color": "Emission Color",
        }
        for key, value in sockets.items():
            self.put(self.bsdf.inputs[names[key]], value)
        return self

    # --- inputs

    @property
    def point(self):
        """Object coordinates shifted by a per-object random amount, so copies never match."""
        if self._point is None:
            shift = self.math("MULTIPLY", self.node("ObjectInfo", out="Random"), 57.0)
            self._point = self.node(
                "VectorMath", self.node("TexCoord", out="Object"), self.combine(shift, shift, shift)
            )
        return self._point

    @property
    def raw_point(self):
        return self.node("TexCoord", out="Object")

    def attribute(self, name):
        return self.node("Attribute", out="Fac", attribute_name=name)

    def combine(self, x=0.0, y=0.0, z=0.0):
        return self.node("CombineXYZ", x, y, z)

    def separate(self, vector):
        made = self.node("SeparateXYZ", vector, out=None)
        return made.outputs[0], made.outputs[1], made.outputs[2]

    def scaled(self, scale, turn=(0, 0, 0), vector=None):
        made = self.node("Mapping", vector or self.point, out=None)
        made.inputs["Scale"].default_value = scale
        made.inputs["Rotation"].default_value = turn
        return made.outputs[0]

    # --- operations

    def math(self, operation, a, b=None, c=None, clamp=False):
        return self.node("Math", a, b, c, operation=operation, use_clamp=clamp)

    def noise(self, scale, detail=4, rough=0.55, vector=None, warp=0.0):
        made = self.node("TexNoise", vector or self.point, out=None)
        made.inputs["Scale"].default_value = scale
        made.inputs["Detail"].default_value = detail
        made.inputs["Roughness"].default_value = rough
        made.inputs["Distortion"].default_value = warp
        return made.outputs[0]

    def voronoi(self, scale, vector=None, out="Distance", feature="F1"):
        made = self.node("TexVoronoi", vector or self.point, out=None, feature=feature)
        made.inputs["Scale"].default_value = scale
        return made.outputs[out]

    def remap(self, value, low, high, to_low=0.0, to_high=1.0):
        return self.node("MapRange", value, low, high, to_low, to_high, interpolation_type="SMOOTHSTEP")

    def mix(self, factor, a, b):
        made = self.node("Mix", out=None, data_type="RGBA")
        for index, value in ((0, factor), (6, a), (7, b)):
            self.put(made.inputs[index], value)
        return made.outputs[2]

    def blend(self, factor, a, b):
        made = self.node("Mix", out=None, data_type="FLOAT")
        for index, value in ((0, factor), (2, a), (3, b)):
            self.put(made.inputs[index], value)
        return made.outputs[0]

    def bump(self, height, depth, normal=None, strength=1.0):
        """`depth` in centimetres."""
        made = self.node("Bump", out=None)
        made.inputs["Strength"].default_value = strength
        made.inputs["Distance"].default_value = depth * CM
        self.put(made.inputs["Height"], height)
        if normal is not None:
            self.put(made.inputs["Normal"], normal)
        return made.outputs[0]

    # --- recurring marks

    def worn(self, amount=0.5, scale=1.6, name="edge"):
        """Edge mask broken by noise. `amount` 0 keeps only the sharpest corners."""
        ragged = self.noise(scale, 6, 0.65)
        reach = self.math("ADD", self.attribute(name), self.math("MULTIPLY", self.math("SUBTRACT", ragged, 0.5), 1.3))
        return self.remap(reach, 0.75 - amount * 0.7, 1.0 - amount * 0.5)

    def scratches(self, density=0.5, scale=1.0):
        """Hairlines in three directions, from noise stretched almost to a line."""
        total = None
        for turn, stretch in ((0.35, 34), (1.5, 41), (2.45, 29)):
            turned = self.node("VectorRotate", self.point, rotation_type="Z_AXIS", out=None)
            turned.inputs["Angle"].default_value = turn
            bent = self.scaled((stretch * scale, 0.3 * scale, 0.3 * scale), vector=turned.outputs[0])
            lines = self.noise(3.0, 1, 0.3, bent)
            lines = self.remap(lines, 0.78 - density * 0.09, 0.84 - density * 0.09)
            faint = self.noise(0.9, 2, 0.5, self.scaled((1.0, 1.0, 1.0), (turn, turn, 0.0)))
            lines = self.math("MULTIPLY", lines, self.remap(faint, 0.45, 0.72))
            total = lines if total is None else self.math("MAXIMUM", total, lines)
        return total

    def scored(self, seed, count, reach, width=0.02, heading=None, wrap=0.0):
        """`count` separate marks, no two alike: each has its own length, weight and gap.

        Drawn over the plan of the piece, within `reach` (half length, half width) in cm. With
        `wrap`, the radius of a round body along Z, they are drawn on its unrolled side instead.
        `heading` is (degrees, spread); without it they cross in every direction.
        """
        rng = random.Random(seed)
        x, y, z = self.separate(self.raw_point)
        if wrap:
            x, y = z, self.math("MULTIPLY", self.math("ARCTAN2", y, x), wrap)
        crooked = self.math("MULTIPLY", self.math("SUBTRACT", self.noise(0.5, 2), 0.5), 0.30)
        point = self.combine(x, self.math("ADD", y, crooked), 0.0)
        skip = self.remap(self.noise(1.3, 4, 0.65), 0.34, 0.60)
        total = None
        for _ in range(count):
            angle = math.radians(rng.gauss(*heading) if heading else rng.uniform(0, 180))
            length = max(reach) * rng.uniform(0.10, 0.34) * (2.2 if rng.random() < 0.25 else 1)
            start = (rng.uniform(-reach[0], reach[0]), rng.uniform(-reach[1], reach[1]), 0.0)
            along = (math.cos(angle) * length, math.sin(angle) * length, 0.0)
            away = self.node("VectorMath", point, start, operation="SUBTRACT")
            t = self.node("VectorMath", away, tuple(c / length**2 for c in along), out=1, operation="DOT_PRODUCT")
            t = self.math("MULTIPLY", t, 1.0, clamp=True)
            foot = self.node("VectorMath", None, None, None, operation="SCALE", out=None)
            foot.inputs[0].default_value = along
            self.put(foot.inputs["Scale"], t)
            off = self.node("VectorMath", away, foot.outputs[0], operation="SUBTRACT")
            off = self.node("VectorMath", off, out=1, operation="LENGTH")
            thick = width * rng.uniform(0.5, 1.5)
            line = self.remap(off, thick * 0.3, thick, rng.uniform(0.35, 1.0), 0.0)
            # A blade lands hard and lifts slowly.
            line = self.math("MULTIPLY", line, self.remap(t, 0.25, 1.0, 1.0, 0.15))
            total = line if total is None else self.math("MAXIMUM", total, line)
        return self.math("MULTIPLY", total, skip)

    def smudges(self, scale=0.7):
        return self.remap(self.noise(scale, 7, 0.68, warp=0.15), 0.34, 0.70)

    def shadow_through(self, tint, focus=1.0, streaks=0.0):
        """Lets sunlight cross glass: Cycles would otherwise cast an opaque shadow.

        A round glass gathers light in the middle and leaves its sides dark. `focus` above 1
        brightens that middle, and `streaks` breaks it into the lines that thick glass throws.
        """
        path = self.node("LightPath", out="Is Shadow Ray")
        facing = self.node("LayerWeight", 0.5, out="Facing")
        if streaks:
            wave = self.noise(1.0, 3, 0.6, self.scaled((0.7, 0.7, 2.6)))
            facing = self.math("ADD", facing, self.math("MULTIPLY", self.math("SUBTRACT", wave, 0.5), streaks))
        hole = self.node("BsdfTransparent")
        side = self.remap(facing, 0.12, 0.88)
        dim = self.mix(side, tuple(c * focus for c in tint), tuple(c * 0.42 for c in tint))
        self.tree.links.new(dim, hole.node.inputs[0])
        both = self.node("MixShader", path, self.bsdf.outputs[0], hole)
        self.tree.links.new(both, self.output.inputs["Surface"])
        return self


def cached(make):
    """One material per finish and options, shared by every object in the scene."""

    def finish(*args, **options):
        label = ",".join([str(a) for a in args] + [f"{k}={v}" for k, v in sorted(options.items())])
        name = f"hard.{make.__name__}" + (f"({label})" if label else "")
        found = bpy.data.materials.get(name)
        return found or make(Graph(name[:250]), *args, **options).material

    return finish
