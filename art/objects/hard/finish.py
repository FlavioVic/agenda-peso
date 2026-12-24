"""Procedural finishes for the hard objects. Coordinates are object space, in centimetres.

Every finish has a clean colour, an aged colour, uneven roughness, fine scratches and
wear driven by the `edge` and `cavity` attributes written by `wear.mark_wear`.
"""

from lib.camera import CM

from .graph import cached

# --- metals ----------------------------------------------------------------------------------


@cached
def brass(g, turned=True, age=0.5):
    """Handled brass: bright where fingers and wood rub it, brown in the grooves."""
    tone = g.noise(0.7, 9, 0.7, warp=0.12)
    aged = g.remap(tone, 0.62 - age * 0.35, 0.86 - age * 0.3)
    color = g.mix(aged, (0.78, 0.56, 0.26), (0.42, 0.285, 0.12))
    spots = g.remap(g.noise(5.5, 5, 0.7), 0.63, 0.74)
    color = g.mix(g.math("MULTIPLY", spots, 0.45), color, (0.20, 0.115, 0.045))
    color = g.mix(g.math("MULTIPLY", g.worn(0.75, 1.1, "cavity"), 0.85), color, (0.085, 0.05, 0.022))
    rub = g.worn(0.55, 2.2)
    color = g.mix(rub, color, (0.90, 0.67, 0.33))
    marks = g.scratches(0.45, 1.3)
    rough = g.blend(aged, 0.17, 0.33)
    rough = g.math("ADD", rough, g.math("MULTIPLY", g.smudges(1.1), 0.10))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.16))
    rough = g.blend(rub, rough, 0.17)
    dents = g.bump(g.noise(1.4, 3, 0.5), 0.012)
    normal = g.bump(marks, -0.0012, dents)
    if turned:
        x, y, z = g.separate(g.raw_point)
        radius = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", x, x), g.math("MULTIPLY", y, y)))
        lines = g.noise(1.0, 3, 0.7, g.combine(g.math("MULTIPLY", radius, 26.0), 0.0, g.math("MULTIPLY", z, 26.0)))
        normal = g.bump(lines, 0.0018, normal)
        tangent = g.node("Tangent", direction_type="RADIAL", axis="Z")
        g.set(aniso=0.45, tangent=tangent)
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)


@cached
def steel(g, brushed="none", shine=0.5, tint=(0.60, 0.585, 0.56)):
    """Kitchen stainless: `brushed` is "none", "round" (concentric) or "long" (along X)."""
    marks = g.scratches(0.55, 1.0)
    rough = g.math("ADD", 0.37 - shine * 0.26, g.math("MULTIPLY", g.smudges(0.45), 0.065))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.22))
    normal = g.bump(g.noise(0.9, 2, 0.5), 0.006)
    if brushed != "none":
        x, y, z = g.separate(g.raw_point)
        if brushed == "round":
            across = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", x, x), g.math("MULTIPLY", y, y)))
            grain = g.noise(1.0, 4, 0.75, g.combine(g.math("MULTIPLY", across, 30.0), 0.0, g.math("MULTIPLY", z, 30.0)))
            g.set(tangent=g.node("Tangent", direction_type="RADIAL", axis="Z"), aniso=0.72)
        else:
            grain = g.noise(1.0, 4, 0.7, g.scaled((0.5, 38.0, 38.0)))
            along = g.node(
                "VectorTransform", (1.0, 0.0, 0.0), vector_type="VECTOR", convert_from="OBJECT", convert_to="WORLD"
            )
            g.set(aniso=0.6, tangent=along)
        normal = g.bump(grain, 0.002, normal)
        rough = g.math("ADD", rough, g.math("MULTIPLY", grain, 0.12))
    normal = g.bump(marks, -0.001, normal)
    color = g.mix(g.math("MULTIPLY", g.noise(0.6, 5), 0.25), tint, tuple(c * 0.8 for c in tint))
    color = g.mix(g.math("MULTIPLY", g.worn(0.7, 1.4, "cavity"), 0.7), color, (0.05, 0.045, 0.04))
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)


@cached
def chrome(g, age=0.4):
    """Plated parts: mirror with fine pits and a dull film where it is never wiped."""
    pits = g.remap(g.voronoi(16.0), 0.0, 0.16, 1.0, 0.0)
    pits = g.math("MULTIPLY", pits, g.remap(g.noise(1.3, 4), 0.62, 0.74))
    marks = g.scratches(0.4, 1.4)
    rough = g.math("ADD", 0.075, g.math("MULTIPLY", g.smudges(0.9), 0.17 * age + 0.03))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.2))
    color = g.mix(g.math("MULTIPLY", pits, 0.8), (0.74, 0.73, 0.715), (0.16, 0.12, 0.09))
    color = g.mix(g.math("MULTIPLY", g.worn(0.7, 1.3, "cavity"), 0.8), color, (0.05, 0.042, 0.035))
    normal = g.bump(pits, -0.004, g.bump(g.noise(1.2, 2), 0.004))
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)


