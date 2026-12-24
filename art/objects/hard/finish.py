"""Procedural coatings, plastics, ceramic, wood and fibre. Coordinates are object space, in centimetres.

Every finish has a clean colour, an aged colour, uneven roughness, fine scratches and
wear driven by the `edge` and `cavity` attributes written by `wear.mark_wear`.
"""

from lib.camera import CM

from .graph import cached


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
def rubber(g, tone=(0.013, 0.013, 0.014), used=0.0):
    """Soft rubber or PVC tubing, with the grey bloom it gets with age.

    `used` 1 is a hose carried for years: rubbed shiny on the bends, dusty where no cloth goes.
    """
    bloom = g.remap(g.noise(0.9, 6, 0.65), 0.42, 0.72)
    color = g.mix(g.math("MULTIPLY", bloom, 0.4), tone, tuple(c * 1.5 + 0.006 for c in tone))
    lint = g.remap(g.noise(1.0, 2, 0.5, g.scaled((30, 2.0, 2.0), (0.4, 0.2, 0.9))), 0.74, 0.79)
    color = g.mix(g.math("MULTIPLY", lint, 0.25), color, (0.22, 0.21, 0.20))
    rough = g.blend(bloom, 0.36, 0.47)
    normal = g.bump(g.noise(20.0, 3), 0.002)
    if used:
        chalk = g.math("MULTIPLY", g.remap(g.noise(2.4, 8, 0.74), 0.40, 0.74), 0.16 * used)
        color = g.mix(chalk, color, (0.050, 0.060, 0.055))
        dust = g.math("MULTIPLY", g.attribute("cavity"), g.remap(g.noise(9.0, 5, 0.7), 0.36, 0.70))
        color = g.mix(g.math("MULTIPLY", dust, 0.38 * used), color, (0.135, 0.135, 0.12))
        rub = g.math("MULTIPLY", g.attribute("edge"), g.remap(g.noise(1.6, 5, 0.65), 0.30, 0.60))
        rough = g.blend(g.math("MULTIPLY", rub, used), g.math("ADD", rough, chalk), 0.20)
        marks = g.scratches(0.40, 0.9)
        color = g.mix(g.math("MULTIPLY", marks, 0.30 * used), color, (0.10, 0.11, 0.10))
        normal = g.bump(marks, -0.002, normal)
    return g.set(color=color, rough=rough, normal=normal, ior=1.5, spec=0.36)


@cached
def paint_face(g, tone=(0.50, 0.468, 0.395)):
    """Printed dial card, yellowed towards the rim."""
    _x, _y, _ = g.separate(g.raw_point)
    age = g.remap(g.noise(0.5, 5), 0.35, 0.75)
    color = g.mix(g.math("MULTIPLY", age, 0.4), tone, (tone[0] * 0.86, tone[1] * 0.78, tone[2] * 0.62))
    fox = g.remap(g.noise(3.2, 5, 0.7), 0.68, 0.78)
    color = g.mix(g.math("MULTIPLY", fox, 0.22), color, (0.30, 0.19, 0.10))
    return g.set(color=color, rough=0.55, normal=g.bump(g.noise(30.0, 3), 0.001))


@cached
def ink(g, tone=(0.018, 0.017, 0.016), rough=0.5):
    return g.set(color=tone, rough=rough)


@cached
def glaze(g, tone=(0.50, 0.475, 0.43), rim=(0.19, 0.11, 0.06), used=1.25, scored=None):
    """Stoneware glaze: pooled and wavy, brown where it breaks over the rim, with iron specks
    and the grey lines that knives leave. `scored` adds the few deep ones, as in `metals.steel`."""
    pool = g.noise(0.35, 5, 0.55, warp=0.2)
    color = g.mix(g.remap(pool, 0.30, 0.75), tone, tuple(c * 0.90 for c in tone))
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
    if scored:
        # A knife leaves its own steel on the glaze, so the line is grey and catches the light.
        cuts = g.scored(**dict(scored))
        color = g.mix(g.math("MULTIPLY", cuts, 0.80), color, (0.125, 0.12, 0.115))
        rough = g.blend(cuts, rough, 0.42)
    raw = g.attribute("chip")
    grit = g.noise(14.0, 4, 0.7)
    color = g.mix(raw, color, g.mix(grit, (0.30, 0.205, 0.125), (0.155, 0.095, 0.055)))
    rough = g.blend(raw, rough, 0.85)
    normal = g.bump(g.math("MULTIPLY", grit, raw), 0.03, normal)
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
def webbing(g, tone=(0.016, 0.017, 0.018), pitch=0.13, centre=0.0, half=1.15):
    """Flat woven elastic along Y: cords that wander and never stretch alike, plain woven edges."""
    x, y, _ = g.separate(g.raw_point)
    drift = g.math("SUBTRACT", g.noise(1.0, 3, 0.6, g.scaled((2.2, 0.7, 0.7))), 0.5)
    pull = g.math("SUBTRACT", g.noise(1.0, 4, 0.65, g.scaled((0.9, 1.6, 1.6))), 0.5)
    cords = g.math("SINE", g.math("MULTIPLY", g.math("ADD", x, g.math("MULTIPLY", drift, 0.09)), 6.283 / pitch))
    picks = g.math("SINE", g.math("MULTIPLY", g.math("ADD", y, g.math("MULTIPLY", pull, 0.42)), 6.283 / (pitch * 0.62)))
    yarn = g.noise(1.0, 3, 0.7, g.scaled((9.0, 2.2, 2.2)))
    weave = g.math("ADD", g.math("MULTIPLY", cords, 0.66), g.math("MULTIPLY", g.math("MULTIPLY", picks, yarn), 0.46))
    rim = g.remap(g.math("ABSOLUTE", g.math("SUBTRACT", x, centre)), half - 0.19, half - 0.15)
    weave = g.blend(rim, weave, g.math("MULTIPLY", picks, 0.35))
    lint = g.remap(g.noise(3.0, 5, 0.7), 0.52, 0.78)
    shade = g.math("ADD", g.remap(weave, -1.0, 1.0), g.math("MULTIPLY", g.math("SUBTRACT", yarn, 0.5), 0.9))
    color = g.mix(shade, tuple(c * 0.45 for c in tone), tuple(c * 1.5 for c in tone))
    color = g.mix(g.math("MULTIPLY", lint, 0.35), color, (0.10, 0.098, 0.092))
    return g.set(color=color, rough=0.82, normal=g.bump(weave, 0.016), sheen=0.12, sheen_rough=0.5)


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
