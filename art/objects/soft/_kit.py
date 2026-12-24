"""Shared tools for the organic objects, in one name: noise, meshes, shader graphs and scattering.

Units: 1 Blender unit = 10 cm, so CM = 0.1.
"""

from ._mesh import cube_sphere, empty, grid_faces, join, mesh_object, set_uv, tube
from ._noise import TAU, fbm, perlin, smoothstep, spline, worley
from ._scatter import Pile, basis_euler, instance
from ._shader import Shader, picture

CM = 0.1

__all__ = [
    "CM", "TAU", "Pile", "Shader", "basis_euler", "cube_sphere", "empty", "fbm", "grid_faces", "instance",
    "join", "mesh_object", "perlin", "picture", "set_uv", "smoothstep", "spline", "tube", "worley",
]  # fmt: skip
