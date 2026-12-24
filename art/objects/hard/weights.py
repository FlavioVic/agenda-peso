"""Turned brass weights with a knob, as used on a balance."""

import math

from . import finish, kit, outline

# grams: (diameter, height of the body, total height), in cm. The kilo is 48 x 80 mm in the
# catalogues of laboratory brass weights; the others keep the volume of brass.
SIZES = {
    1000: (4.8, 5.6, 8.0),
    500: (3.8, 4.45, 6.4),
    200: (2.85, 3.2, 4.75),
    100: (2.25, 2.55, 3.8),
    50: (1.8, 2.0, 3.05),
}


def profile(grams):
    diameter, body, total = SIZES[grams]
    r = diameter / 2
    k = r / 2.4
    knob = total - body
    return outline.rounded(
        [
            (0, 0.06 * k),
            (r * 0.72, 0.06 * k, 0.05 * k),
            (r * 0.78, 0.0, 0.05 * k),
            (r - 0.02, 0.0, 0.11 * k),
            (r, body * 0.80, 0.02),
            # two fine grooves left by the lathe, just under the shoulder
            (r, body * 0.845, 0.015),
            (r - 0.055 * k, body * 0.853, 0.012),
            (r - 0.055 * k, body * 0.868, 0.012),
            (r, body * 0.876, 0.015),
            (r, body, 0.20 * k),
            (r * 0.80, body + 0.03 * k, 0.05 * k),
            (r * 0.775, body - 0.035 * k, 0.04 * k),
            (r * 0.735, body - 0.035 * k, 0.04 * k),
            (r * 0.71, body + 0.045 * k, 0.05 * k),
            (r * 0.30, body + 0.13 * k, 0.22 * k),
            (r * 0.21, body + knob * 0.40, 0.35 * k),
            (r * 0.40, body + knob * 0.56, 0.16 * k),
            (r * 0.445, body + knob * 0.76, 0.20 * k),
            (r * 0.36, total - 0.05 * k, 0.24 * k),
            (r * 0.17, total, 0.10 * k),
            (0, total + 0.004),
        ],
        steps=6,
    )


def build(collection, grams=1000, age=0.5):
    piece = kit.Assembly(collection, f"weight-{grams}")
    piece.add("body", kit.lathe("weight", profile(grams), segments=224), finish.brass(age=age))
    return piece.root


def build_set(collection, gap=1.2):
    """The five sizes in a loose row, for previews."""
    row = kit.Assembly(collection, "weights")
    x = 0.0
    for i, grams in enumerate(SIZES):
        x += SIZES[grams][0] / 2
        one = build(collection, grams)
        one.parent = row.root
        one.location = (x * kit.CM, math.sin(i * 2.2) * 0.8 * kit.CM, 0)
        one.rotation_euler.z = i * 1.3
        x += SIZES[grams][0] / 2 + gap
    return row.root
