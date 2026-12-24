"""Freezes three weights of the brand font and writes them as text, for the PDF to carry them anywhere.

Run from the repository root:
    python3 src/infrastructure/pdf/embed-fonts.py
Needs fonttools and brotli. The output is committed, so nobody needs this to build the product.
"""

from base64 import b64encode
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
SOURCE = HERE.parents[1] / "design/fonts/asap-variable.woff2"
CUTS = {300: "Light", 400: "Regular", 700: "Bold"}


def frozen(weight: int, cut: str) -> str:
    font = instantiateVariableFont(TTFont(SOURCE, recalcTimestamp=False), {"wght": weight})
    font["OS/2"].usWeightClass = weight
    # One name per weight: a reader that caches fonts by name would swap them.
    font["name"].setName(f"Asap-{cut}", 6, 3, 1, 0x409)
    # Without a glyph for the line break, the engine adds Helvetica to the file just to draw nothing.
    for table in font["cmap"].tables:
        table.cmap[0x0A] = "space"
    font.flavor = "woff"
    file = BytesIO()
    font.save(file)
    return b64encode(file.getvalue()).decode()


lines = [f'  {weight}: "{frozen(weight, cut)}",' for weight, cut in CUTS.items()]
(HERE / "fonts.generated.ts").write_text(
    "\n".join(["/** Asap em WOFF e base64, por peso. Gerado por embed-fonts.py. */", "export const ASAP = {", *lines, "} as const;", ""])
)
