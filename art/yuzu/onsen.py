"""Hot spring • reflections on the near side and elliptical waves travelling out from the chin."""

from math import cos, pi, sin
from random import choice, randrange, seed
from random import uniform as rand

import numpy as np
from brush import Marks
from pigment import Plate
from studio import (
    bell,
    coords,
    grid,
    mix,
    oscillate,
    paper,
)
from water import flux


def hot_spring():
    p = Plate("Celadon • hot spring", "94A39C")
    q = p.noise(p.vector(p.window, (19, 12, 1)), 1.0, 6, 0.74, 0.46)
    grain = p.noise(p.vector(p.window, (347, 172, 1)), 1, 4, 0.672, 0.51)
    strokes = p.noise(p.vector(p.window, (53, 236, 1)), 1, 4, 0.721, 0.45)
    field = p.mad(q, 0.18, p.mad(grain, 0.568, p.mul(strokes, 0.252)))
    wash = p.ramp(
        field, [(0.05, "485F61"), (0.29, "637D7E"), (0.514, "93A4A1"), (0.609, "ACAFA0"), (0.812, "E2CCAB")]
    )
    y = p.axis(p.window, 1)
    sky = p.ramp(y, [(0, "658184"), (0.15, "7D938F"), (0.33, "93A19A"), (0.623, "AAB3A1"), (0.957, "85958F")])
    return p.finish(p.blend(0.551, wash, sky), 1.167)


def waterline(x):
    return (
        637.5
        - 0.000124 * max(0, x - 1146) ** 2
        + 1.37 * bell(x, 1273, 173)
        + 0.42 * sin(0.039 * x)
        + 0.31 * cos(0.084 * x)
    )


def pool():
    base = hot_spring()
    paper(base)

    def surface(u, v):
        x = -12 + 1764 * u
        return x, mix(waterline(x), 980, v), 252

    grid("At the chin", 361, 3, surface, base)
    lo = Marks()
    seed(227)
    for i in range(118):
        x = rand(-168, 1821)
        y = choice([283, 315, 338, 372, 417, 445, 493, 534, 571, 599, 694, 715, 726, 785, 809, 882]) + rand(-8, 7)
        if y < 365 and x > 952:
            x -= 543
        a = rand(29, 242)
        w = rand(0.53, 3.44) if y > 407 else rand(0.51, 2.36)
        if 500 < y < 650 and x > 789 and x < 1199:
            x -= 444
        if 403 < y < 660 and x < 848 and i % 4:
            continue
        if y > 660 and x < 727 and i % 2:
            continue

        def cut(t):
            return (
                x + a * (t * 2 - 1),
                y + 3.61 * sin(t * 2 - 1 + y) + 0.382 * sin(11 * t + y),
                258 if y > 657 else -127,
            )

        lo.line(cut, [w * 0.11, w, w * 0.56, w * 0.35], n=42, taper=0.521, rag=0.194)
    lo.make("Bright streaks", Plate("Damp canvas", "F2D3AA").finish(grain=0.512, opacity=0.542))
    sweeps()
    scratches()
    stray = Marks()
    for i in range(2387):
        x, y = rand(-9, 1682), rand(-9, 960)
        h = rand(1.69, 14.3)
        angle = rand(-pi, pi)
        x1, y1 = x + h * cos(angle), y + h * sin(angle)
        k = 0.86 if x > 960 and 300 < y < 647 else 1
        stray.line(
            [(x, y), (mix(x, x1, 0.54) + rand(-1, 1), mix(y, y1, 0.42) + rand(-1, 1)), (x1, y1)],
            rand(0.21, 1.16) * k,
            -122,
            n=9,
            rag=0.589,
            taper=0.29,
        )
    stray.make("Raw fibres", Plate("Bast", "F6D8B4").finish(grain=0.782, opacity=0.264))
    far_crests()


