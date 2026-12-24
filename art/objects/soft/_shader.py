"""Shader graphs written as expressions."""

import bpy
import numpy as np


def picture(name, gray):
    """A data image from an array: rows from the top, 0 to 1."""
    rows, columns = gray.shape
    image = bpy.data.images.new(name, columns, rows, is_data=True, float_buffer=False)
    rgba = np.ones((rows, columns, 4), np.float32)
    rgba[..., :3] = gray[::-1, :, None]
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    return image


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
        n = self.node(
            "TexNoise",
            {
                "Vector": vector or self.coord,
                "Scale": scale,
                "Detail": detail,
                "Roughness": rough,
                "Distortion": distortion,
            },
        )
        return n.outputs[1 if color else 0]

    def voronoi(self, scale, vector=None, feature="F1", randomness=1.0, out="Distance"):
        n = self.node("TexVoronoi", feature=feature)
        self.plug(n.inputs["Vector"], vector or self.coord)
        self.plug(n.inputs["Scale"], scale)
        self.plug(n.inputs["Randomness"], randomness)
        return n.outputs[out]

    def stretch(self, scale, vector=None, offset=(0, 0, 0), rotation=(0, 0, 0)):
        return self.node(
            "Mapping", {"Vector": vector or self.coord, "Scale": scale, "Location": offset, "Rotation": rotation}
        ).outputs[0]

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

    def soften_shadow(self, share):
        """Let `share` of the light through for shadow rays only: thin or milky things do not cast black. Finishes the shader."""
        surface = self.output.inputs[0].links[0].from_socket
        through = self.mul(self.node("LightPath").outputs["Is Shadow Ray"], share)
        clear = self.node("BsdfTransparent").outputs[0]
        self.plug(self.output.inputs[0], self.node("MixShader", {0: through, 1: surface, 2: clear}).outputs[0])
        return self.mat
