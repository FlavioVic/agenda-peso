"""Surfaces shared by every object. Nothing here is uniform: roughness and tone always drift.

Each function returns a new material. Texture sizes are in centimetres of object space, so keep
objects modelled at real size (1 unit = 10 cm) and unscaled.
"""

import bpy

from .camera import CM


class Surface:
    """A Principled material with a few shortcuts to feed it procedural detail."""

    def __init__(self, name: str, color, roughness: float, **inputs):
        self.material = bpy.data.materials.new(name)
        tree = self.material.node_tree
        self.nodes, self.links = tree.nodes, tree.links
        self.shader = self.nodes["Principled BSDF"]
        self.set("Base Color", (*color, 1))
        self.set("Roughness", roughness)
        for key, value in inputs.items():
            self.set(key.replace("_", " "), value)
        self._space = self.nodes.new("ShaderNodeTexCoord").outputs["Object"]

    def set(self, name: str, value) -> None:
        self.shader.inputs[name].default_value = value

    def feed(self, name: str, socket) -> None:
        self.links.new(socket, self.shader.inputs[name])

    def noise(self, size_cm: float, detail=5.0, stretch=(1, 1, 1), distortion=0.0, seed=0.0):
        """Noise whose shapes are about `size_cm` wide; `stretch` lengthens them along an axis."""
        fit = self.nodes.new("ShaderNodeMapping")
        fit.inputs["Scale"].default_value = tuple(1 / (size_cm * CM * s) for s in stretch)
        fit.inputs["Location"].default_value = (seed * 3.7, seed * 1.3, seed * 2.1)
        self.links.new(self._space, fit.inputs["Vector"])
        node = self.nodes.new("ShaderNodeTexNoise")
        node.inputs["Scale"].default_value = 1
        node.inputs["Detail"].default_value = detail
        node.inputs["Distortion"].default_value = distortion
        self.links.new(fit.outputs["Vector"], node.inputs["Vector"])
        return node.outputs["Fac"]

    def remap(self, socket, low: float, high: float, start=0.3, end=0.7):
        node = self.nodes.new("ShaderNodeMapRange")
        node.interpolation_type = "SMOOTHSTEP"
        for key, value in (("From Min", start), ("From Max", end), ("To Min", low), ("To Max", high)):
            node.inputs[key].default_value = value
        self.links.new(socket, node.inputs["Value"])
        return node.outputs["Result"]

    def mix(self, factor, a, b):
        """Blend two colours, or two colour sockets."""
        node = self.nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        self.links.new(factor, node.inputs["Factor"])
        for name, value in (("A", a), ("B", b)):
            socket = next(s for s in node.inputs if s.name == name and s.type == "RGBA")
            if hasattr(value, "links"):
                self.links.new(value, socket)
            else:
                socket.default_value = (*value, 1)
        return next(s for s in node.outputs if s.type == "RGBA")

    def edges(self, width_cm=0.08):
        """1 on worn convex edges, 0 elsewhere."""
        bevel = self.nodes.new("ShaderNodeBevel")
        bevel.samples = 4
        bevel.inputs["Radius"].default_value = width_cm * CM
        flat = self.nodes.new("ShaderNodeNewGeometry")
        dot = self.nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        self.links.new(bevel.outputs["Normal"], dot.inputs[0])
        self.links.new(flat.outputs["Normal"], dot.inputs[1])
        return self.remap(dot.outputs["Value"], 1, 0, 0.90, 0.995)

    def bump(self, height, depth_cm: float, strength=1.0) -> None:
        """Relief stacks: each call adds to the normal left by the one before."""
        node = self.nodes.new("ShaderNodeBump")
        node.inputs["Distance"].default_value = depth_cm * CM
        node.inputs["Strength"].default_value = strength
        self.links.new(height, node.inputs["Height"])
        previous = self.shader.inputs["Normal"]
        if previous.links:
            self.links.new(previous.links[0].from_socket, node.inputs["Normal"])
        self.links.new(node.outputs["Normal"], previous)


