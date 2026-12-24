"""Glass and what light goes into: panes, milk, capsule shells.

Coordinates are object space, in centimetres.
"""

from lib.camera import CM

from .graph import cached


@cached
def glass(g, tint=(1.0, 1.0, 1.0), depth=0.0, rough=0.0, wavy=0.004, shade=(0.93, 0.94, 0.93), focus=1.0, streaks=0.0):
    """Real thickness and IOR. With `depth` (per cm) the colour comes from absorption, so thick
    parts such as the base read darker than the wall."""
    film = g.math("MULTIPLY", g.smudges(0.8), 0.05)
    g.set(color=(1.0, 1.0, 1.0) if depth else tint, clear=1.0, ior=1.5, rough=g.math("ADD", rough, film))
    g.set(normal=g.bump(g.noise(0.9, 2), wavy))
    if depth:
        inside = g.node("VolumeAbsorption", tint, depth / CM)
        g.tree.links.new(inside, g.output.inputs["Volume"])
    return g.shadow_through(shade, focus, streaks)


@cached
def pane(g, tint=(0.96, 0.965, 0.95), haze=0.4, gloss=0.05):
    """Thin flat glass (dial, spectacles): reflects by angle and lets everything else through."""
    # The Fresnel node turns into a mirror when a ray leaves through the back of a single sheet.
    edge_on = g.node("LayerWeight", 0.5, out="Facing")
    fresnel = g.math("ADD", gloss, g.math("MULTIPLY", g.math("POWER", edge_on, 3.5), 0.80))
    clear = g.node("BsdfTransparent", tint)
    dust = g.remap(g.noise(24.0, 3, 0.7), 0.64, 0.74)
    film = g.math("MULTIPLY", g.smudges(0.7), 0.010 * haze)
    film = g.math("ADD", film, g.math("MULTIPLY", dust, 0.05 * haze))
    veil = g.node("MixShader", film, clear, g.node("BsdfDiffuse", (0.8, 0.8, 0.8)))
    shine = g.node("BsdfAnisotropic", (1.0, 1.0, 1.0), g.math("ADD", 0.02, g.math("MULTIPLY", g.smudges(0.9), 0.08)))
    g.tree.links.new(g.node("MixShader", fresnel, veil, shine), g.output.inputs["Surface"])
    return g


@cached
def milk(g):
    g.set(color=(0.70, 0.675, 0.625), rough=0.16, sss=0.6, sss_scale=0.5 * CM, sss_radius=(1.0, 0.75, 0.5), ior=1.35)
    return g


@cached
def milk_film(g, low, high):
    """Thin white veil on the wall above the milk: thick just over it, then runs and gaps."""
    x, y, z = g.separate(g.raw_point)
    climb = g.math("DIVIDE", g.math("SUBTRACT", z, low), high - low)
    # The last sip was taken on one side, so the veil goes up to the lip there.
    lean = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", x, 0.6), y), 0.065)
    runs = g.noise(2.6, 5, 0.62, g.combine(x, y, g.math("MULTIPLY", z, 0.18)))
    reach = g.math("ADD", g.math("ADD", 0.36, lean), g.math("MULTIPLY", g.math("SUBTRACT", runs, 0.5), 1.7))
    veil = g.remap(g.math("SUBTRACT", reach, climb), 0.0, 0.30, 0.0, 0.85)
    skin = g.node("BsdfDiffuse", (0.70, 0.675, 0.625))
    g.tree.links.new(g.node("MixShader", veil, g.node("BsdfTransparent"), skin), g.output.inputs["Surface"])
    return g


@cached
def gelatin(g, tone=(0.62, 0.52, 0.38)):
    """Hard capsule shell: thin, glossy, a little translucent, with a trace of powder."""
    powder = g.remap(g.noise(6.0, 5, 0.7), 0.6, 0.78)
    color = g.mix(g.math("MULTIPLY", powder, 0.22), tone, (0.72, 0.69, 0.62))
    rough = g.math("ADD", 0.17, g.math("MULTIPLY", powder, 0.22))
    normal = g.bump(g.noise(2.6, 2), 0.004)
    return g.set(color=color, rough=rough, normal=normal, sss=0.35, sss_scale=0.18 * CM, coat=0.35, coat_rough=0.08)
