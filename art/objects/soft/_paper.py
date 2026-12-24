"""Uncoated paper, shared by everything that is a sheet."""

import numpy as np

from . import _kit as k

INK = (0.085, 0.09, 0.105)


def stock(name, tone=(0.6, 0.58, 0.535), rough=0.88, fibre=0.10):
    """Shader of a sheet. `ink` darkens and `crease` marks folds, both per vertex and both optional."""
    s = k.Shader(name)
    cloud = s.noise(3.2, 7, 0.62)
    fine = s.noise(95, 5, 0.7)
    low = tuple(c * f for c, f in zip(tone, (0.975, 0.96, 0.925)))
    color = s.mix(s.step(cloud, 0.3, 0.72), tone, low)
    color = s.hsv(color, v=s.step(fine, 0.28, 0.72, 0.95, 1.03))
    fleck = s.step(s.noise(60, 2, 0.5, 0.6, vector=s.stretch((1, 0.25, 1))), 0.72, 0.78)
    color = s.mix(s.mul(fleck, 0.28), color, tuple(c * 0.6 for c in tone))
    worn = s.mul(s.attr("crease"), s.step(fine, 0.25, 0.65, 0.12, 0.5))
    color = s.mix(worn, color, tuple(min(1, c * 1.22) for c in tone))
    color = s.mix(s.attr("ink"), color, INK)
    normal = s.bump(s.add(fine, s.mul(s.noise(9, 4), 0.6)), fibre, 0.005)
    s.set(Base_Color=color, Roughness=rough, Normal=normal, Specular_IOR_Level=0.25)
    return s


def base_color(s):
    return s.bsdf.inputs["Base Color"].links[0].from_socket


def let_light_through(s, glow=0.12, tint=(0.8, 0.74, 0.62)):
    """A sheet lets some light through; a closed solid would not. Finishes the shader."""
    back = s.node("BsdfTranslucent", {"Color": tint}).outputs[0]
    s.plug(s.output.inputs[0], s.node("MixShader", {0: glow, 1: s.bsdf.outputs[0], 2: back}).outputs[0])
    return s.mat


def grid(width, height, nu, nv):
    """Two (nu, nv) maps of x and y over a sheet centred on the origin."""
    x, y = np.meshgrid(np.linspace(-0.5, 0.5, nu) * width, np.linspace(-0.5, 0.5, nv) * height, indexing="ij")
    return x, y


def waves(x, y, scale, seed, octaves=3):
    p = np.stack([x * scale, y * scale, x * 0 + seed * 1.7], -1).reshape(-1, 3)
    return k.fbm(p, octaves, seed=seed).reshape(np.shape(x))


def sheet(collection, name, x, y, z, material, parent, crease=None, ink=None, thick=0.0016):
    zero = np.zeros(x.size)
    attrs = {"crease": zero if crease is None else crease.ravel(), "ink": zero if ink is None else ink.ravel()}
    ob = k.mesh_object(
        collection, name, np.stack([x, y, z], -1).reshape(-1, 3), k.grid_faces(*x.shape), material, attrs, parent=parent
    )
    solid = ob.modifiers.new("thickness", "SOLIDIFY")
    solid.thickness, solid.offset = thick, -1
    return ob
