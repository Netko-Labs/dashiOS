"""Violet cloud banks. Curves of broken bronze follow the crown of each individual fold."""

from math import cos, pi, sin, sqrt, tau
from random import seed
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import grid, group, move

# Each curl is located by the top of its arch. Numbered from the horizon towards the viewer.
horizon = [
    (-3, 815, 84, 63),
    (332, 816, 106, 88),
    (465, 876, 60, 36),
    (389, 842, 56, 57),
    (623, 890, 71, 49),
    (676, 873, 72, 70),
    (733, 865, 61, 73),
    (810, 861, 49, 53),
    (847, 817, 60, 75),
    (924, 805, 77, 64),
    (979, 829, 57, 54),
    (1016, 850, 59, 55),
    (1156, 821, 57, 58),
    (1213, 797, 76, 62),
    (1376, 748, 71, 139),
    (1416, 709, 60, 92),
    (1471, 660, 62, 134),
    (1517, 634, 92, 151),
    (1623, 594, 88, 105),
    (1710, 618, 66, 162),
]
ridge = [
    (116, 818, 157, 155),
    (217, 781, 110, 126),
    (160, 784, 81, 111),
    (291, 826, 113, 120),
    (346, 850, 40, 49),
    (463, 883, 71, 72),
    (578, 881, 68, 74),
    (618, 870, 72, 63),
    (757, 914, 120, 73),
    (879, 856, 117, 92),
    (1118, 824, 106, 138),
    (1316, 759, 81, 79),
    (1419, 763, 108, 129),
    (1609, 645, 120, 135),
    (1710, 654, 120, 180),
]
foreground = [
    (-19, 876, 96, 77),
    (100, 854, 113, 96),
    (234, 902, 199, 120),
    (360, 911, 91, 71),
    (521, 906, 113, 68),
    (733, 942, 78, 44),
    (815, 907, 112, 69),
    (996, 885, 87, 65),
    (1075, 866, 95, 111),
    (1206, 850, 112, 100),
    (1362, 818, 128, 139),
    (1439, 815, 124, 129),
    (1595, 723, 137, 161),
    (1707, 707, 137, 165),
]
near = [
    (41, 906, 80, 55),
    (220, 940, 126, 41),
    (576, 927, 97, 64),
    (1027, 936, 113, 44),
    (1173, 920, 86, 61),
    (1301, 889, 95, 72),
    (1434, 836, 125, 105),
    (1577, 789, 166, 163),
    (1723, 793, 151, 165),
]


def glaze(bright):
    p = Plate("Cloud • lavender", "766998")
    u = p.axis(p.gen, 1)
    radius = p.axis(p.uv, 1)
    wash = p.noise(p.vector(p.gen, (5, 7, 1)), 1.0, 6, 0.663, 0.41)
    streak = p.noise(p.vector(p.uv, (28, 59, 2)), 1.0, 5, 0.72, 0.75)
    tooth = p.noise(p.vector(p.gen, (164, 97, 1)), 1, 3, 0.75, 0.39)
    crease = p.mad(streak, 0.45, p.mad(wash, 0.37, p.mul(tooth, 0.18)))
    tone = p.mad(u, -0.311, p.mad(radius, 0.087, p.mad(crease, 0.89, 0.027 + bright)))
    ink = p.ramp(
        tone,
        [
            (0.01, "22204A"),
            (0.19, "3D3C73"),
            (0.31, "585386"),
            (0.496, "7D76A3"),
            (0.646, "9A8EB3"),
            (0.811, "D2AA90"),
            (1, "FFDC91"),
        ],
    )
    cover = p.band(p.mad(u, -1, p.mul(crease, 0.59)), -0.55, 0.23)
    return p.finish(ink, 0.855, p.mul(cover, 0.893))


def arch(w, h):
    phase = rand(-pi, pi)
    pitch = rand(-0.25, 0.16)

    def relief(u, v):
        a = tau * (u - 0.5)
        flake = (
            0.018 * sin(4 * a + phase)
            + 0.011 * sin(9 * a + phase * 3)
            + 0.008 * sin(43 * a + phase * 2)
            + 0.004 * sin(173 * a)
        )
        r = v * (1 + flake)
        x = w * r * sin(a) * (1.118 + 0.058 * sin(2 * a + phase))
        y = -h * r * cos(a)
        return x - y * pitch, y + x * pitch * 0.23, 2.6 * sqrt(max(0, 1 - v * v))

    return relief


def edges(curve, width, z, warmth, parent, gilding):
    gold, lilac, indigo = Marks(), Marks(), Marks()
    for j in range(83):
        a = rand(0.29, 0.634)
        b = min(0.703, a + rand(0.014, 0.19))
        v = rand(0.907, 0.993) if j < 18 else rand(0.54, 0.976)
        sweep = rand(-0.125, 0.019)
        tip = rand(0.437, 2.09) * (width / 99) ** 0.48

        def stroke(t):
            x, y, d = curve(a + t * (b - a), v + sweep * sin(t * pi))
            return x, y + 1.81 * sin(t * 3.2 + v * 18), z + d + j * 0.019

        if j < warmth:
            gold.line(stroke, tip * 1.07, n=36, rag=0.86)
        else:
            (lilac if j % 3 else indigo).line(stroke, tip, n=36, rag=0.68)
    for marks, material in zip((gold, lilac, indigo), gilding):
        marks.make("Skimming light", material, parent)


def clouds():
    seed(444)
    gilding = [
        Plate("Gold leaf", "E9B76C").finish(grain=0.76, opacity=0.49),
        Plate("Lilac", "C8A9AC").finish(grain=0.82, opacity=0.283),
        Plate("Ink", "2D2151").finish(grain=0.79, opacity=0.208),
    ]
    depth = -559
    for i, row in enumerate([horizon, ridge, foreground, near]):
        air = group(["Horizon", "Rising air", "Violet bank", "Near folds"][i])
        speed = 0.22 + i * 0.147
        move(air, lambda t: (speed * sin(t + 1.4 * i), 0.254 * cos(t + 1.5 * i), 0), 120)
        m = glaze([-0.035, 0.021, 0.002, -0.047][i])
        lit = glaze(0.048 if i < 3 else -0.022)
        for x, y, w, h in row:
            root = group("Fold", (x, y + h, depth), air)
            curve = arch(w, h)
            grid("Wash", 226, 13, curve, lit if x >= 987 else m, parent=root)
            light = (9 if x > 900 else 3) if i else 3
            edges(curve, w, 0.28, light, root, gilding)
            depth += 6