@cached
def foil(g):
    """Blister backing: soft aluminium with the pressed grid of the sealing roller."""
    x, y, _ = g.separate(g.raw_point)
    grid = g.math(
        "MULTIPLY",
        g.math("SINE", g.math("MULTIPLY", x, 62.0)),
        g.math("SINE", g.math("MULTIPLY", y, 62.0)),
    )
    crease = g.noise(1.3, 5, 0.6, warp=1.1)
    normal = g.bump(crease, 0.09, g.bump(grid, 0.006))
    rough = g.math("ADD", 0.20, g.math("MULTIPLY", g.noise(3.0, 4), 0.16))
    color = g.mix(g.noise(1.7, 5), (0.44, 0.44, 0.445), (0.30, 0.30, 0.31))
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)


@cached
def cast_iron(g):
    """Black hammered paint, knocked to the metal on the corners."""
    chip = g.worn(0.42, 2.6)
    lumps = g.voronoi(7.5, feature="SMOOTH_F1")
    normal = g.bump(lumps, 0.011, g.bump(g.noise(3.0, 2), 0.010))
    normal = g.bump(chip, -0.010, normal)
    metal = g.mix(g.noise(7.0, 4), (0.20, 0.19, 0.18), (0.13, 0.075, 0.045))
    paint = g.mix(g.smudges(0.8), (0.011, 0.0115, 0.0125), (0.022, 0.0215, 0.021))
    rough = g.blend(chip, g.math("ADD", 0.30, g.math("MULTIPLY", g.smudges(0.8), 0.2)), 0.45)
    return g.set(color=g.mix(chip, paint, metal), metal=g.math("MULTIPLY", chip, 0.9), rough=rough, normal=normal)


# --- coatings and plastics -------------------------------------------------------------------


@cached
def enamel(g, tone=(0.0080, 0.0118, 0.0112), chips=0.62, primer=(0.36, 0.35, 0.32)):
    """Fired enamel over sheet steel: glassy, slightly wavy, chipped to grey on the corners."""
    chip = g.worn(chips, 1.5)
    ring = g.math("SUBTRACT", g.worn(chips + 0.12, 1.5), chip, clamp=True)
    dust = g.remap(g.noise(26.0, 3, 0.7), 0.66, 0.74)
    film = g.smudges(0.45)
    color = g.mix(g.math("MULTIPLY", film, 0.35), tone, tuple(c * 1.6 + 0.004 for c in tone))
    color = g.mix(g.math("MULTIPLY", dust, 0.10), color, (0.30, 0.28, 0.25))
    color = g.mix(g.math("MULTIPLY", ring, 0.8), color, primer)
    iron = g.mix(g.noise(9.0, 4), (0.075, 0.066, 0.06), (0.15, 0.072, 0.035))
    color = g.mix(chip, color, iron)
    marks = g.scratches(0.35, 0.8)
    rough = g.math("ADD", 0.11, g.math("MULTIPLY", film, 0.13))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.25))
    rough = g.blend(chip, rough, 0.62)
    normal = g.bump(chip, -0.018, g.bump(g.noise(1.7, 2), 0.010))
    return g.set(color=color, rough=rough, normal=normal, ior=1.52)


@cached
def plastic(g, tone=(0.62, 0.60, 0.56), rough=0.38, wear=0.4):
    """Moulded plastic with a shine on the corners and dust in the grooves."""
    dirt = g.math("MULTIPLY", g.worn(0.6, 1.4, "cavity"), 0.6)
    color = g.mix(g.math("MULTIPLY", g.noise(0.8, 4), 0.35), tone, tuple(c * 0.8 for c in tone))
    color = g.mix(dirt, color, tuple(c * 0.25 for c in tone))
    marks = g.scratches(wear, 1.1)
    color = g.mix(g.math("MULTIPLY", marks, 0.18), color, tuple(min(1, c * 1.3 + 0.06) for c in tone))
    uneven = g.math("ADD", rough - 0.07, g.math("MULTIPLY", g.smudges(0.9), 0.16))
    uneven = g.math("SUBTRACT", uneven, g.math("MULTIPLY", g.attribute("edge"), 0.12))
    normal = g.bump(g.noise(48.0, 2), 0.0012, g.bump(g.noise(1.0, 2), 0.006))
    return g.set(color=color, rough=uneven, normal=normal, ior=1.49)


