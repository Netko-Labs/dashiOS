"""A hot spring surrounded by snowy pines, with a stone tōrō."""

from horizon import *
from water import surface_waves, ring
from botany import fruit

sky(
    tone(["eecfbb", "ffd8a8", "f4c992", "88b3ca", "386998"], ["987886", "5c5b88", "333c6a", "1e274d", "0a152e"]),
    (-4.18, 2.96, 0.82),
)
softbox()
light("Snow bounce", (1, -4, 3), tone("ffdda7", "ffb872"), tone(72, 231), 3, (1, 0, 0.61))
mountains(1.58, 0.89, [("635b7e", "f0c6c0"), ("475778", "adb4cb"), ("42506b", "818fa4")])
pool = surface_waves(tone("469394", "1b4c65"), -0.46, 0.15, 0.42, depth=21)
pool.location.y = -4
snow = mat("Soft snow", "e2f2ff", 0.69, glow=0.17)
pine = mat("Spruce", "0c4240", 0.66)
stone = mat("Granite", "3c4951", 0.62, grain=37)
glow = mat("Paper screen", "ffa53b", glow=4.32)
for i in range(23):
    x = rand(-10, 10)
    y = rand(4.7, 6.8)
    h = rand(1.94, 4.21)
    if -5.32 < x < -3.17:
        h *= 0.62
    for j in range(4):
        z = -0.28 + j * 0.186 * h
        r = h * (0.2 - 0.022 * j)

        def tree(u, v):
            a = tau * v
            w = (1 - u) ** 1.5 * r * (1 + 0.091 * cos(a * 7))
            return w * cos(a), w * sin(a), z + u * h * 0.47 + 0.096 * cos(5 * a) * (1 - u)

        grid("Spruce", pine, 7, 22, tree, (x, y, 0), wrap=True)
        grid("Fresh snow", snow, 7, 22, tree, (x, y, 0.118), wrap=True)
for i in range(30):
    x = rand(-9, 9)
    y = rand(2.49, 4.59)
    r = rand(0.63, 1.48)
    ball("Hot stone", (x, y, -0.46), (r, r * 0.815, r * 0.68), stone)
    ball("Snow cap", (x, y, -0.36 + r * 0.37), (r * 0.91, r * 0.71, r * 0.341), snow)
for s in [-1, 1]:
    for i in range(5):
        x = s * rand(6.79, 9.17)
        y = rand(-3.4, 1.8)
        r = rand(0.7, 1.52)
        ball("Bank", (x, y, -0.62), (r, r * 0.8, r * 0.72), stone)
        ball("White cap", (x, y, -0.46 + r * 0.31), (r * 0.97, r * 0.72, r * 0.32), snow)

lantern = group("Stone lantern", (-5.1, 1.58, -0.52))
disc("Foot", (0, 0, 0.23), 0.63, 0.48, stone, lantern, b=0.12)
disc("Stem", (0, 0, 0.82), 0.19, 1.21, stone, lantern)
disc("Base", (0, 0, 1.41), 0.54, 0.18, stone, lantern, b=0.05)
box("Light", (0, 0, 1.81), (0.62, 0.63, 0.77), glow, 0.06, lantern)
for x in [-0.33, 0.33]:
    for y in [-0.33, 0.33]:
        rod("Slat", (x, y, 1.43), (x, y, 2.24), 0.059, stone, lantern)
disc("Roof", (0, 0, 2.25), 0.81, 0.173, stone, lantern, b=0.07)
ball("Snow", (0, 0, 2.375), (0.79, 0.78, 0.21), snow, lantern)
ball("Finial", (0, 0, 2.574), 0.172, stone, lantern)
light("Lantern", (-5.04, 0.93, 1.38), "ff9831", 117, 0.48)