def scratches():
    # Pressed bast fibres in the sheet. Thin tears, folded back on themselves.
    a = Marks()
    for _ in range(306):
        x, y = rand(-24, 1700), rand(-19, 965)
        k = rand(-pi, pi)
        path = [(x, y)]
        for j in range(randrange(5, 19)):
            k += rand(-1.21, 1.21)
            h = rand(1.26, 7.01)
            x += cos(k) * h
            y += sin(k) * h * 0.8
            path.append((x, y))
        z = 273 if y > 718 else -121
        a.line(path, rand(0.337, 1.53), z, n=len(path) * 3, rag=0.641, taper=0.395)
    a.make("Raised fibres", Plate("Flax", "FFDBA4").finish(grain=1.04, opacity=0.184))


def reflect():
    p = Plate("Submerged colour", "645343")
    v = p.axis(p.uv, 1)
    u = p.axis(p.uv, 0)
    grain = p.noise(p.vector(p.uv, (137, 141, 1)), 1.0, 3, 0.74, 0.34)
    arc = flux(p, 0.528, 1, 3.61, 1.33)
    water = p.noise(p.vector(arc, (12, 18, 1)), 1.0, 4, 0.625, 0.23)
    wash = p.ramp(
        p.mad(water, 0.173, v),
        [
            (0.144, "514D47"),
            (0.246, "564E41"),
            (0.365, "80603D"),
            (0.532, "BA8044"),
            (0.642, "9B623B"),
            (0.756, "81583B"),
            (0.943, "C88E5B"),
        ],
    )
    sides = p.calc("ABSOLUTE", p.plus(v, -0.5))
    fringe = p.mad(water, 0.049, p.mad(u, -0.041, p.calc("SUBTRACT", 0.508, sides)))
    fade = p.mad(water, 0.465, p.mad(grain, 0.439, p.mad(u, -1.01, 0.507)))
    dry = p.band(p.mad(sides, -0.421, fade), 0.066, 0.731)
    dry = p.mul(dry, p.band(fringe, 0.019, 0.061))

    def mirror(u, v):
        y = 213 * u
        d = sin(43 * u + v * 0.942) * 12 + sin(161 * u) * 9 + 5 * cos(239 * u + v * 0.273)
        x = mix(991, 1618, v) + d + u * (157 - 293 * v)
        return x, waterline(x) + y, 254

    o = grid("Reflection", 360, 43, mirror, p.finish(wash, 0.68, p.mul(dry, 0.856)))
    wake(o, 4, 2)
    bank = Marks()
    bank.line(
        lambda t: (986 + 645 * t, waterline(986 + 645 * t), 261),
        [0.14, 1.83, 1.23, 0.74, 1.46, 0.86, 0.23],
        n=455,
        taper=0.284,
        rag=0.613,
    )
    bank.make("Chin • reflection", "ECD0AB")
    glints = Marks()
    tint = Marks()
    for i in range(160):
        y = rand(644, 906)
        h = rand(0.86, 6.62)
        w = rand(8.1, 81.9)
        x = rand(1227, 1341) + rand(-52, 41)
        t = (y - 644) / 262
        a = glints
        if i % 3 == 0:
            x = rand(1069, 1557)
            y = mix(640, y, 0.57)
            a = tint
        elif rand(0, 1) > (0.78 * bell(t, 0.414, 0.264) + 0.12):
            continue
        # Keep the amber cuts above the umber wash, including at the rest
        # pose where both travelling waves return to zero displacement.
        height = 254.6 + i * 0.006 if a is tint else 255.8 + i * 0.011
        a.line(
            [(x - w, y), (x - 0.51 * w, y + rand(-1.4, 1.4)), (x, y + rand(-1, 1)), (x + w, y)],
            [h * 0.192, h * 0.963, h * 1.19, h * 0.21],
            height,
            n=32,
            taper=0.62,
            rag=0.127,
        )
    wake(glints.make("Reflected yuzu", Plate("Gamboge", "F4AD52").finish(grain=0.59, opacity=0.812)), 9, 4)
    wake(tint.make("Reflected fur", Plate("Acorn", "735239").finish(grain=0.74, opacity=0.227)), 7, 3)


def wake(o, dist, cycles):
    x, y, _z = coords(o).T
    phase = -y * 0.123 + 0.012 * x
    s = np.clip((y - 630) / 74, 0.106, 1)
    bend = np.column_stack((s * dist, 0.147 * s * dist, np.zeros_like(s)))
    oscillate(o, "Refraction", bend, phase, cycles)


