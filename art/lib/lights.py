"""Light of the hour, read from `light.json`. Nothing else in the project knows a sun angle.

Each pass sees one light at a time. A perfect white facing the main light renders as 1.0, so the
browser can grade every hour from the same neutral files.
"""

import json
import math
from pathlib import Path

import bpy
from mathutils import Vector

from .camera import CM

LIGHT = json.loads((Path(__file__).parents[1] / "light.json").read_text())
HOURS = [row["minutes"] for row in LIGHT["sun"]]
LAMP = "lamp"


def entry(when: int | str) -> dict:
    """The row for an hour of the day in minutes, or the lamp once it is dark."""
    if when == LAMP or int(when) >= LIGHT["lamp"]["fromMinutes"]:
        return LIGHT["lamp"]
    return min(LIGHT["sun"], key=lambda row: abs(row["minutes"] - int(when)))


def direction(row: dict) -> Vector:
    azimuth, elevation = math.radians(row["azimuth"]), math.radians(row["elevation"])
    return Vector(
        (math.cos(azimuth) * math.cos(elevation), math.sin(azimuth) * math.cos(elevation), math.sin(elevation))
    )


def _light(scene, name: str, kind: str, **settings):
    data = bpy.data.lights.new(name, kind)
    for key, value in settings.items():
        setattr(data, key, value)
    obj = bpy.data.objects.new(name, data)
    obj.rotation_mode = "QUATERNION"
    scene.collection.objects.link(obj)
    return obj


def _aim(obj, target: Vector) -> None:
    obj.rotation_quaternion = (Vector(obj.location) - target).to_track_quat("Z", "Y")


def _window(scene) -> list:
    """Six panes on the far wall: the soft light of the shade and the reflection seen in metal."""
    panes = []
    for column in range(2):
        for line in range(3):
            pane = _light(scene, f"pane-{column}{line}", "AREA", shape="RECTANGLE", energy=150)
            pane.data.size, pane.data.size_y = 58 * CM, 33 * CM
            pane.location = ((column - 0.5) * 64 * CM + 1.2, 130 * CM, (50 + line * 38) * CM)
            pane.rotation_quaternion = Vector((0, 1, 0.12)).to_track_quat("Z", "Y")
            panes.append(pane)
    return panes


def _room(scene):
    """A dim room that is brighter on one side: what a polished surface has to reflect."""
    world = bpy.data.worlds.new("room")
    scene.world = world
    nodes, links = world.node_tree.nodes, world.node_tree.links
    background = nodes["Background"]
    geometry = nodes.new("ShaderNodeNewGeometry")
    side = nodes.new("ShaderNodeVectorMath")
    side.operation = "DOT_PRODUCT"
    side.name = "side"
    ramp = nodes.new("ShaderNodeMapRange")
    ramp.name = "ramp"
    ramp.interpolation_type = "SMOOTHERSTEP"
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = -0.5, 0.9
    links.new(geometry.outputs["Incoming"], side.inputs[0])
    links.new(side.outputs["Value"], ramp.inputs["Value"])
    links.new(ramp.outputs["Result"], background.inputs["Strength"])
    return world


def install(scene) -> None:
    _window(scene)
    _light(scene, "sun", "SUN", energy=math.pi, angle=math.radians(1.3))
    lamp = LIGHT["lamp"]
    spot = _light(scene, "lamp", "SPOT", energy=95, spot_size=math.radians(118), spot_blend=0.9)
    spot.data.shadow_soft_size = 2.6 * CM
    spot.location = Vector(lamp["positionCm"]) * CM
    _aim(spot, Vector((*lamp["pool"]["centerCm"], 0)) * CM)
    _light(scene, "flame", "POINT", energy=2.2, shadow_soft_size=0.35 * CM)
    _room(scene)


def place_flame(scene, position_cm) -> None:
    scene.objects["flame"].location = Vector(position_cm) * CM


def _set_room(scene, towards: Vector, dark: float, bright: float) -> None:
    nodes = scene.world.node_tree.nodes
    nodes["side"].inputs[1].default_value = towards
    nodes["ramp"].inputs["To Min"].default_value = dark
    nodes["ramp"].inputs["To Max"].default_value = bright


def use(scene, layer: str) -> None:
    """Leave on only the light of one layer: `amb`, `key-<minutes>`, `key-lamp` or `glow`."""
    kind, _, when = layer.partition("-")
    objects = scene.objects
    for obj in objects:
        if obj.type == "LIGHT":
            obj.hide_render = True
    if kind == "amb":
        for obj in objects:
            if obj.name.startswith("pane-"):
                obj.hide_render = False
        _set_room(scene, Vector((0, 0.82, 0.57)), 0.05, 0.17)
    elif kind == "glow":
        objects["flame"].hide_render = False
        _set_room(scene, Vector((0, 0, 1)), 0, 0)
    elif when == LAMP:
        objects["lamp"].hide_render = False
        _set_room(scene, Vector((-0.6, -0.5, 0.6)), 0.005, 0.06)
    else:
        row = entry(when)
        objects["sun"].hide_render = False
        towards = direction(row)
        objects["sun"].rotation_quaternion = towards.to_track_quat("Z", "Y")
        across = Vector((-towards.x, -towards.y, 0.55)).normalized()
        _set_room(scene, across, 0.006, 0.10)
