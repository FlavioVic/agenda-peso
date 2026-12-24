"""Paints the table: a slab of oiled soapstone, 76 cm square, as colour, roughness and relief maps.

Honed stone is almost flat. What the eye reads as stone is colour (cloudy mineral, crystals, pale
veins), a sheen that changes from place to place, and hairline scratches. The relief is kept near
zero on purpose: any visible bump turns it into plaster.
"""

import hashlib
import os
from pathlib import Path

import cv2
import numpy as np

SIZE_CM = 76
CACHE = Path("/home/user/render/cache")
GRAIN = -0.42  # direction of the bedding, radians

# Start of each main vein in centimetres from the middle of the slab, heading, and weight. The first one
# runs behind the text of a wide picture and comes out under the objects: it ties the two halves together.
VEINS = [
    ((-59, 21.5), -0.30, 1.0),
    ((-30, 38), -0.62, 0.7),
    ((-38, -6), -0.36, 0.8),
    ((2, 38), -0.95, 0.55),
    ((-38, -27), -0.22, 0.6),
    ((20, 38), -0.50, 0.45),
]


class _Field:
    def __init__(self, px: int, seed: int):
        self.px = px
        self.scale = px / SIZE_CM
        self.rng = np.random.default_rng(seed)
        axis = np.arange(px, dtype=np.float32)
        self.column, self.row = np.meshgrid(axis, axis)
        self.x = (self.column + 0.5) / self.scale - SIZE_CM / 2
        self.y = SIZE_CM / 2 - (self.row + 0.5) / self.scale
        freq = np.fft.fftfreq(px, 1 / px).astype(np.float32) / SIZE_CM
        self.fx, self.fy = np.meshgrid(freq[: px // 2 + 1], -freq)

    def noise(self, cell_cm: float, slope=1.6, stretch=1.0, angle=0.0, cut_cm=0.0) -> np.ndarray:
        """Tiling noise with mean 0 and deviation 1; `cell_cm` is the size of the largest shapes."""
        c, s = np.cos(angle), np.sin(angle)
        along = (self.fx * c + self.fy * s) * stretch
        across = -self.fx * s + self.fy * c
        radius = np.hypot(along, across)
        gain = 1 / (1 + (radius * cell_cm) ** 2) ** (slope / 2 + 0.5)
        if cut_cm:
            gain *= np.exp(-((radius * cut_cm) ** 2))
        gain[0, 0] = 0
        white = np.fft.rfft2(self.rng.standard_normal((self.px, self.px), dtype=np.float32))
        field = np.fft.irfft2(white * gain, s=(self.px, self.px)).astype(np.float32)
        return field / field.std()

    def warp(self, field: np.ndarray, dx: np.ndarray, dy: np.ndarray) -> np.ndarray:
        """Displace a field by centimetres, wrapping at the border."""
        columns = (self.column + dx * self.scale) % self.px
        rows = (self.row - dy * self.scale) % self.px
        return cv2.remap(field, columns, rows, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)

    def blur(self, field: np.ndarray, radius_cm: float) -> np.ndarray:
        return cv2.GaussianBlur(field, (0, 0), radius_cm * self.scale)

    def to_px(self, points: np.ndarray) -> np.ndarray:
        return np.stack([(points[:, 0] + SIZE_CM / 2) * self.scale, (SIZE_CM / 2 - points[:, 1]) * self.scale], 1)


def _smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _walk(rng, start, heading: float, length: float, wander: float) -> np.ndarray:
    """A crack's path: it keeps its heading, drifts, and now and then takes a short jog."""
    step = 0.22
    points, turn, pull = [np.array(start, float)], 0.0, 0.0
    for _ in range(int(length / step)):
        pull = 0.9 * pull + rng.normal(0, 0.09)
        turn = 0.93 * turn + rng.normal(0, 0.055 * wander)
        jog = rng.normal(0, 0.9) if rng.random() < 0.06 else 0
        angle = heading + turn + pull + jog
        points.append(points[-1] + step * np.array([np.cos(angle), np.sin(angle)]))
    return np.array(points)


def _draw(canvas, field: _Field, path, strength, thickness_cm) -> None:
    """Paint a path whose strength and thickness vary point by point."""
    px = np.round(field.to_px(path) * 16).astype(np.int32)
    for a, b, value, width in zip(px, px[1:], strength, thickness_cm):
        if value > 0.02:
            line = max(1, round(float(width) * field.scale))
            cv2.line(canvas, tuple(map(int, a)), tuple(map(int, b)), float(value), line, cv2.LINE_AA, 4)


def _life(rng, count: int, floor=0.0) -> np.ndarray:
    """A slow random curve from 0 to 1 that fades at both ends."""
    knots = rng.random(max(4, count // 14))
    curve = np.interp(np.linspace(0, 1, count), np.linspace(0, 1, len(knots)), knots)
    ends = np.minimum(1, np.minimum(np.arange(count), np.arange(count)[::-1]) / max(4, count * 0.12))
    return (floor + (1 - floor) * _smooth(0.15, 0.85, curve)) * ends


def _veins(f: _Field) -> tuple[np.ndarray, np.ndarray]:
    """Talc veins: a few long ones, hairs that split from them, and loose hairs in between."""
    rng = f.rng
    # OpenCV only antialiases 8-bit images.
    main, hair = np.zeros((f.px, f.px), np.uint8), np.zeros((f.px, f.px), np.uint8)
    for start, heading, weight in VEINS:
        path = _walk(rng, start, heading, 95, 1.0)
        life = _life(rng, len(path), 0.12)
        _draw(main, f, path, 255 * weight * life, 0.016 + 0.075 * weight * life**2 * rng.random(len(path)) ** 0.5)
        for index in rng.integers(0, len(path) - 1, 11):
            angle = heading + rng.choice([-1, 1]) * rng.uniform(0.25, 0.8)
            twig = _walk(rng, path[index], angle, rng.uniform(2, 13), 1.6)
            _draw(hair, f, twig, 200 * weight * _life(rng, len(twig), 0.2), np.full(len(twig), 0.012))
    for _ in range(60):
        path = _walk(
            rng,
            rng.uniform(-38, 38, 2),
            GRAIN + rng.choice([0, 0.55, -0.5]) + rng.normal(0, 0.15),
            rng.uniform(2, 14),
            1.4,
        )
        _draw(hair, f, path, rng.uniform(30, 110) * _life(rng, len(path)), np.full(len(path), 0.012))
    jitter = [f.noise(0.5, 1.4) * 0.018 for _ in range(2)]
    return tuple(f.warp(f.blur(c.astype(np.float32) / 255, 0.015), *jitter) for c in (main, hair))


def _scratches(f: _Field, count: int, length_cm) -> np.ndarray:
    """Hairlines left by use: slightly curved, most of them along one or two habits of the hand."""
    rng = f.rng
    canvas = np.zeros((f.px, f.px), np.float32)
    for _ in range(10):
        layer = np.zeros((f.px, f.px), np.uint8)
        for _ in range(count // 10):
            start = rng.uniform(0, f.px, 2)
            heading = rng.choice([0.35, 0.42, 1.9, 2.6]) + rng.normal(0, 0.28)
            length = rng.uniform(*length_cm) * f.scale * rng.random() ** 0.8
            bend = rng.normal(0, 0.22)
            steps = np.linspace(0, 1, 14)
            offsets = np.stack([np.cos(heading + bend * steps), np.sin(heading + bend * steps)], 1)
            path = start + offsets * (steps * length)[:, None]
            cv2.polylines(layer, [np.round(path * 16).astype(np.int32)], False, 255, 1, cv2.LINE_AA, 4)
        canvas = np.maximum(canvas, layer.astype(np.float32) / 255 * rng.uniform(0.15, 1) ** 1.6)
    return canvas * _smooth(-1.2, 0.8, f.noise(4, 1.4))


def _ring(f: _Field, center, radius: float) -> np.ndarray:
    """The mark a wet glass left some other day; it never closes."""
    r = np.hypot(f.x - center[0], f.y - center[1]) + f.noise(3, 2) * 0.03
    line = np.exp(-(((r - radius) / 0.09) ** 2)) + 0.35 * np.exp(-(((r - radius + 0.35) / 0.22) ** 2))
    return line * _smooth(-0.9, 0.9, f.noise(5, 1.6))


def soapstone(px: int = 4096, seed: int = 11) -> dict[str, np.ndarray]:
    f = _Field(px, seed)
    flow = [f.noise(22, 2.2) * 1.3 + f.noise(2.5, 1.8) * 0.10 for _ in range(2)]
    bedding = f.warp(f.noise(5, 1.15, 5.5, GRAIN), *flow)
    cloud = f.noise(18, 1.9, 1.8, GRAIN)
    mottle = f.noise(0.9, 0.9, 1.6, GRAIN, 0.03)
    fine = f.noise(0.12, 0.8, 1.4, GRAIN, 0.02)
    crystal = _smooth(1.2, 2.3, f.noise(0.15, 1.2, 2.0, GRAIN, 0.04))
    talc = _smooth(1.9, 3.0, f.noise(0.10, 1.0, 2.4, GRAIN, 0.035))
    tone = 0.034 * np.exp(0.17 * bedding + 0.13 * cloud + 0.10 * mottle + 0.13 * fine) * (1 - 0.42 * crystal)

    main, hair = _veins(f)
    cloudy = 0.45 + 0.55 * _smooth(-1.4, 1.2, f.noise(0.5, 1.2))
    vein = np.clip(main * 0.58 + hair * 0.45, 0, 1) * cloudy
    halo = f.blur(main, 0.30)
    scratch = _scratches(f, 900, (1, 8))
    ring = _ring(f, (10, -5), 3.6)
    dust = _smooth(3.5, 4.2, f.noise(0.07, 0.6, 1, 0, 0.03))

    slate, moss, pale = (np.array(c, np.float32) for c in ([1.0, 1.0, 1.0], [0.93, 1.02, 0.98], [1.0, 1.0, 0.93]))
    tint = _smooth(-1.6, 1.6, f.noise(16, 2, 2, GRAIN))[..., None]
    color = tone[..., None] * (slate * (1 - tint) + moss * tint) * (1 + 1.1 * halo[..., None])
    color = color + vein[..., None] * 0.15 * pale
    color += (talc * 0.024 + scratch * 0.013 + ring * 0.004 + dust * 0.10)[..., None]

    rough = 0.40 + 0.040 * f.noise(8, 1.6) + 0.022 * mottle + 0.028 * bedding - 0.07 * crystal
    rough = rough + 0.10 * vein + 0.14 * scratch + 0.12 * ring + 0.3 * dust
    relief = 0.5 + 0.004 * f.noise(12, 3, cut_cm=3) - 0.010 * scratch - 0.0008 * fine + 0.010 * dust - 0.0015 * crystal
    return {
        "color": np.clip(color, 0.006, 0.4),
        "rough": np.clip(rough, 0.2, 0.9),
        "relief": np.clip(relief, 0, 1),
    }


def maps() -> dict[str, Path]:
    """Files of the current slab, painted again only when this module changes."""
    mark = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()[:10]
    files = {name: CACHE / f"stone-{mark}-{name}.png" for name in ("color", "rough", "relief")}
    if not all(p.exists() for p in files.values()):
        CACHE.mkdir(parents=True, exist_ok=True)
        for name, data in soapstone().items():
            encoded = (data * 65535 + 0.5).astype(np.uint16)
            partial = files[name].with_suffix(f".{os.getpid()}.png")
            cv2.imwrite(str(partial), encoded[..., ::-1] if encoded.ndim == 3 else encoded)
            partial.replace(files[name])
    return files
