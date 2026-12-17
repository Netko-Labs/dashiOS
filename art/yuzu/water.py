"""Shape keys for moving water and ripples around floating objects."""

from studio import *


def surface_waves(color, level, rough=0.18, strength=1.0, width=22, depth=21):
    pool = mat("Water", color, rough, 0.48, coat=0.14)
    surface(pool)["IOR"].default_value = 1.34
    ob = grid("Surface", pool, 150, 236, lambda u, v: ((u - 0.5) * width, (v - 0.5) * depth, 0), (0, 0, level))
    rest = ob.shape_key_add(name="Calm")
    for i in range(2):
        key = ob.shape_key_add(name=["Current", "Swell"][i])
        key.slider_min = -1
        for v, src in zip(key.data, rest.data):
            x, y, z = src.co
            a = tau * i / 4
            v.co.z = strength * (
                0.011 * sin(10 * y - 1.2 * x + 1.4 * sin(2 * x + y) + a)
                + 0.009 * sin(13 * y + 1.8 * x + sin(4 * x + 2 * y) - a)
                + 0.016 * sin(5 * y + 0.3 * x + 0.55 * sin(x) + a)
            )
        animate(key, "value", lambda t: cos(3 * t - i * pi / 2))
    return ob


def ring(parent, at, r, ink, stretch=1.0):
    root = group("Ripple", at, parent)
    curve(
        "Water line",
        [(r * cos(i * tau / 96), r * stretch * sin(i * tau / 96), 0) for i in range(96)],
        0.011,
        ink,
        root,
        loop=True,
    )
    return root
