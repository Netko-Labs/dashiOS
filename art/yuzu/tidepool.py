"""Porcelain butterfly koi under the lotus flowers."""

from studio import *

camera((0, -6, 25), (0, 0, 0), 16, blur=0.81)
ambient(tone("99e7ff", "72a1d6"), tone(0.46, 0.21))
light("Sunbreak", (3, 3, 8), tone("ffe8c6", "bdf1ff"), tone(1520, 690), 2.9, (2, 0, 0))
light("Reflected sky", (-4, -3, 6), tone("6ce5fd", "0083ff"), 350, 5, (0, 0, -1))
light("Lantern", (6, 1.5, 2.8), "ff9248", tone(36, 108), 1)
bed = mat("Pool • mineral glaze", tone("15747c", "083749"), 0.65)
noise = node(bed, "TexNoise", -990, 320)
noise.inputs["Scale"].default_value = 5.2
noise.inputs["Detail"].default_value = 3
coord = node(bed, "TexCoord", -1210, 240)
wire(bed, coord.outputs["Generated"], noise.inputs[0])
v = node(bed, "TexVoronoi", -720, 280)
v.feature = "DISTANCE_TO_EDGE"
v.inputs["Scale"].default_value = 18
mix = node(bed, "MixRGB", -910, 20)
mix.inputs["Fac"].default_value = 0.12
wire(bed, coord.outputs["Generated"], mix.inputs[1])
wire(bed, noise.outputs["Color"], mix.inputs[2])
wire(bed, mix.outputs[0], v.inputs["Vector"])
pale = tone("248989", "185773")
dark = tone("095B65", "092f4a")
glint = ramp(
    bed,
    v.outputs[0],
    [(0, pale), (0.016, tone("196f74", "104065")), (0.068, dark), (0.35, tone("073e49", "041c2f"))],
)
wire(bed, glint, surface(bed)["Base Color"])
box("Enamel floor", (0, 0, -1.7), (20, 15, 0.3), bed, 0)
pebbles = [mat("Shingle", c, 0.65) for c in ["175263", "0b3747", "155368", "286369", "073549"]]
for i in range(120):
    s = choice([-1, 1])
    x = s * rand(3.5, 9)
    y = rand(-2, 3) + s * (6.5 - abs(x)) * 1.5
    if s > 0 and x < 6:
        continue
    r = rand(0.15, 0.66)
    ball("River stone", (x, y, -1.46), (r * 1.33, r, r * 0.7), choice(pebbles), rot=(0.1, 0.1, rand(-2, 2)))

ivory = mat("Mother of pearl", "fff5d5", 0.24, 0.08, 0.04, 0.34)
black = mat("Sumi", "120f19", 0.13, 0.13)
gold = mat("Old gold", "ffb731", 0.27, 0.58, 0.18)
silk = mat("Butterfly fin", "ffd999", 0.32, 0.16, 0.13, 0.2)
eye = mat("Catchlight", "fffbee", 0.2, glow=1)


def koi(n):
    root = group("Kohaku" if n == 0 else "Tancho")
    root.scale = (1.14, 1.14, 1.14) if not n else (1.0, 1.0, 1.0)

    def swim(t):
        a = pi * n + 0.67 - t
        return (1.94 + 2.52 * cos(a), 2.2 * sin(a), 0.22 + 0.11 * cos(t * 2 + n))

    move(root, swim)
    turn(root, lambda t: (0.13 * cos(4 * t), 0.04 * sin(3 * t), pi * n - 0.905 - t + 0.068 * sin(6 * t)))
    m = mat("Vermilion and porcelain", "fff3de", 0.24, 0.1, 0.048, 0.36, 110)
    tex = node(m, "TexNoise", -770, 450)
    tex.inputs["Scale"].default_value = 3 if not n else 2.3
    tex.inputs["Detail"].default_value = 2.2
    tex.inputs["Distortion"].default_value = 0.4
    red = tone("f13707", "fb3b08") if not n else "eb5006"
    stops = [
        (0.2, "fff5de"),
        (0.48 if not n else 0.55, "fff3dc"),
        (0.5 if not n else 0.57, red),
        (0.67, red),
        (0.69, "141426"),
    ]
    wire(m, ramp(m, tex.outputs[0], stops), surface(m)["Base Color"])

    def spine(x):
        return -0.16 * x * x

    def body(u, v):
        x = 1.32 - 2.68 * u
        r = 0.60 * sin(pi * (u**0.73)) ** 0.55 * (1.08 - 0.47 * u)
        return x, spine(x) + r * cos(tau * v), r * 0.83 * sin(tau * v)

    grid("Curved body", m, 60, 42, body, parent=root, wrap=True)
    for side in (-1, 1):
        for name, x, y, z, r, stock in [
            ("Iris", 0.94, 0.344, 0.152, 0.124, gold),
            ("Pupil", 0.964, 0.375, 0.193, 0.098, black),
            ("Light", 1.001, 0.393, 0.268, 0.026, eye),
        ]:
            ball(name, (x, spine(x) + side * y, z), r, stock, root)
        curve(
            "Barbel",
            [
                (1.26 + 0.11 * sin(pi * u / 15), -0.25 + side * (0.11 + 0.37 * u / 15), -0.02 - 0.1 * u / 15)
                for u in range(16)
            ],
            0.022,
            gold,
            root,
            weights=[1 - i / 16 for i in range(16)],
        )
        for j, (x, w, h) in enumerate([(-1.19, 1.48, 0.82), (0.50, 0.94, 0.65), (-0.6, 0.56, 0.24)]):
            pivot = group(
                "Silk streamer", (x, spine(x) + (0 if j == 0 else (0.415 if j == 1 else 0.27) * side), -0.03), root
            )
            turn(
                pivot,
                lambda t: (
                    0.08 * sin(6 * t + j),
                    0.12 * cos(t * 6 + j),
                    (0.44 if not j else -side * 0.39) + (0.25 if not j else 0.14) * sin(6 * t + j),
                ),
            )

            def fan(u, v):
                length = w * (0.63 + 0.29 * v + 0.16 * sin(pi * v) + 0.011 * cos(v * 5 * pi))
                return (
                    -length * u,
                    side * h * (u * (v * 0.82 + 0.05) + 0.27 * sin(pi * u) * v) - 0.25 * u * u * w,
                    0.12 * sin(pi * u + v * 2) * u + 0.018 * cos(10 * pi * v) * u,
                )

            grid("Fins", ivory if j == 0 else silk, 18, 32, fan, parent=pivot)
            for k in range(1, 10):
                curve(
                    "Fin ray",
                    [fan(i / 16, k / 10) for i in range(17)],
                    0.007,
                    gold,
                    pivot,
                    weights=[1 - i / 17 for i in range(17)],
                )
    for row in range(-2, 3):
        for k in range(8):
            u = 0.36 + k * 0.059 + (row % 2) * 0.025
            pts = [body(u + 0.018 * cos(i * 0.21), 0.25 + row * 0.07 + 0.034 * sin(i * 0.21)) for i in range(-7, 8)]
            curve("Scale", [(x, y, z + 0.004) for x, y, z in pts], 0.0065, gold, root)