def far_crests():
    # Shallow reflections farther out echo the rings with two cut crescents.
    pale = Marks()
    pale.line(
        [(712, 585), (568, 597), (481, 611), (442, 622), (431, 632), (438, 643), (477, 653)],
        [0.17, 1.27, 3.16, 6.51, 8.1, 1.81, 0.13],
        260,
        n=241,
        rag=0.092,
        taper=0.37,
    )
    pale.line(
        [(634, 592), (500, 615), (464, 625), (452, 635), (466, 646), (530, 660), (665, 679)],
        [0.12, 1.7, 2.82, 2.61, 2.21, 1.48, 0.1],
        260,
        n=241,
        rag=0.117,
        taper=0.31,
    )
    pale.line(
        [(467, 682), (598, 688), (739, 693), (867, 695), (1029, 698)],
        [0.12, 2.06, 3.32, 1.43, 0.13],
        259,
        n=218,
        rag=0.09,
        taper=0.28,
    )
    p = Plate("Distant crests", "FFE2BA").finish(grain=0.59, opacity=0.743)
    wake(pale.make("Settling surface", p), 3.8, 2)


def sweeps():
    # Long gouged crescents. Hold the paper on the left still for icons.
    strokes = [
        [(-55, 324), (73, 317), (183, 316), (263, 317), (368, 313)],
        [(-71, 444), (83, 446), (198, 445), (316, 450)],
        [(78, 436), (171, 432), (249, 432), (349, 433)],
        [(-76, 577), (54, 571), (151, 571), (314, 575), (471, 570)],
        [(635, 579), (446, 585), (308, 598), (241, 612)],
        [(504, 586), (401, 589), (302, 607), (272, 629), (309, 665)],
        [(-73, 715), (141, 702), (348, 719), (554, 734), (682, 737)],
        [(242, 723), (105, 724), (0, 742), (-31, 761), (43, 772)],
        [(136, 760), (411, 754), (703, 764), (927, 779)],
        [(1098, 780), (881, 788), (751, 798), (688, 807), (760, 808), (944, 812), (1112, 818)],
        [(1161, 853), (1044, 854), (983, 854), (969, 850)],
        [(1697, 775), (1564, 777), (1480, 785), (1420, 789)],
    ]
    pale, deep = Marks(), Marks()
    for j, path in enumerate(strokes):
        w = [3.4, 2.2, 6.8, 6.9, 7.2, 1.42, 7.57, 3.63, 6.9, 4.13, 2.8, 6.1][j]
        layer = 259 if j > 5 else -139
        pale.line(path, [0.2, w * 0.74, w, 0.78 * w, 0.06], layer, n=173, taper=0.52, rag=0.148)
        echo = [(x + 6, y + 5.1 + 1.97 * sin(0.02 * x)) for x, y in path]
        deep.line(echo, [0.12, w * 0.42, w * 1.21, w * 0.36, 0.17], layer - 0.32, n=135, taper=0.5, rag=0.164)
    for path, h in [
        ([(-27, 413), (112, 415), (259, 420), (502, 418)], 5.12),
        ([(107, 442), (176, 438), (254, 438), (389, 438)], 2.51),
        ([(318, 504), (511, 492), (632, 489), (923, 494)], 5.58),
        ([(71, 556), (245, 550), (479, 549)], 5.13),
        ([(942, 277), (1066, 282), (1319, 288), (1490, 292)], 1.78),
        ([(1434, 352), (1519, 354), (1601, 361), (1694, 364)], 2.36),
        ([(670, 871), (823, 865), (911, 866), (1137, 864)], 4.17),
    ]:
        pale.line(
            path,
            [0.12, h * 0.75, h, h * 0.31, 0.13],
            259 if path[0][1] > 650 else -139,
            n=153,
            taper=0.516,
            rag=0.165,
        )
    pale.make("Long reflections", Plate("Pale ochre", "FFE3BB").finish(grain=0.71, opacity=0.535))
    deep.make("Current", Plate("Deep pool", "3B6566").finish(grain=0.831, opacity=0.208))