@cached
def acetate(g):
    """Tortoiseshell acetate: dark brown with honey clouds that light passes through."""
    cloud = g.noise(0.85, 4, 0.5, warp=0.9)
    honey = g.remap(cloud, 0.52, 0.66)
    color = g.mix(honey, (0.017, 0.0075, 0.004), (0.25, 0.098, 0.022))
    marks = g.scratches(0.45, 1.5)
    rough = g.math("ADD", 0.10, g.math("MULTIPLY", g.smudges(1.2), 0.10))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.25))
    normal = g.bump(g.noise(1.3, 2), 0.004)
    return g.set(color=color, rough=rough, normal=normal, sss=0.3, sss_scale=0.25 * CM, coat=0.6, coat_rough=0.05)


@cached
def rubber(g, tone=(0.013, 0.013, 0.014)):
    """Soft black rubber or PVC tubing, with the grey bloom it gets with age."""
    bloom = g.remap(g.noise(0.9, 6, 0.65), 0.42, 0.72)
    color = g.mix(g.math("MULTIPLY", bloom, 0.4), tone, tuple(c * 1.5 + 0.006 for c in tone))
    lint = g.remap(g.noise(1.0, 2, 0.5, g.scaled((30, 2.0, 2.0), (0.4, 0.2, 0.9))), 0.74, 0.79)
    color = g.mix(g.math("MULTIPLY", lint, 0.25), color, (0.22, 0.21, 0.20))
    rough = g.blend(bloom, 0.36, 0.47)
    return g.set(color=color, rough=rough, normal=g.bump(g.noise(20.0, 3), 0.002), ior=1.5, spec=0.36)


@cached
def paint_face(g, tone=(0.50, 0.468, 0.395)):
    """Printed dial card, yellowed towards the rim."""
    x, y, _ = g.separate(g.raw_point)
    age = g.remap(g.noise(0.5, 5), 0.35, 0.75)
    color = g.mix(g.math("MULTIPLY", age, 0.4), tone, (tone[0] * 0.86, tone[1] * 0.78, tone[2] * 0.62))
    fox = g.remap(g.noise(3.2, 5, 0.7), 0.68, 0.78)
    color = g.mix(g.math("MULTIPLY", fox, 0.22), color, (0.30, 0.19, 0.10))
    return g.set(color=color, rough=0.55, normal=g.bump(g.noise(30.0, 3), 0.001))


@cached
def ink(g, tone=(0.018, 0.017, 0.016), rough=0.5):
    return g.set(color=tone, rough=rough)


# --- glass and liquids -----------------------------------------------------------------------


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
def water(g):
    g.set(color=(1.0, 1.0, 1.0), clear=1.0, ior=1.33, rough=0.0)
    return g.shadow_through((0.97, 0.98, 0.98), focus=1.35, streaks=0.5)


@cached
def milk(g):
    g.set(color=(0.70, 0.675, 0.625), rough=0.16, sss=0.6, sss_scale=0.5 * CM, sss_radius=(1.0, 0.75, 0.5), ior=1.35)
    return g


@cached
def gelatin(g, tone=(0.62, 0.52, 0.38), clear=0.25):
    """Hard capsule shell: thin, glossy, a little translucent, with a trace of powder."""
    powder = g.remap(g.noise(6.0, 5, 0.7), 0.6, 0.78)
    color = g.mix(g.math("MULTIPLY", powder, 0.22), tone, (0.72, 0.69, 0.62))
    rough = g.math("ADD", 0.17, g.math("MULTIPLY", powder, 0.22))
    normal = g.bump(g.noise(2.6, 2), 0.004)
    return g.set(color=color, rough=rough, normal=normal, sss=0.35, sss_scale=0.18 * CM, coat=0.35, coat_rough=0.08)


# --- ceramic, wood, fibre --------------------------------------------------------------------


