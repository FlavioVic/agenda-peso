"""The slab everything rests on. Its edge never enters the picture."""

import bpy

from . import stone
from .camera import CM

VIEW_CENTER_CM = (-5, -8)


def _image(nodes, path, data: bool):
    node = nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(str(path), check_existing=True)
    node.image.colorspace_settings.name = "Non-Color"
    node.interpolation = "Cubic"
    node.extension = "MIRROR"
    node.label = "data" if data else "color"
    return node


def material():
    files = stone.maps()
    mat = bpy.data.materials.new("soapstone")
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes["Principled BSDF"]
    place = nodes.new("ShaderNodeTexCoord")
    fit = nodes.new("ShaderNodeMapping")
    fit.inputs["Location"].default_value = (0.5, 0.5, 0)
    fit.inputs["Scale"].default_value = (1 / (stone.SIZE_CM * CM),) * 3
    links.new(place.outputs["Object"], fit.inputs["Vector"])
    color, rough, relief = (_image(nodes, files[k], k != "color") for k in ("color", "rough", "relief"))
    for node in (color, rough, relief):
        links.new(fit.outputs["Vector"], node.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1
    bump.inputs["Distance"].default_value = 0.1 * CM
    links.new(relief.outputs["Color"], bump.inputs["Height"])
    links.new(color.outputs["Color"], shader.inputs["Base Color"])
    links.new(rough.outputs["Color"], shader.inputs["Roughness"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    shader.inputs["Specular IOR Level"].default_value = 0.35
    return mat


def build(collection):
    half = 140 * CM
    mesh = bpy.data.meshes.new("table")
    mesh.from_pydata([(-half, -half, 0), (half, -half, 0), (half, half, 0), (-half, half, 0)], [], [(0, 1, 2, 3)])
    table = bpy.data.objects.new("table", mesh)
    table.location = (VIEW_CENTER_CM[0] * CM, VIEW_CENTER_CM[1] * CM, 0)
    mesh.materials.append(material())
    collection.objects.link(table)
    return table