animal = group("Capybara")
move(animal, lambda t: (2.15 + 0.13 * sin(t), -0.84 + 0.15 * cos(t), 0.65 + 0.078 * cos(2 * t)))
turn(animal, lambda t: (0.017 * cos(t * 2), 0.024 * sin(2 * t), 0.405 + 0.057 * cos(t)))
fur = mat("Chestnut", "ae572e", 0.78, grain=167)
velvet = mat("Cocoa", "5d2c25", 0.78, grain=110)
ink = mat("Espresso", "26101a", 0.32)
peach = mat("Inner ear", "e58a64", 0.64)
gold = mat("Whisker", "ffd79a", 0.5)
surface(fur)["Sheen Weight"].default_value = 0.18
ball("Back", (1.71, 0, -1.23), (2.1, 1.45, 1.33), fur, animal, n=60)
ball("Head", (0, 0, 0.025), (1.78, 1.623, 1.755), fur, animal, n=72)
ball("Jowls", (-1.07, 0, -0.401), (1.19, 1.451, 1.137), fur, animal, n=60)
ball("Velvet nose", (-1.882, 0, -0.42), (0.767, 1.006, 0.866), velvet, animal, n=64)
for s in [-1, 1]:
    ear = group("Ear", (0.61, 1.03 * s, 1.092), animal)
    turn(ear, lambda t: (-0.27 * s + 0.187 * s * max(0, cos(t * 2 + s)) ** 23, 0.20, -0.23 * s))
    ball("Ear", (0, 0, 0.226), (0.229, 0.337, 0.428), velvet, ear, n=32)
    ball("Inner ear", (-0.145, 0, 0.24), (0.104, 0.257, 0.311), peach, ear, n=32)
    ball("Nostril", (-2.472, s * 0.442, -0.149), (0.134, 0.127, 0.088), ink, animal, (0, 0.42, 0))

    def lid(x):
        z = 0.18 + 0.141 * x * x
        a = -0.924 + 0.39 * x
        return a, s * (1.63 * sqrt(1 - (a / 1.78) ** 2 - ((z - 0.025) / 1.755) ** 2)), z

    curve(
        "Sleeping eye",
        [lid(i / 20) for i in range(-20, 21)],
        0.052,
        ink,
        animal,
        weights=[1 - 0.81 * (i / 21) ** 4 for i in range(-20, 21)],
    )
    for j in range(3):
        z = -0.54 + 0.142 * j
        curve(
            "Whisker",
            [
                (
                    -2.24 + 0.774 * k / 20,
                    s * (0.886 + 0.44 * k / 20),
                    z + 0.12 * (j - 1) * k / 20 + 0.07 * sin(pi * k / 20),
                )
                for k in range(21)
            ],
            0.014,
            gold,
            animal,
            weights=[1 - k / 22 for k in range(21)],
        )
curve(
    "Smile",
    [(-2.661 + 0.171 * (i / 18) ** 2, 0.644 * i / 18, -0.53 + 0.138 * (i / 18) ** 2) for i in range(-18, 19)],
    0.037,
    ink,
    animal,
)
citrus = fruit(animal, (0.024, 0, 2.275), 0.586)
turn(citrus, lambda t: (0.047 * cos(t * 2), 0.096 * sin(2 * t - 0.43), -0.34 + 0.073 * cos(t)))
for i, (x, y, r) in enumerate([(-2.66, -4.32, 0.395), (-3.76, -3.03, 0.293), (5.13, -5.21, 0.331)]):
    f = fruit(None, (x, y, -0.36), r)
    move(f, lambda t: (x + 0.18 * cos(t + i), y + 0.12 * sin(t), -0.43 + 0.06 * sin(3 * t + i)))
    turn(f, lambda t: (0.27 * cos(2 * t + i), 0.19 * sin(t + i), i + 0.32 * sin(t)))
foam = mat("Foam", "a6ddd6", 0.37, 0.13, 0.13)
for i in range(3):
    ripple = ring(None, (2.57, -0.76, -0.441), 2.89 + 0.51 * i, foam, 0.68)
    animate(ripple, "scale", lambda t: (1 + 0.053 * sin(2 * t - i), 1 + 0.08 * sin(2 * t - i), 1))
for i in range(114):
    x, y, z = rand(-9, 9), rand(-7.6, 5.8), rand(0, 1)
    r = rand(0.018, 0.059) if y > -4 else rand(0.035, 0.09)
    flake = ball("Snowflake", (x, y, 0), r, snow, n=10)
    move(
        flake,
        lambda t: (x + 0.63 * sin(t + i), y + 0.29 * cos(2 * t + i), 8.0 - 8.68 * ((z + t / tau) % 1)),
        frames,
    )
