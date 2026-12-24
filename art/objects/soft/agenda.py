"""The open planner of `booking`: a week over two pages, sewn, almost flat, with a ribbon.

`build(collection, size=PORTRAIT)` returns the root, with the gutter along Y at the origin.
`lay(root, item, x, y)` puts something on the pages, at the right height, and keeps it there when the planner turns.
"""

import numpy as np

from . import _binding as binding
from . import _kit as k
from . import _paper as paper
from . import _planner as printed
from ._leaves import Block

CM = k.CM
# One page, in cm. Open: 24 x 17 on a phone, 30 x 21 on a wide screen.
PORTRAIT = (12.0, 17.0)
LANDSCAPE = (15.0, 21.0)
MONTHS = 12


def _page_material(name, ink):
    s = paper.stock(name, printed.TONE, 0.9, 0.05)
    uv = s.node("UVMap").outputs[0]
    image = k.picture(name, ink)

    def density(vector):
        node = s.node("TexImage", {"Vector": vector}, image=image, interpolation="Cubic", extension="EXTEND")
        return node.outputs[0]

    # The week before shows faintly from the back of the sheet, mirrored.
    behind = density(s.node("Mapping", {"Vector": uv, "Scale": (-1, 1, 1), "Location": (1, 0.004, 0)}).outputs[0])
    worn = s.step(s.noise(11, 5, 0.65), 0.2, 0.55, 0.72, 1.0)
    ink = s.add(s.mul(density(uv), worn), s.mul(behind, 0.045))
    s.set(Base_Color=s.mix(ink, paper.base_color(s), paper.INK))
    return paper.let_light_through(s, 0.10)


def _tab_material():
    """Stained sheet ends, two greys in turn. The month that is open has the colour of the ribbon."""
    s = paper.stock("agenda.tab", printed.TONE, 0.8, 0.05)
    gray = s.mix(s.attr("tone"), paper.base_color(s), (0.07, 0.075, 0.08))
    s.set(Base_Color=s.mix(s.step(s.attr("tone"), 0.9, 0.95), gray, binding.RIBBON[0]))
    return s.mat


def _edge_material():
    s = k.Shader("agenda.edge")
    leaves = s.noise(1, 5, 0.7, vector=s.stretch((1.2, 1.2, 260)))
    tone = printed.TONE
    s.set(
        Base_Color=s.ramp(leaves, [(0.3, tuple(c * 0.55 for c in tone)), (0.62, tuple(c * 0.96 for c in tone))]),
        Roughness=0.92,
        Specular_IOR_Level=0.2,
    )
    return s.mat


def build(collection, size=PORTRAIT, turned=0.42, ribbon="tail", pressed=None, seed=4):
    """`turned` is how much of the year is behind; `pressed` is the (x, y) of a weight, which flattens the pages.

    `ribbon="tail"` marks another week and only comes out at the foot; a number from 0 (first day) to 5 lays it
    along that day.
    """
    block = Block(*size, turned, pressed, seed)
    root = k.empty(collection, "agenda")
    root["agenda"] = [*size, turned, *(pressed or ())]
    root["seed"] = seed
    binding.cover(collection, block, root)
    binding.headbands(collection, block, root)
    binding.thread(collection, block, root)
    edge = _edge_material()
    tab = _tab_material()
    for side in (-1, 1):
        page = _page_material(f"agenda.page.{'left' if side < 0 else 'right'}", printed.page(*size, side))
        wall = block.wall(side)
        k.mesh_object(collection, "agenda.block", wall[0] * CM, wall[1], edge, parent=root)
        for order in range(Block.LOOSE - 1, -1, -1):
            verts, faces, uv = block.leaf(side, order)
            zero = np.zeros(len(verts))
            leaf = k.mesh_object(
                collection, "agenda.leaf", verts * CM, faces, page, {"crease": zero, "ink": zero}, parent=root
            )
            k.set_uv(leaf, uv)
        for verts, faces, tone in block.tabs(side, MONTHS, round(turned * MONTHS)):
            attrs = {"tone": np.full(len(verts), tone), "crease": np.zeros(len(verts)), "ink": np.zeros(len(verts))}
            k.mesh_object(collection, "agenda.tab", verts * CM, faces, tab, attrs, parent=root)
    binding.ribbon(collection, block, root, ribbon)
    return root


def lay(root, item, x_cm, y_cm, turn_deg=0.0, reach_cm=0.0):
    """Rest `item` on the pages. `reach_cm` is the radius of its foot: it sits on the highest point under it."""
    values = list(root["agenda"])
    block = Block(*values[:3], values[3:] or None, root["seed"])
    angle = np.linspace(0, k.TAU, 48, endpoint=False)
    ring = np.concatenate([[0], np.full(48, reach_cm)])
    x = x_cm + ring * np.cos(np.concatenate([[0], angle]))
    y = y_cm + ring * np.sin(np.concatenate([[0], angle]))
    item.parent = root
    item.location = (x_cm * CM, y_cm * CM, float(block.top(x, y).max()) * CM)
    item.rotation_euler[2] = np.radians(turn_deg)
    return item