@cached
def glaze(g, tone=(0.50, 0.475, 0.43), rim=(0.19, 0.11, 0.06), used=1.25):
    """Stoneware glaze: pooled and wavy, brown where it breaks over the rim, with iron specks
    and the grey lines that knives leave."""
    pool = g.noise(0.35, 5, 0.55, warp=0.2)
    color = g.mix(g.remap(pool, 0.35, 0.7), tone, tuple(c * 0.82 for c in tone))
    # Specks come in two sizes and in patches, never as an even dotted pattern.
    patch = g.remap(g.noise(0.55, 3), 0.40, 0.62)
    large = g.remap(g.voronoi(1.35), 0.055, 0.095, 1.0, 0.0)
    small = g.remap(g.voronoi(3.1), 0.07, 0.13, 1.0, 0.0)
    speck = g.math("MULTIPLY", g.math("MAXIMUM", large, g.math("MULTIPLY", small, 0.6)), patch)
    color = g.mix(g.math("MULTIPLY", speck, 0.62), color, (0.13, 0.08, 0.045))
    color = g.mix(g.math("MULTIPLY", g.worn(0.62, 2.0), 0.85), color, rim)
    marks = g.scratches(used, 0.55)
    color = g.mix(g.math("MULTIPLY", marks, 0.42), color, (0.20, 0.195, 0.185))
    rough = g.math("ADD", 0.15, g.math("MULTIPLY", g.smudges(0.4), 0.10))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.2))
    normal = g.bump(g.noise(0.8, 3), 0.014, g.bump(g.noise(9.0, 2), 0.0012))
    return g.set(color=color, rough=rough, normal=normal, ior=1.54, sss=0.06, sss_scale=0.15 * CM)


@cached
def wood(g, light=(0.47, 0.29, 0.145), dark=(0.25, 0.135, 0.06), axis="x", worn=0.4, shine=0.35, fine=1.0):
    """Straight-grained hardwood along one axis, darkened by hands, paler on the corners."""
    order = {"x": (0.22, 1, 1), "y": (1, 0.22, 1), "z": (1, 1, 0.22)}[axis]
    rings = g.noise(1.0, 3, 0.5, g.scaled(tuple((0.16 if v < 1 else 4.6) * fine for v in order)), warp=0.25)
    pores = g.noise(1.0, 4, 0.7, g.scaled(tuple((0.8 if v < 1 else 34.0) * fine for v in order)))
    lines = g.remap(g.noise(1.0, 2, 0.5, g.scaled(tuple((0.10 if v < 1 else 15.0) * fine for v in order))), 0.42, 0.66)
    grain = g.math("ADD", g.math("MULTIPLY", rings, 0.45), g.math("MULTIPLY", pores, 0.30))
    grain = g.math("ADD", grain, g.math("MULTIPLY", lines, 0.26))
    color = g.mix(g.remap(grain, 0.32, 0.72), light, dark)
    hand = g.remap(g.noise(0.45, 5), 0.42, 0.72)
    color = g.mix(g.math("MULTIPLY", hand, 0.38), color, tuple(c * 0.55 for c in dark))
    color = g.mix(g.math("MULTIPLY", g.worn(worn, 2.0), 0.6), color, tuple(min(1, c * 1.35) for c in light))
    marks = g.scratches(0.3, 0.9)
    rough = g.math("ADD", 0.62 - shine * 0.5, g.math("MULTIPLY", pores, 0.2))
    normal = g.bump(pores, 0.004, g.bump(rings, 0.006))
    normal = g.bump(marks, -0.003, normal)
    return g.set(color=color, rough=rough, normal=normal, ior=1.5)


@cached
def leather(g, tone=(0.145, 0.058, 0.022)):
    """Vegetable-tanned leather gone dark and shiny in a pocket."""
    pores = g.voronoi(11.0, feature="SMOOTH_F1")
    hand = g.remap(g.noise(0.8, 6), 0.36, 0.7)
    color = g.mix(hand, tone, tuple(c * 0.42 for c in tone))
    color = g.mix(g.math("MULTIPLY", g.worn(0.55, 2.2), 0.7), color, (0.045, 0.018, 0.008))
    marks = g.scratches(0.6, 0.8)
    color = g.mix(g.math("MULTIPLY", marks, 0.35), color, tuple(c * 1.7 for c in tone))
    rough = g.blend(hand, 0.52, 0.36)
    return g.set(color=color, rough=rough, normal=g.bump(pores, 0.010, g.bump(g.noise(1.4, 3), 0.02)))


@cached
def cotton(g, tone=(0.50, 0.46, 0.38)):
    """Twisted cotton yarn, greyed by the floor."""
    soil = g.remap(g.noise(0.35, 6), 0.4, 0.75)
    fibre = g.noise(1.0, 4, 0.7, g.scaled((22.0, 22.0, 22.0)))
    color = g.mix(g.math("MULTIPLY", soil, 0.6), tone, tuple(c * 0.55 for c in tone))
    color = g.mix(g.math("MULTIPLY", fibre, 0.45), color, tuple(c * 0.5 for c in tone))
    return g.set(color=color, rough=0.88, normal=g.bump(fibre, 0.03), sheen=0.25, sheen_rough=0.5)
