"""Quiet fields fading into the blue between the village and the hills."""

from math import pi, sin
from random import choice
from random import uniform as rand

import numpy as np
from brush import Marks, oval
from glow import aura
from pigment import Plate, pigment, wash
from studio import bell, coords, flat, grid, mix, oscillate, paper, spline


def horizon():
    paper(
        wash(
            "Blue hour",
            [(0, "01343C"), (0.43, "00373C"), (0.622, "073F44"), (1, "014444")],
            jitter=0.267,
            grain=0.979,
            freq=18,
        )
    )
    hills = [
        (
            -498,
            "012B34",
            "08383D",
            [
                (-65, 549),
                (92, 554),
                (278, 580),
                (352, 584),
                (491, 560),
                (623, 545),
                (775, 568),
                (953, 529),
                (1146, 546),
                (1371, 506),
                (1765, 526),
            ],
        ),
        (
            -447,
            "012A30",
            "033339",
            [
                (-38, 635),
                (76, 598),
                (219, 603),
                (347, 633),
                (448, 642),
                (544, 601),
                (698, 615),
                (831, 614),
                (957, 591),
                (1106, 554),
                (1342, 532),
                (1757, 538),
            ],
        ),
    ]
    for z, c, a, path in hills:
        ridge = spline(path)

        def peak(u, v):
            x, y = ridge(u)
            y += 0.98 * sin(73 * u) + 0.53 * sin(250 * u) + 0.35 * sin(u * 419)
            return x, mix(y, 690, v), z + 22.0 * sin(v * pi)

        grid("Fold of hills", 630, 5, peak, pigment("Distance", c, a, 56, 0.64, 0.893))
    distant_wood()


def distant_wood():
    f = Marks()
    ridge = spline(
        [
            (-89, 636),
            (92, 623),
            (178, 601),
            (298, 633),
            (410, 643),
            (481, 628),
            (633, 647),
            (722, 624),
            (837, 643),
            (1006, 596),
            (1173, 627),
            (1438, 617),
            (1750, 603),
        ]
    )
    for i in range(460):
        x, y = ridge(i / 459)
        w = rand(4, 19)
        y += rand(-4, 6)
        f.dot(x, y, -412, w, w * 0.669, n=14, rough=0.25)
        f.patch([(x - w, y), (x + w, y), (x + w, 671), (x - w, 677)], -413)
        if y < 617 and i % 3 == 1:
            c = rand(14, 27)
            f.line([(x, y - c), (x, y), (x, 656)], [0.1, c, 21], -408, n=16, taper=0.19, rag=0.421)
    f.make("Far wood", pigment("Tree line", "011F26", "03282B", 42, 0.59, 0.87))


def reeds():
    # Scatter small clumps in perspective. Reflect the tuft at the foot of the tiller.
    lines = Marks()
    reflections = Marks()
    for y, size in [
        (677, 3),
        (700, 6),
        (724, 7),
        (738, 9),
        (747, 11),
        (802, 17),
        (848, 20),
        (875, 28),
        (921, 37),
        (956, 36),
    ]:
        count = int(1280 / size)
        for i in range(count):
            x = (i + rand(-0.397, 0.384)) * (1089 / count)
            b = y + rand(-0.34, 0.34) * size + 1.5 * sin(y + x * 0.021)
            h = rand(0.38, 1.21) * size
            reflections.line([(x - 1, b), (x + 1.14, b + h * 0.48)], 0.296 + h * 0.056, -368, taper=0.24)
            for j in range(5):
                end = x + (j - 2) * h * 0.216 * rand(0.65, 1.60) + h * 0.144 * sin(i + j * 0.15)
                a = b - h * (1 - abs(j - 2) * 0.19) * rand(0.71, 1.08)
                lines.line(
                    [(x + rand(-1, 1), b), (mix(x, end, 0.196), mix(a, b, 0.37)), (end, a)],
                    [0.51 + 0.065 * h, 0.48 + 0.03 * h, 0.22],
                    -363,
                    n=7,
                    rag=0.28,
                    taper=0.21,
                )
    reflections.make("Reflected rice", "062F32")
    lines.make("Paddy", pigment("Rice grass", "062624", "1F4527", 73, 0.75, 0.77))


def village():
    buildings = Marks()
    lights = Marks()
    for x, r in [(389, 1), (414, 0.67), (824, 0.76), (844, 0.44), (803, 0.35)]:
        y = 643 + rand(-1, 1)
        buildings.patch(
            [
                (x - 14 * r, y + 3 * r),
                (x - 14 * r, y - 4 * r),
                (x - 21 * r, y - 4 * r),
                (x - 9 * r, y - 14 * r),
                (x + 6 * r, y - 14 * r),
                (x + 18 * r, y - 4 * r),
                (x + 14 * r, y - 4 * r),
                (x + 14 * r, y + 3 * r),
            ],
            -389,
        )
        for i in range(4):
            if rand(0, 1) < 0.79:
                lights.dot(x + r * (i * 5 - 9), y - 1.3 * r, -385, r * 1.12, r * 1.07, rough=0.23)
        oval("Window glow", x, y - 3, -383, 25 * r, 10 * r, aura("F8B433", 0.1), n=32)
    roofs = Marks()
    for x, y, r in [(389, 641, 1), (414, 642, 0.67), (824, 643, 0.76)]:
        roofs.patch(
            [(x - 19 * r, y - 5 * r), (x - 11 * r, y - 12 * r), (x + 8 * r, y - 12 * r), (x + 18 * r, y - 5 * r)],
            -382,
        )
        roofs.patch(
            [(x - 15 * r, y - 9 * r), (x - 12 * r, y - 9 * r), (x - 12 * r, y - 15 * r), (x - 15 * r, y - 15 * r)],
            -386,
        )
    roofs.make("Distant eaves", "061B22")
    buildings.make("Village", "031C20")
    lights.make("Distant lights", "C59A3D")
    bands = Marks()
    for i in range(60):
        x = rand(315, 712)
        y = choice([671, 692, 693, 698, 717])
        s = rand(6, 77) * bell(x, 523, 155)
        bands.line(
            [(x - s, y), (x, y + rand(-0.5, 0.5)), (x + s, y)], rand(0.3, 1.51), -370, n=17, taper=0.34, rag=0.386
        )
    b = bands.make("Village • gold", Plate("Scratches", "D69929").finish(grain=0.8, opacity=0.42))
    x, y, _ = coords(b).T
    v = np.column_stack((np.full_like(x, 1.2), np.full_like(y, 0.164), np.zeros_like(x)))
    oscillate(b, "Under the surface", v, x * 0.048 + y * 0.76, 5)


def paddies():
    horizon()
    meadow = wash(
        "Paddies",
        [(0, "07343B"), (0.116, "094044"), (0.46, "0B4649"), (0.78, "073F42"), (1, "022F37")],
        scale=(0.56, 8, 1),
        freq=18,
        jitter=0.138,
        grain=0.91,
    )
    flat("Flooded fields", [(-5, 653), (1564, 652), (1567, 980), (-6, 980)], -406, meadow)
    lines = Marks()
    for y in [656, 666, 682, 691, 716, 796]:
        w = 0.84 + (y - 647) * 0.044
        lines.line(
            [(-32, y + 2), (155, y - 1), (440, y + rand(-2, 2)), (687, y), (857, y + 4), (1209, y + 4)],
            w,
            -381,
            n=351,
            taper=0.018,
            rag=0.254,
        )
    lines.make("Bund", pigment("Banks", "051E23", "102C20", 47, 0.78, 0.762))
    reeds()
    village()
