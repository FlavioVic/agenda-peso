"""Rebuilds the brand font files from the npm package.

Run from the repository root after `npm install`:
    python3 src/design/fonts/subset.py
Needs fonttools and brotli. The output is committed, so nobody needs this to build the product.
"""

import shutil
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
PACKAGE = HERE.parents[2] / "node_modules/@fontsource-variable/asap"
SOURCE = PACKAGE / "files/asap-latin-wght-normal.woff2"
CHARACTERS = "".join(map(chr, [*range(0x20, 0x7F), *range(0xA0, 0x100)])) + "–—‘’“”„•…€™−↑↓"


def trimmed(font: TTFont) -> TTFont:
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    tool = subset.Subsetter(options)
    tool.populate(text=CHARACTERS)
    tool.subset(font)
    return font


def variable() -> None:
    font = instantiateVariableFont(trimmed(TTFont(SOURCE)), {"wght": (300, 400, 800)})
    font.flavor = "woff2"
    font.save(HERE / "asap-variable.woff2")


def fixed(weight: int) -> None:
    """The PDF engine cannot read a weight axis, so it gets two frozen cuts."""
    font = instantiateVariableFont(trimmed(TTFont(SOURCE)), {"wght": weight})
    font["OS/2"].usWeightClass = weight
    font.flavor = None
    font.save(HERE / f"asap-{weight}.ttf")


variable()
fixed(400)
fixed(700)
shutil.copy(PACKAGE / "LICENSE", HERE / "OFL.txt")
