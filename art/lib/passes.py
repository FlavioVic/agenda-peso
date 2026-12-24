"""Turns a scene into light layers. One layer is one render, written as half-float EXR.

`amb` the soft light of the room, `key-<minutes>` the sun of that hour without the window,
`key-lamp` the lamp, `glow` a candle, `height` how far each point is above the table.
"""

import fcntl
import os
import time
from contextlib import contextmanager
from pathlib import Path

import bpy

from . import camera, lights, table
from .camera import CM, HEIGHT_MAX_CM

LOCK = "/tmp/render.lock"
SAMPLES = {"final": 24, "preview": 10}


class OutOfTime(Exception):
    """The lock did not come before the deadline."""


@contextmanager
def render_lock(deadline: float | None = None):
    """The same lock as `flock /tmp/render.lock`: one Blender render at a time on this machine."""
    with open(LOCK, "w") as handle:
        if deadline is None:
            fcntl.flock(handle, fcntl.LOCK_EX)
        else:
            while True:
                try:
                    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    if time.time() > deadline:
                        raise OutOfTime from None
                    time.sleep(0.05)
        yield


def new_scene(orientation: str, samples: int = SAMPLES["final"], scale: float = 1.0):
    """Empty table under the camera, lit and ready for objects."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    render, cycles = scene.render, scene.cycles
    render.engine = "CYCLES"
    render.threads_mode, render.threads = "FIXED", 4
    render.use_persistent_data = True
    render.image_settings.file_format = "OPEN_EXR"
    render.image_settings.color_depth = "16"
    render.image_settings.exr_codec = "DWAA" if scale < 1 else "ZIP"
    scene.view_settings.view_transform = "Raw"
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = 0.02
    cycles.use_denoising = True
    cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cycles.denoising_prefilter = "ACCURATE"
    cycles.pixel_filter_type = "BLACKMAN_HARRIS"
    cycles.filter_width = 1.3
    # Light bounced off brass onto the stone reads as a brown stain. Glass fakes its own bright shadow.
    cycles.caustics_reflective, cycles.caustics_refractive = False, False
    cycles.max_bounces, cycles.transparent_max_bounces = 7, 12
    cycles.diffuse_bounces, cycles.glossy_bounces, cycles.transmission_bounces = 2, 4, 7
    cycles.sample_clamp_indirect = 6
    camera.place(scene, orientation)
    render.resolution_percentage = round(scale * 100)
    table.build(scene.collection)
    lights.install(scene)
    return scene


def _height_material():
    mat = bpy.data.materials.get("height") or bpy.data.materials.new("height")
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    where = nodes.new("ShaderNodeNewGeometry")
    split = nodes.new("ShaderNodeSeparateXYZ")
    fit = nodes.new("ShaderNodeMath")
    fit.operation = "DIVIDE"
    fit.use_clamp = True
    fit.inputs[1].default_value = HEIGHT_MAX_CM * CM
    glow = nodes.new("ShaderNodeEmission")
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(where.outputs["Position"], split.inputs[0])
    links.new(split.outputs["Z"], fit.inputs[0])
    links.new(fit.outputs[0], glow.inputs["Color"])
    links.new(glow.outputs[0], out.inputs["Surface"])
    return mat


def render(scene, layer: str, path: str | Path, deadline: float | None = None) -> float:
    """Render one layer and return the seconds it took. The file appears only when complete."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    cycles, view = scene.cycles, scene.view_layers[0]
    samples, denoise = cycles.samples, cycles.use_denoising
    # A flame is a glowing mesh: outside its own layer it would burn into the picture for good.
    for obj in scene.objects:
        if obj.name.endswith(".flame"):
            obj.hide_render = layer != "glow"
    if layer == "height":
        view.material_override = _height_material()
        cycles.samples, cycles.use_denoising = 8, False
        lights._set_room(scene, lights.Vector((0, 0, 1)), 0, 0)
    else:
        view.material_override = None
        lights.use(scene, layer)
    partial = path.with_suffix(f".{os.getpid()}.exr")
    scene.render.filepath = str(partial)
    try:
        with render_lock(deadline):
            start = time.time()
            bpy.ops.render.render(write_still=True)
            seconds = time.time() - start
        partial.replace(path)
    finally:
        view.material_override = None
        cycles.samples, cycles.use_denoising = samples, denoise
    return seconds
