"""Fried egg laid over whatever is underneath."""

import numpy as np
from scipy.ndimage import gaussian_filter

from . import _food as food
from . import _kit as k


def _white():
    s = k.Shader("egg.white")
    crisp, thin = s.attr("crisp"), s.attr("thin")
    fine = s.noise(70, 6, 0.65, 0.4)
    color = s.mix(s.noise(10, 4), (0.7, 0.645, 0.535), (0.77, 0.725, 0.635))
    color = s.mix(s.mul(thin, 0.5), color, (0.5, 0.4, 0.22))
    burn = s.add(crisp, s.math("MULTIPLY_ADD", fine, 0.9, -0.45))
    color = s.mix(s.step(burn, 0.25, 0.7), color, (0.42, 0.2, 0.045))
    color = s.mix(s.step(burn, 0.6, 1.0), color, (0.1, 0.032, 0.008))
    rough = s.add(s.step(s.noise(16, 4), 0.35, 0.65, 0.16, 0.36), s.mul(crisp, 0.12))
    s.set(
        Base_Color=color,
        Roughness=rough,
        Coat_Weight=0.5,
        Coat_Roughness=0.08,
        Normal=s.bump(s.add(s.noise(45, 5, 0.6), s.mul(fine, s.mul(crisp, 1.5))), 0.16, 0.006),
    )
    s.scatter(s.step(crisp, 0.2, 0.7, 0.6, 0.15), (1.0, 0.95, 0.85), 0.022)
    return s.mat


def _yolk():
    s = k.Shader("egg.yolk")
    veil = s.attr("veil")
    cloud = s.noise(12, 4, 0.55, 0.5)
    color = s.mix(cloud, (0.6, 0.17, 0.01), (0.74, 0.26, 0.018))
    color = s.mix(
        s.step(s.add(veil, s.math("MULTIPLY_ADD", s.noise(22, 5), 0.8, -0.4)), 0.3, 0.95, 0, 0.6),
        color,
        (0.66, 0.42, 0.2),
    )
    s.set(
        Base_Color=color,
        Roughness=s.step(cloud, 0.3, 0.7, 0.16, 0.3),
        Coat_Weight=0.6,
        Coat_Roughness=0.07,
        Normal=s.bump(s.add(s.noise(34, 5, 0.6), s.mul(s.noise(9, 2), 1.2)), 0.1, 0.006),
    )
    s.scatter(0.8, (1.0, 0.42, 0.06), 0.05)
    return s.mat


def _around(seed, n=900):
    a = np.linspace(0, k.TAU, n, endpoint=False)
    points = np.stack([np.cos(a), np.sin(a), a * 0 + seed], 1)
    return a, lambda f, o, octaves=3: k.fbm(points * f + o * 3.3, octaves, seed=seed + o)


def outline(radius, seed):
    a, ring = _around(seed)
    return a, radius * (1 + 0.32 * ring(0.9, 0) + 0.12 * ring(3.1, 1) + 0.035 * ring(11, 2) + 0.02 * ring(30, 3))


def fried_egg(collection, pile, center, radius=0.46, seed=1, yolk=0.2, offset=(0.05, 0.03), parent=None):
    """The white follows the ground softly; edges are thin, lifted and browned. Raises `pile`."""
    _, ring = _around(seed)
    a, edge = outline(radius, seed)
    n, rings = len(a), 190
    x, y, q = food.disc(center, (a, edge), rings, 0.7)
    flat = np.stack([x, y, x * 0 + seed], -1).reshape(-1, 3)
    noise = lambda f, o, octaves=4: k.fbm(flat * f, octaves, seed=seed + o).reshape(x.shape)
    far = (1 - q) * edge[:, None]

    broad = gaussian_filter(pile.h, 0.055 / pile.cell)
    broad = np.maximum(broad, gaussian_filter(pile.h, 0.014 / pile.cell) + 0.004)
    under = food.sample(pile, gaussian_filter(broad, 0.012 / pile.cell), x, y)
    thick = 0.014 + 0.018 * k.smoothstep(0, 0.035, far) + 0.022 * k.smoothstep(0.05, 0.22, far)
    thick = thick * (1 + 0.3 * noise(6, 4))
    # Blisters from hot oil, denser towards the rim.
    rng = np.random.default_rng(seed)
    rim = k.smoothstep(0.17, 0.01, far)
    pop = np.zeros_like(x)
    for _ in range(190):
        g, t = rng.uniform(0, k.TAU), rng.beta(5, 1.3) * radius * 1.15
        r = rng.uniform(0.005, 0.024) * (0.6 + 0.5 * t / radius)
        bump = np.maximum(1 - ((x - center[0] - t * np.cos(g)) ** 2 + (y - center[1] - t * np.sin(g)) ** 2) / r**2, 0)
        pop = np.maximum(pop, bump**0.7 * r * rng.uniform(0.2, 0.7))
    thick += pop * (0.35 + 0.65 * rim)
    curl = 0.03 * k.smoothstep(0.06, 0.0, far) * np.clip(0.5 + 1.4 * ring(2.2, 7), 0, 1.4)[:, None]
    z = under + thick + curl
    # The cut rim folds under itself.
    z[:, -1] -= 0.016
    x[:, -1] -= np.cos(a) * 0.004
    y[:, -1] -= np.sin(a) * 0.004
    ox, oy = x - center[0] - offset[0], y - center[1] - offset[1]
    yd = np.hypot(ox, oy) / yolk
    z += 0.022 * np.exp(-(((yd - 1.02) / 0.14) ** 2)) * (1 + 0.25 * noise(3, 8))
    patchy = np.clip(0.55 + 1.6 * ring(1.4, 5), 0, 1.25)[:, None]
    crisp = np.clip(
        k.smoothstep(0.055, 0.0, far) * patchy
        + 0.55 * rim * patchy * np.maximum(noise(18, 6), 0)
        + 3 * pop * rim * patchy,
        0,
        1,
    )
    thin = k.smoothstep(0.045, 0.02, thick)
    k.mesh_object(
        collection,
        "egg.white",
        np.stack([x, y, z], -1).reshape(-1, 3),
        k.grid_faces(n, rings, close_u=True),
        _white(),
        {"crisp": crisp.ravel(), "thin": thin.ravel()},
        parent=parent,
    )

    v, f = k.cube_sphere(48)
    top = v[:, 2] > -0.6
    # It slumps: flatter on top, wider at the foot, never a perfect circle.
    dome = np.stack([v[:, 0] * 1.03, v[:, 1] * 0.96, np.where(v[:, 2] > 0, v[:, 2] * 0.56, v[:, 2] * 0.35)], 1) * yolk
    dome *= 1 + 0.05 * k.fbm(v * 1.2 + seed, 2, seed=seed)[:, None]
    base = float(z[yd < 0.8].mean())
    dome += np.array([center[0] + offset[0], center[1] + offset[1], base + 0.004])
    veil = np.clip(k.smoothstep(0.6, 0.1, v[:, 2]) * 0.9 + 0.7 * k.fbm(v * 1.6 + 3, 3, seed=seed + 4), 0, 1)
    k.mesh_object(collection, "egg.yolk", dome, f[top[f].all(1)], _yolk(), {"veil": veil}, parent=parent)
    share = food.inside_share(pile, center, (a, edge))
    pile.h = np.where(share < 1, np.maximum(pile.h, broad + 0.04), pile.h)
