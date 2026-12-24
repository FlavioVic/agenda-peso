"""Operations on whole meshes, whatever they were made from."""

import math

import bmesh
import bpy
import numpy as np


def from_data(name, verts, faces, smooth_angle=40):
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


def moulded(mesh, voxel, rounds=8):
    """Melts parts that cross each other into one skin, with a soft fillet where they meet."""
    holder = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(holder)
    melt = holder.modifiers.new("melt", "REMESH")
    melt.mode, melt.voxel_size = "VOXEL", voxel
    even = holder.modifiers.new("even", "SMOOTH")
    even.factor, even.iterations = 0.5, rounds
    evaluated = holder.evaluated_get(bpy.context.evaluated_depsgraph_get())
    skin = bpy.data.meshes.new_from_object(evaluated)
    skin.name = mesh.name
    bpy.data.objects.remove(holder)
    bpy.data.meshes.remove(mesh)
    skin.materials.clear()
    return smooth(skin, 180)
