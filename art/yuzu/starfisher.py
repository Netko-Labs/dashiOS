"""A moonlit humpback. The tail bends as two travelling shape keys."""

from horizon import *

sky(
    tone(["ffaba4", "d58ab0", "815eae", "303679", "0a164d"], ["74457f", "403872", "182565", "091137", "040924"]),
    (-4.85, 2.16, 0.74),
    174,
)
ambient(tone("eed6ff", "86b5f7"), tone(0.48, 0.27))
light("Moon", (-4, -4, 7), "fff0c9", tone(1300, 740), 5, (1, 0, 1))
light("Pink horizon", (3, 3, 6), "ffb590", tone(1950, 1050), 4, (2, 0, 1))
light("Blue bounce", (2, -4, -2), "88cfff", tone(220, 125), 4, (1, 0, 2))
cloudbank(-1.96, 4.3, mat("Pink mist", tone("ffb4c6", "9f74ad"), 0.69, glow=0.16), 10, 0.3, 1)
cloudbank(-3.37, -1.6, mat("Moonlit mist", tone("b3bce9", "546498"), 0.6, glow=0.06), 11, 0.57, 2)

stars = mat("Starlight", "ffcd70", 0.23, 0.34, glow=1.26)
pearl = mat("Pearl", "fff0d2", 0.37, 0.09, 0.064, 0.18)
blue = gradient("Sapphire", [(0, "203772"), (0.4, "436da7"), (0.79, "719ed2"), (1, "bbdcff")], rough=0.3)
brass = mat("Gilt edge", "ffb85d", 0.24, 0.6, 0.23)
dark = mat("Indigo", "060d26", 0.13, 0.21, coat=0.93)
for j in range(22):
    root = group("Pulsar", (rand(-8, 8), rand(1, 5), rand(-1.2, 4.85)))
    if (root.location.x + 4.85) ** 2 + (root.location.z + root.location.y * 0.25 - 3.16) ** 2 < 1:
        continue
    sparkle(root, (0, 0, 0), rand(0.066, 0.17), stars)
    animate(root, "scale", lambda t: (0.31 + 0.97 * (0.5 + 0.5 * sin(t * 2 + j)) ** 4,) * 3)

whale = group("Megaptera")
move(whale, lambda t: (1.6 + 0.32 * cos(t), 0.35 * sin(t), 1.21 + 0.286 * sin(t - 0.4)))
turn(whale, lambda t: (0.18 + 0.13 * sin(t), 0.126 + 0.071 * cos(t), -0.087 + 0.118 * sin(t)))


def back(x):
    return 0.69 * max(0, (x - 1.02) / 2.65) ** 2


def profile(u):
    return 0.05 * u + 1.49 * (sin(pi * u**0.68) ** 0.59) * (1 - 0.73 * u**1.22)


def flank(u, v):
    x = -3.31 + 6.97 * u
    r = profile(u)
    return x, r * 0.942 * cos(v), back(x) + r * sin(v)


def flex(o):
    base = o.shape_key_add(name="Rest")
    for j in range(2):
        bend = o.shape_key_add(name=["Upstroke", "Follow through"][j])
        bend.slider_min = -1
        for v, rest in zip(bend.data, base.data):
            p = o.matrix_local @ rest.co
            h = max(0, (p.x - 0.59) / 3.15)
            v.co.z += 0.47 * h**1.7 * sin(h * 1.7 + j * pi / 2)
        animate(bend, "value", lambda t: cos(2 * t - j * pi / 2))


bpy.context.view_layer.update()
flex(grid("Dorsum", blue, 80, 52, lambda u, v: flank(u, pi * 1.045 - v * pi * 1.09), parent=whale))
flex(grid("Belly", pearl, 80, 42, lambda u, v: flank(u, pi * 1.045 + v * pi * 0.91), parent=whale))
for s in [-1, 1]:

    def fluke(u, v):
        k = (v - 0.5) * 2
        span = sin(pi * (0.04 + 0.96 * u)) ** 0.66
        return (
            3.54 + 1.15 * u - 0.49 * k * span,
            s * (1.6 * u - 0.2 * span * k),
            0.64 + 0.6 * u + 0.17 * span + s * 0.42 * span * k,
        )

    blade = grid("Flukes", blue, 24, 14, fluke, parent=whale)
    blade.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.075
    flex(blade)
    arm = group("Pectoral", (-0.86, s * 0.79, -0.017), whale)
    turn(arm, lambda t: (s * (0.26 * sin(2 * t - 1.05) - 0.24), 0.19, 0))

    def fin(u, v):
        k = v * 2 - 1
        span = sin(pi * (0.14 + 0.86 * u)) ** 0.75
        return 2.02 * u + k * 0.62 * span, s * (u * 1.86 - 0.18 * k * span), -0.43 * sin(pi * u) + 0.25 * k * span

    blade = grid("Long fin", blue, 32, 15, fin, parent=arm)
    blade.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.066
    curve("Gold seam", [fin(i / 40, 0) for i in range(41)], 0.022, brass, arm)
    for j in range(9):
        a = pi * (1.08 + 0.04 * j)
        if s > 0:
            a = 3 * pi - a
        pts = [flank(0.013 + (0.48 - 0.023 * j) * i / 50, a + 0.11 * sin(i * pi / 50)) for i in range(51)]
        curve("Ventral pleat", pts, 0.011, brass, whale, weights=[sin(pi * i / 50) ** 0.56 for i in range(51)])
    eye = flank(0.244, pi - 0.09 if s < 0 else 0.09)
    ball("Eye ring", eye, 0.116, brass, whale)
    ball("Eye", (eye[0], eye[1] + s * 0.036, eye[2]), 0.105, dark, whale)
    ball("Catchlight", (eye[0] - 0.047, eye[1] + s * 0.13, eye[2] + 0.036), 0.024, pearl, whale)
for i in range(138):
    p = flank(rand(0.065, 0.58), rand(pi * 0.44, pi * 0.903))
    ball("Celestial speckle", p, rand(0.009, 0.034), stars if i % 5 == 1 else pearl, whale, n=10)