def brass(worn: float = 0.5, name="brass"):
    """Handled brass: brown film in the quiet areas, bright where fingers and shelves rub it."""
    s = Surface(name, (0.60, 0.40, 0.17), 0.3, Metallic=1.0)
    film = s.remap(s.noise(2.6, 7, distortion=0.6), 0, 1, 0.38, 0.66)
    aged = s.mix(film, (0.62, 0.43, 0.20), (0.36, 0.235, 0.105))
    rubbed = s.edges(0.10)
    s.feed("Base Color", s.mix(rubbed, aged, (0.80, 0.60, 0.32)))
    s.feed("Roughness", s.remap(s.noise(1.1, 8, seed=2), 0.20 + 0.06 * worn, 0.36 + 0.16 * worn))
    s.bump(s.noise(0.05, 3, (1, 1, 14), seed=5), 0.0010 * worn)
    s.bump(s.noise(0.9, 4, seed=8), 0.004 * worn)
    return s.material


def brushed_metal(color=(0.56, 0.55, 0.53), along="X", name="brushed-metal"):
    """Steel with a grain, for cutlery, springs and scale plates."""
    s = Surface(name, color, 0.32, Metallic=1.0)
    stretch = {"X": (40, 1, 1), "Y": (1, 40, 1), "Z": (1, 1, 40)}[along]
    s.feed("Roughness", s.remap(s.noise(0.05, 4, stretch), 0.24, 0.44))
    s.bump(s.noise(0.04, 3, stretch, seed=3), 0.0012)
    s.bump(s.noise(2.0, 3, seed=6), 0.003)
    return s.material


def enamel(color=(0.020, 0.030, 0.028), name="enamel"):
    """Baked enamel over steel: deep, glossy, orange-peel ripple, worn thin at the rims."""
    s = Surface(name, color, 0.24, Coat_Weight=0.6, Coat_Roughness=0.08)
    light = tuple(min(1, c * 1.5 + 0.004) for c in color)
    s.feed("Base Color", s.mix(s.remap(s.noise(3.5, 6), 0, 1), color, light))
    s.feed("Roughness", s.remap(s.noise(1.4, 7, seed=4), 0.18, 0.42))
    s.bump(s.noise(0.35, 2, seed=1), 0.0016)
    return s.material


def ceramic(color=(0.70, 0.67, 0.61), speckled=False, name="ceramic"):
    """Stoneware glaze; `speckled` lets iron dots show through."""
    s = Surface(name, color, 0.3, Coat_Weight=0.35, Coat_Roughness=0.12, Subsurface_Weight=0.04, Subsurface_Scale=0.02)
    s.set("Subsurface Radius", (1, 0.8, 0.6))
    warm = tuple(c * k for c, k in zip(color, (0.90, 0.85, 0.77)))
    tone = s.mix(s.remap(s.noise(5, 5), 0, 1), color, warm)
    if speckled:
        tone = s.mix(s.remap(s.noise(0.09, 1, seed=9), 0, 0.8, 0.70, 0.76), tone, (0.12, 0.08, 0.05))
    s.feed("Base Color", tone)
    s.feed("Roughness", s.remap(s.noise(1.8, 6, seed=3), 0.22, 0.42))
    s.bump(s.noise(0.8, 3, seed=7), 0.004)
    return s.material


def glass(tint=(1, 1, 1), roughness=0.0, name="glass"):
    s = Surface(name, tint, roughness, Transmission_Weight=1.0, IOR=1.48)
    s.bump(s.noise(1.6, 2), 0.004)
    return s.material


def amber_glass(name="amber-glass"):
    return glass((0.72, 0.27, 0.05), 0.02, name)


def water(name="water"):
    s = Surface(name, (0.97, 0.99, 1.0), 0.0, Transmission_Weight=1.0, IOR=1.333)
    s.bump(s.noise(1.8, 1), 0.006)
    return s.material


