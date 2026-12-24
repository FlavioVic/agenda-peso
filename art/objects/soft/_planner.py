"""What is printed on a week of the planner: columns for the days, lines for the hours, a small month.

One ink, no letter and no number. Each page comes back as ink density, 0 on bare paper and 1 on solid ink.
"""

import numpy as np
from PIL import Image, ImageDraw

DOTS_PER_CM = 90
OVERSAMPLE = 3
HOURS = 12
DAYS = 3
TONE = (0.66, 0.635, 0.58)
# Weekday of the first of the month, days in it, and the week the planner is open on.
MONTH = (3, 30, 2)

SOLID, RULE, FAINT, TINT, WASH = 0.92, 0.80, 0.52, 0.38, 0.13


class Layout:
    """Where things are on a page, in cm: x from the gutter outwards, y from the top edge down."""

    def __init__(self, width, height):
        self.width, self.height = width, height
        s = height / 17
        self.inner, self.outer = 0.95 * s, width - 0.85 * s
        self.header = 2.15 * s
        self.top = self.header + 0.85 * s
        self.bottom = height - 0.95 * s
        self.hour = (self.bottom - self.top) / HOURS
        # The left page gives up a strip for the hours, so its days are a little narrower.
        self.strip = 0.95 * s
        self.scale = s

    def days(self, side):
        """Left and right edge of each day, as distance from the gutter, in the order of the week."""
        far = self.outer - (self.strip if side < 0 else 0)
        edges = np.linspace(self.inner, far, DAYS + 1)
        spans = [(edges[i], edges[i + 1]) for i in range(DAYS)]
        return spans[::-1] if side < 0 else spans


class _Sheet:
    def __init__(self, layout, side):
        self.layout, self.side = layout, side
        self.k = DOTS_PER_CM * OVERSAMPLE
        self.image = Image.new("L", (round(layout.width * self.k), round(layout.height * self.k)), 0)
        self.pen = ImageDraw.Draw(self.image)

    def box(self, x0, y0, x1, y1, ink):
        k = self.k
        self.pen.rectangle((round(x0 * k), round(y0 * k), round(x1 * k) - 1, round(y1 * k) - 1), fill=round(255 * ink))

    def across(self, x0, x1, y, width, ink):
        self.box(x0, y - width / 2, x1, y + width / 2, ink)

    def down(self, x, y0, y1, width, ink):
        self.box(x - width / 2, y0, x + width / 2, y1, ink)

    def dotted(self, x0, x1, y, size, pitch, ink):
        for x in np.arange(x0 + pitch / 2, x1, pitch):
            self.box(x - size / 2, y - size / 2, x + size / 2, y + size / 2, ink)

    def density(self):
        w, h = self.image.size
        small = self.image.resize((w // OVERSAMPLE, h // OVERSAMPLE), Image.BOX)
        return np.asarray(small, np.float32) / 255


def _month(sheet, x_right, y_top, pitch, first, days, week=None):
    """Seven by six, one square a day. The first and the last row are never full: that is what says calendar.

    `x_right` is the side of Sunday, the last column.
    """
    size = pitch * 0.56
    for day in range(days):
        row, column = divmod(day + first, 7)
        x = x_right - (6 - column) * pitch - size
        y = y_top + row * pitch
        if row == week:
            sheet.box(
                x - (pitch - size) / 2, y - (pitch - size) / 2, x + (pitch + size) / 2, y + (pitch + size) / 2, SOLID
            )
        else:
            sheet.box(x, y, x + size, y + size, RULE if column < 5 else FAINT)


def _grid(sheet, side):
    at = sheet.layout
    spans = at.days(side)
    far = at.outer
    if side < 0:
        sheet.box(far - at.strip, at.top, far, at.bottom, WASH)
    for i, (x0, x1) in enumerate(spans):
        sheet.box(x0 + 0.04, at.header, x1 - 0.04, at.top, TINT)
        # The last column holds the weekend, half a page for each day.
        if side > 0 and i == DAYS - 1:
            sheet.box(x0, at.top, x1, at.bottom, WASH)
    for hour in range(HOURS + 1):
        y = at.top + hour * at.hour
        sheet.across(at.inner, far, y, 0.030, RULE)
        if hour < HOURS:
            sheet.dotted(at.inner, far - (at.strip if side < 0 else 0), y + at.hour / 2, 0.028, 0.10, RULE)
    for x in sorted({x for span in spans for x in span} | {far}):
        sheet.down(x, at.header, at.bottom, 0.034, RULE)
    sheet.across(at.inner, far, at.header, 0.07, SOLID)
    if side > 0:
        x0, x1 = spans[-1]
        middle = at.top + HOURS / 2 * at.hour
        head = at.top - at.header
        sheet.box(x0 + 0.02, middle, x1 - 0.02, middle + head, 0)
        sheet.box(x0 + 0.04, middle + 0.02, x1 - 0.04, middle + head, TINT)
        sheet.across(x0, x1, middle, 0.07, SOLID)


def page(width, height, side):
    """Ink density of one page as an array, rows from the top and columns from the left."""
    at = Layout(width, height)
    sheet = _Sheet(at, side)
    _grid(sheet, side)
    if side > 0:
        first, days, week = MONTH
        pitch = 0.205 * at.scale
        top = at.header - 0.42 * at.scale - 5 * pitch
        _month(sheet, at.outer, top, pitch, first, days, week)
        _month(sheet, at.outer - 8.6 * pitch, top, pitch, (first + days) % 7, 31)
    ink = sheet.density()
    return ink[:, ::-1] if side < 0 else ink
