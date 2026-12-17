"""Yuzu leaves fold at the midrib. Fruit and leaf share a stalk."""

from studio import *

bark = mat("Cinnamon bark", "653622", 0.56, grain=35)
leaves = [mat("Yuzu leaf", c, 0.38, coat=0.14) for c in ("4e942f", "267445", "95bf46", "074a39")]
veins = mat("Stem", "87a547")
peel = mat("Yuzu zest", "ff9c03", 0.38, grain=92, coat=0.21)
noise = node(peel, "TexVoronoi", -560, 240)
noise.inputs["Scale"].default_value = 62
noise.inputs["Randomness"].default_value = 0.91
wire(
    peel,
    ramp(peel, noise.outputs[0], [(0.06, "d26b00"), (0.21, "ffa200"), (0.83, "ffba09")]),
    surface(peel)["Base Color"],
)


def leaf(parent, at, size, rot):
    base = group("Leaf", at, parent)
    base.rotation_euler = rot

    def blade(u, v):
        k = 2 * v - 1
        return (
            size * u,
            0.28 * size * k * sin(pi * u) ** 0.86,
            size * (0.19 * sin(pi * u) - 0.09 * u + 0.084 * abs(k) * sin(pi * u)),
        )

    grid("Folded blade", choice(leaves), 18, 8, blade, parent=base)
    curve(
        "Midrib",
        [blade(i / 15, 0.5) for i in range(16)],
        0.009 * size,
        veins,
        base,
        weights=[1 - i / 16 for i in range(16)],
    )
    for s in (-1, 1):
        for i in range(1, 6):
            curve(
                "Vein",
                [blade(i * 0.122 + k * 0.03, 0.50 + s * 0.084 * k) for k in range(6)],
                0.003 * size,
                veins,
                base,
            )


def fruit(parent, at, r):
    stem = group("Yuzu", at, parent)
    stem.scale = (r, r, r)

    def skin(u, v):
        h = pi * u
        radius = sin(h) * (1 + 0.019 * sin(11 * tau * v) * sin(h) ** 2 + 0.024 * cos(3 * tau * v))
        z = 0.945 * cos(h) - 0.102 * exp(-((u / 0.093) ** 2))
        return radius * cos(tau * v), radius * sin(tau * v), z

    grid("Dimpled peel", peel, 48, 88, skin, parent=stem, wrap=True)
    disc("Stalk", (0, 0, 1.015), 0.066, 0.39, bark, stem)
    for i in range(7):
        a = i * tau / 7
        ball(
            "Calyx", (0.114 * cos(a), 0.114 * sin(a), 0.88), (0.188, 0.066, 0.036), veins, stem, (0, 0.14, a), n=16
        )
    leaf(stem, (0, 0, 1.05), 1.27, (0.47, -0.07, 0.29))
    return stem
