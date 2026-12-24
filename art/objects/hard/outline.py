"""Lines the objects are drawn from: profiles, plans and paths, in centimetres."""

import itertools
import math

import numpy as np
from mathutils import Vector

TAU = 2 * math.pi


def rounded(points, closed=False, steps=7):
    """Replaces each corner (x, y, radius) by an arc, with support points next to the arc
    so that the smooth normal of the corner does not bleed over the flat side."""
    pts = [(Vector((p[0], p[1])), p[2] if len(p) > 2 else 0) for p in points]
    out = []
    count = len(pts)
    for i, (here, radius) in enumerate(pts):
        if radius <= 0 or (not closed and i in (0, count - 1)):
            out.append(here)
            continue
        before = pts[i - 1][0] - here
        after = pts[(i + 1) % count][0] - here
        if before.length < 1e-9 or after.length < 1e-9:
            out.append(here)
            continue
        a, b = before.normalized(), after.normalized()
        angle = math.acos(max(-1, min(1, a.dot(b))))
        if angle > math.pi - 1e-3:
            out.append(here)
            continue
        reach = min(radius / math.tan(angle / 2), before.length * 0.49, after.length * 0.49)
        radius = reach * math.tan(angle / 2)
        centre = here + (a + b).normalized() * (radius / math.sin(angle / 2))
        start, end = here + a * reach, here + b * reach
        out.append(here + a * min(reach * 1.22, before.length * 0.5))
        u, v = start - centre, end - centre
        sweep = math.pi - angle
        turn = 1 if u.x * v.y - u.y * v.x > 0 else -1
        for k in range(steps + 1):
            t = turn * sweep * k / steps
            out.append(centre + Vector((u.x * math.cos(t) - u.y * math.sin(t), u.x * math.sin(t) + u.y * math.cos(t))))
        out.append(here + b * min(reach * 1.22, after.length * 0.5))
    clean = [out[0]]
    for p in out[1:]:
        if (p - clean[-1]).length > 1e-5:
            clean.append(p)
    return [(p.x, p.y) for p in clean]


def circle(radius, count=96, centre=(0, 0), start=0.0):
    return [
        (centre[0] + radius * math.cos(start + TAU * i / count), centre[1] + radius * math.sin(start + TAU * i / count))
        for i in range(count)
    ]


def rounded_rect(width, height, radius, steps=12):
    w, h = width / 2, height / 2
    return rounded([(-w, -h, radius), (w, -h, radius), (w, h, radius), (-w, h, radius)], closed=True, steps=steps)


def superellipse(width, height, power, count=160):
    out = []
    for i in range(count):
        c, s = math.cos(TAU * i / count), math.sin(TAU * i / count)
        out.append(
            (
                width / 2 * math.copysign(abs(c) ** (2 / power), c),
                height / 2 * math.copysign(abs(s) ** (2 / power), s),
            )
        )
    return out


def spline(points, per_span=16, closed=False):
    """Centripetal Catmull-Rom through 2D or 3D points."""
    p = [np.array(q, float) for q in points]
    n = len(p)
    spans = n if closed else n - 1
    if not closed:
        p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(spans):
        quad = [p[(i + k - 1) % n] for k in range(4)] if closed else [p[i + k] for k in range(4)]
        t = [0.0]
        for a, b in itertools.pairwise(quad):
            t.append(t[-1] + max(np.linalg.norm(b - a), 1e-9) ** 0.5)
        for s in np.linspace(t[1], t[2], per_span, endpoint=False):
            a1 = (t[1] - s) / (t[1] - t[0]) * quad[0] + (s - t[0]) / (t[1] - t[0]) * quad[1]
            a2 = (t[2] - s) / (t[2] - t[1]) * quad[1] + (s - t[1]) / (t[2] - t[1]) * quad[2]
            a3 = (t[3] - s) / (t[3] - t[2]) * quad[2] + (s - t[2]) / (t[3] - t[2]) * quad[3]
            b1 = (t[2] - s) / (t[2] - t[0]) * a1 + (s - t[0]) / (t[2] - t[0]) * a2
            b2 = (t[3] - s) / (t[3] - t[1]) * a2 + (s - t[1]) / (t[3] - t[1]) * a3
            out.append((t[2] - s) / (t[2] - t[1]) * b1 + (s - t[1]) / (t[2] - t[1]) * b2)
    if not closed:
        out.append(p[-2])
    return np.array(out)


def resample(path, step):
    path = np.asarray(path, float)
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    count = max(2, math.ceil(lengths[-1] / step) + 1)
    at = np.linspace(0, lengths[-1], count)
    return np.stack([np.interp(at, lengths, path[:, k]) for k in range(path.shape[1])], axis=1)
