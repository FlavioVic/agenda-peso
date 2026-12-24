"""How a hard object is put together: parts in centimetres under one root."""

import math

import bpy
import numpy as np
from mathutils import Euler, Matrix

from lib.camera import CM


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
