"""A Japanese white-eye on a laden bough."""

from horizon import *
from botany import *

sky(
    tone(["ffd783", "ffe09b", "ffedb0", "f4c980", "72b9b4"], ["eb8b5b", "af7664", "414863", "193454", "071c36"]),
    (-4.92, 1.67, 1.12),
    100 if night else 0,
)
mountains(-0.96, 0.62, [("9d8267", "ffca6a"), ("356565", "829667"), ("183b40", "2d6258")])
softbox()
scene.camera.data.dof.aperture_fstop = 5.4
seed(847)
light("Bounce", (2, -5, 2), tone("ffdea3", "90cfff"), tone(350, 240), 4, (2, 0, 1))
branch = group("Spring bough", (8, 0, 1))
turn(branch, lambda t: (0.018 * cos(t), 0.023 * sin(t) + 0.007 * sin(3 * t), 0.026 * cos(t)))


def wood(u):
    return -10.4 * u, 0.26 * sin(u * 6), 1.05 + 1.1 * cos(3.4 * u) + 0.064 * sin(14 * u) + 0.65 * u**6


curve(
    "Bough",
    [wood(i / 100) for i in range(101)],
    0.27,
    bark,
    branch,
    weights=[1 - 0.95 * i / 100 for i in range(101)],
)
for j, u in enumerate([0.15, 0.365, 0.795]):
    at = wood(u)
    r = [1.21, 0.93, 1.05][j]
    g = group("Pendulum", at, branch)
    turn(g, lambda t: (0.15 + 0.08 * cos(t * 2 + j), 0.1 * sin(t + j * 0.6 - 0.55), 0.16 * sin(t + j)))
    rod("Twig", (0, 0, 0), (0, 0, -0.67), 0.058, bark, g)
    fruit(g, (0, 0, -0.66 - r), r)
    leaf(g, (0, 0, -0.28), 1.65, (0.04, -0.27, -2.75))
for i in range(23):
    u = rand(0.035, 0.388) if i % 2 else rand(0.79, 1.0)
    g = group("Sprig", wood(u), branch)
    turn(g, lambda t: (0.04 * cos(2 * t + i), 0.09 * sin(t + i), 0.055 * sin(2 * t + i)))
    a = rand(-1.5, 1.5) + pi * (i % 2)
    leaf(g, (0, 0, 0), rand(1.04, 2.04), (rand(0.24, 0.94), rand(-1.23, 0.6), a))

bird = group("Mejiro", wood(0.576), branch)
olive = mat("Chartreuse down", "a8be35", 0.81, grain=88)
moss = mat("Flight feathers", "586f21", 0.69, grain=72)
buff = mat("Cream", "fff4cd", 0.65, grain=96)
charcoal = mat("Beak", "312422", 0.29)
pupil = mat("Chestnut", "170e0b", 0.08, 0.08, coat=0.7)
feet = mat("Feet", "975c3c")
ball("Breast", (0.13, 0, 0.944), (0.905, 0.687, 0.77), olive, bird, (0, 0.38, 0), 48)
ball("Bib", (-0.10, -0.145, 0.822), (0.713, 0.585, 0.596), buff, bird, (0, 0.20, 0), 40)
tail = group("Fan", (0.64, 0, 0.73), bird)
turn(tail, lambda t: (0, 0.17 + 0.145 * cos(3 * t), 0))
for j in range(5):
    ball("Tail feather", (0.547, 0.088 * (j - 2), 0), (0.854, 0.114, 0.105), moss, tail, (0, 0.08, (j - 2) * 0.092))
for side in [-1, 1]:
    ball("Wing", (0.492, 0.46 * side, 0.94), (0.695, 0.25, 0.439), moss, bird, (0, 0.32, 0))
    for j in range(4):
        ball(
            "Primary",
            (0.421 + j * 0.124, 0.648 * side, 1.13 - j * 0.119),
            (0.433, 0.08, 0.123),
            olive if j < 2 else moss,
            bird,
            (0, 0.29, 0),
        )
    x = side * 0.21
    rod("Leg", (x, 0, 0.08), (x, 0, 0.51), 0.045, feet, bird)
    for i in range(3):
        rod("Toe", (x, 0, 0.15), (x + 0.058 * (i - 1), -0.18, -0.006), 0.03, feet, bird)
head = group("Look", (-0.398, -0.14, 1.391), bird)
turn(head, lambda t: (0.10 * sin(t), -0.07 + 0.107 * sin(t * 2), 0.22 + 0.388 * (0.5 + 0.5 * sin(t - 0.56)) ** 3))
ball("Crown", (0, 0, 0), (0.663, 0.612, 0.623), olive, head, n=48)
for side in [-1, 1]:
    for name, y, z, r, material in [("Eye ring", 0.515, 0.094, 0.208, buff), ("Eye", 0.549, 0.104, 0.168, pupil)]:
        eye = ball(name, (-0.274, y * side, z), (r, 0.095, r), material, head, n=32)
        animate(eye, "scale", lambda t: (r, 0.095, r * (1 - 0.946 * max(0, cos(t * 2 - 2)) ** 160)), 144)
grid(
    "Beak",
    charcoal,
    9,
    16,
    lambda u, v: (-0.53 - 0.469 * u, 0.171 * (1 - u) * cos(tau * v), -0.062 + 0.123 * (1 - u) * sin(tau * v)),
    parent=head,
    wrap=True,
)
glint = mat("Catchlight", "fff8d8", glow=2)
spark = ball("Catchlight", (-0.327, -0.645, 0.16), 0.037, glint, head, n=16)
animate(spark, "scale", lambda t: (0.032 * (1 - max(0, cos(t * 2 - 2)) ** 42),) * 3, 144)
