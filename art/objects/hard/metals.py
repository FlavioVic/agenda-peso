"""Procedural metals. Coordinates are object space, in centimetres.

Every finish has a clean colour, an aged colour, uneven roughness, fine scratches and
wear driven by the `edge` and `cavity` attributes written by `wear.mark_wear`.
"""

from .graph import cached


@cached
def brass(g, turned=True, age=0.5):
    """Handled brass: bright where fingers and wood rub it, brown in the grooves.

    Without `turned` it is flat or cast. A flat face shows every unevenness of the tone at once,
    as clouds, so there it is duller, almost even, and aged by scratches instead.
    """
    tone = g.noise(0.7, 9, 0.7, warp=0.12)
    if turned:
        aged = g.remap(tone, 0.62 - age * 0.35, 0.86 - age * 0.3)
    else:
        aged = g.math("ADD", age * 0.45, g.math("MULTIPLY", g.remap(tone, 0.25, 0.80), 0.28))
    color = g.mix(aged, (0.78, 0.56, 0.26), (0.42, 0.285, 0.12))
    spots = g.remap(g.noise(5.5, 5, 0.7), 0.63, 0.74)
    color = g.mix(g.math("MULTIPLY", spots, 0.45 if turned else 0.30), color, (0.20, 0.115, 0.045))
    color = g.mix(g.math("MULTIPLY", g.worn(0.75, 1.1, "cavity"), 0.85), color, (0.085, 0.05, 0.022))
    rub = g.worn(0.55, 2.2)
    if not turned:
        # Only on the turn of the edge: `edge` fades over a whole mesh cell of the flat side.
        level = g.math("ABSOLUTE", g.separate(g.node("NewGeometry", out="Normal"))[2])
        rub = g.math("MULTIPLY", rub, g.remap(level, 0.88, 0.985, 1.0, 0.0))
    color = g.mix(rub, color, (0.90, 0.67, 0.33))
    marks = g.scratches(0.45 if turned else 0.75, 1.3)
    rough = g.blend(aged, 0.17, 0.33) if turned else 0.27
    rough = g.math("ADD", rough, g.math("MULTIPLY", g.smudges(1.1), 0.10 if turned else 0.05))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.16))
    rough = g.blend(rub, rough, 0.17)
    dents = g.bump(g.noise(1.4, 3, 0.5), 0.012 if turned else 0.0035)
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
def turned_brass(g, age=0.35):
    """Lathe-turned brass, satin. A bright cone runs over the flat top and follows the sun.

    From above the side is seen almost edge on, where a polished metal is a mirror of the table
    and vanishes. So the side is duller and darker, and keeps its colour at that angle.
    """
    side = g.remap(g.math("ABSOLUTE", g.separate(g.node("NewGeometry", out="Normal"))[2]), 0.30, 0.72, 1.0, 0.0)
    tone = g.remap(g.noise(1.1, 8, 0.66, warp=0.2), 0.70 - age * 0.4, 0.95 - age * 0.3)
    color = g.mix(g.math("MULTIPLY", tone, 0.55 + age * 0.4), (0.77, 0.575, 0.295), (0.47, 0.325, 0.145))
    color = g.mix(g.math("MULTIPLY", side, 0.62), color, (0.43, 0.295, 0.13))
    specks = g.remap(g.noise(9.0, 4, 0.7), 0.68, 0.78)
    color = g.mix(g.math("MULTIPLY", specks, 0.5 * age + 0.1), color, (0.17, 0.10, 0.045))
    color = g.mix(g.math("MULTIPLY", g.worn(0.75, 1.1, "cavity"), 0.9), color, (0.070, 0.041, 0.018))
    rub = g.worn(0.50, 2.4)
    color = g.mix(rub, color, (0.90, 0.68, 0.36))
    marks = g.scratches(0.36, 1.2)

    x, y, z = g.separate(g.raw_point)
    radius = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", x, x), g.math("MULTIPLY", y, y)))
    lines = g.noise(1.0, 4, 0.75, g.combine(g.math("MULTIPLY", radius, 30.0), 0.0, g.math("MULTIPLY", z, 30.0)))
    rough = g.blend(side, g.blend(tone, 0.25, 0.36), 0.46)
    rough = g.math("ADD", rough, g.math("MULTIPLY", g.math("SUBTRACT", lines, 0.5), 0.16))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.12))
    rough = g.blend(rub, rough, 0.22)
    normal = g.bump(lines, 0.0022, g.bump(g.noise(1.2, 3, 0.5), 0.006))
    normal = g.bump(marks, -0.0014, normal)
    g.set(aniso=0.62, tangent=g.node("Tangent", direction_type="RADIAL", axis="Z"))
    g.bsdf.inputs["Specular Tint"].default_value = (0.62, 0.42, 0.18, 1)
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)


@cached
def steel(g, brushed="none", shine=0.5, tint=(0.60, 0.585, 0.56), used=0.55, uneven=1.0, scored=None):
    """Kitchen stainless: `brushed` is "none", "round" (concentric) or "long" (along X).

    `uneven` 0 is flat pressed sheet: on a wide lid the usual smudges look like clouds.
    `scored` draws single marks, as options for `Graph.scored`, in place of the fine scratches.
    """
    marks = g.scored(**dict(scored)) if scored else g.scratches(used, 1.0)
    rough = g.math("ADD", 0.37 - shine * 0.26, g.math("MULTIPLY", g.smudges(0.45), 0.065 * uneven))
    rough = g.math("ADD", rough, g.math("MULTIPLY", marks, 0.22))
    normal = g.bump(g.noise(0.9, 2, 0.5), 0.006 * uneven)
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
    color = g.mix(g.math("MULTIPLY", g.noise(0.6, 5), 0.25 * uneven), tint, tuple(c * 0.8 for c in tint))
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
    normal = g.bump(crease, 0.09, g.bump(grid, 0.0014))
    rough = g.math("ADD", 0.20, g.math("MULTIPLY", g.noise(3.0, 4), 0.16))
    color = g.mix(g.noise(1.7, 5), (0.44, 0.44, 0.445), (0.30, 0.30, 0.31))
    return g.set(color=color, metal=1.0, rough=rough, normal=normal)