koi(0)
koi(1)

# Waxy pads, dew beads and cupped petals above the swimmers.
leaf = gradient("Celadon", [(0, "153f38"), (0.43, "347c4c"), (1, "a7ce63")], 2, rough=0.31)
edge = mat("Chartreuse rim", "b7dc77", 0.44)
vein = mat("Leaf veins", "729849")
dew = mat("Dew", "72c0ac", 0.085, 0.56, coat=0.75)
petals = [
    gradient("Pink and cream", [(0, "f1aa53"), (0.5, "fff2dd"), (1, c)], 2, glow=0.13)
    for c in ["ff8194", "ffbeb9", "ffebe4"]
]


def pad(at, r, angle):
    stem = group("Water lily", at)
    stem.rotation_euler.z = angle

    def fan(u, v):
        a = 0.145 + v * (tau - 0.29)
        radius = r * u * (1 + 0.017 * sin(11 * a))
        return (
            radius * cos(a),
            radius * sin(a),
            r * u * (0.08 + 0.09 * u**5 + 0.035 * cos(4 * a) + 0.019 * sin(9 * a)),
        )

    grid("Lily pad", leaf, 10, 90, fan, parent=stem)
    curve("Rolled edge", [fan(1, i / 110) for i in range(111)], 0.012, edge, stem)
    for j in range(20):
        curve(
            "Vein",
            [fan(k / 12, j / 19) for k in range(12)],
            0.009 * r,
            vein,
            stem,
            weights=[1 - k / 12 for k in range(12)],
        )
    for i in range(10):
        x, y, z = fan(rand(0.16, 0.88), rand(0.04, 0.97))
        rad = rand(0.015, 0.073)
        ball("Droplet", (x, y, z + rad * 0.36), (rad, rad, 0.67 * rad), dew, stem, n=14)


def flower(at, r):
    root = group("Lotus", at)
    turn(root, lambda t: (0.08 * cos(t), 0.05 * sin(t), 0.09 * sin(t)))
    root.scale = (r, r, r)
    for i in range(34):
        a = i * 2.4

        def petal(u, v):
            angle = 0.23 + 0.029 * i
            h = 2 * v - 1
            length = 1.11 - 0.013 * i
            return (
                length * u * cos(angle),
                0.32 * (1 - i * 0.017) * sin(pi * u) ** 0.76 * h,
                length * (sin(angle) * u + 0.25 * u**3) + 0.118 * h * h * sin(pi * u) - 0.13 * sin(pi * u),
            )

        grid("Petal", petals[i // 12], 14, 8, petal, parent=root, rot=(0, 0, a))
    ball("Heart", (0, 0, 0.43), (0.22, 0.22, 0.21), gold, root)
    for i in range(22):
        ball(
            "Pollen",
            (0.175 * cos(2.4 * i), 0.17 * sin(2.4 * i), 0.57 + 0.035 * sin(7 * i)),
            0.041,
            gold,
            root,
            n=12,
        )


for a in [
    ((-7.6, -2.55, 0.54), 1.72, 0.15),
    ((-5.22, -3.62, 0.67), 1.54, -0.46),
    ((-7.6, 0.44, 0.58), 1.14, -0.28),
    ((7.52, 1.69, 0.69), 1.37, 3.82),
    ((5.97, 3.85, 0.63), 1.63, 3.9),
    ((7.98, 3.81, 0.66), 1.07, 4.9),
    ((4.13, 4.21, 0.61), 0.88, -1.46),
    ((-3.53, -4.58, 0.63), 0.78, -1.9),
]:
    pad(*a)
flower((6.4, 2.33, 1.02), 1.05)
flower((-6.12, -2.24, 0.94), 0.88)
for j in range(110):
    r = rand(0.008, 0.028)
    ball("Sun mote", (rand(-8, 8), rand(-4.5, 4.5), rand(0.7, 0.96)), r, gold, n=8)

# A circular offset in the distortion field returns each caustic to its start.
slide = node(bed, "VectorMath", -1210, 590)
slide.operation = "ADD"
wire(bed, coord.outputs["Generated"], slide.inputs[0])
wire(bed, slide.outputs[0], noise.inputs[0])
animate(slide.inputs[1], "default_value", lambda t: (0.032 * sin(t), 0.043 * cos(t), 0.012 * sin(t * 2)))