def paper(color=(0.71, 0.68, 0.61), name="paper"):
    """Uncoated sheet: fibres, slight yellowing, a little light through it."""
    s = Surface(name, color, 0.9, Subsurface_Weight=0.08, Subsurface_Scale=0.01)
    yellow = tuple(c * k for c, k in zip(color, (0.97, 0.91, 0.80)))
    s.feed("Base Color", s.mix(s.remap(s.noise(4, 7), 0, 1), color, yellow))
    s.bump(s.noise(0.045, 5), 0.0022)
    s.bump(s.noise(1.6, 4, seed=4), 0.010)
    return s.material


def wood(light=(0.30, 0.17, 0.075), dark=(0.13, 0.065, 0.028), along="X", name="wood"):
    """Boxwood or beech, oiled by the hand."""
    s = Surface(name, light, 0.5)
    stretch = {"X": (16, 1, 1), "Y": (1, 16, 1), "Z": (1, 1, 16)}[along]
    fibre = s.noise(0.28, 8, stretch, 1.2)
    s.feed("Base Color", s.mix(s.remap(fibre, 0, 1, 0.34, 0.68), light, dark))
    s.feed("Roughness", s.remap(s.noise(1.5, 6, seed=2), 0.36, 0.62))
    s.bump(s.noise(0.05, 4, stretch, seed=5), 0.003)
    return s.material


def cloth(color=(0.42, 0.40, 0.36), thread_cm=0.055, name="cloth"):
    """Washed linen: two crossed waves of thread, each one uneven."""
    s = Surface(name, color, 0.95, Sheen_Weight=0.25, Sheen_Roughness=0.5)
    threads = []
    for axis in "XY":
        wave = s.nodes.new("ShaderNodeTexWave")
        wave.bands_direction = axis
        wave.inputs["Scale"].default_value = 0.314 / (thread_cm * CM)
        wave.inputs["Distortion"].default_value = 1.4
        wave.inputs["Detail"].default_value = 3
        wave.inputs["Detail Scale"].default_value = 1.4
        s.links.new(s._space, wave.inputs["Vector"])
        threads.append(wave.outputs["Fac"])
    weave = s.nodes.new("ShaderNodeMath")
    for index, thread in enumerate(threads):
        s.links.new(thread, weave.inputs[index])
    s.feed("Base Color", s.mix(s.remap(s.noise(2.5, 6), 0, 1), color, tuple(c * 0.82 for c in color)))
    s.bump(weave.outputs[0], 0.012, 0.6)
    return s.material


def plastic(color, roughness=0.35, name="plastic"):
    s = Surface(name, color, roughness, Coat_Weight=0.1)
    s.feed("Roughness", s.remap(s.noise(1.2, 7), roughness * 0.75, min(1, roughness * 1.4)))
    s.bump(s.noise(0.06, 3), 0.0008)
    return s.material


def rubber(color=(0.018, 0.018, 0.019), name="rubber"):
    s = Surface(name, color, 0.6)
    s.feed("Roughness", s.remap(s.noise(1.5, 7), 0.45, 0.78))
    s.bump(s.noise(0.05, 4), 0.0015)
    return s.material


def flesh(color, second=None, roughness=0.45, depth_cm=0.25, patch_cm=1.2, name="flesh"):
    """Base for fruit, dough and other food that lets light in."""
    s = Surface(name, color, roughness, Subsurface_Weight=0.35, Subsurface_Scale=depth_cm * CM)
    s.set("Subsurface Radius", (1.0, 0.45, 0.2))
    s.feed("Base Color", s.mix(s.remap(s.noise(patch_cm, 7), 0, 1), color, second or tuple(c * 0.8 for c in color)))
    s.feed("Roughness", s.remap(s.noise(patch_cm * 0.6, 6, seed=3), roughness * 0.75, min(1, roughness * 1.35)))
    return s.material
