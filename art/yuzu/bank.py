"""Miscanthus and ripening rice at the edge of the lamplight."""

from math import atan2, cos, pi, sin
from random import randrange
from random import uniform as rand

import numpy as np
from brush import Marks
from pigment import Plate
from studio import bell, clamp, coords, flat, oscillate, smooth


def slope():
    ridge = [
        (474, 978),
        (519, 938),
        (601, 895),
        (753, 812),
        (868, 784),
        (930, 760),
        (1001, 751),
        (1085, 733),
        (1167, 731),
        (1232, 738),
        (1315, 739),
        (1430, 757),
        (1543, 727),
        (1682, 683),
        (1719, 966),
    ]
    p = Plate("Embankment", "0B382F")
    xp = p.axis(p.gen, 0)
    glow = p.band(xp, 0.475, 0.621)
    edge = p.band(xp, 0.879, 0.729)
    n = p.noise(p.vector(p.gen, (76, 16, 1)), 1.0, 4, 0.67, 0.38)
    v = p.axis(p.gen, 1)
    lit = p.mul(edge, glow)
    glow = p.mul(p.band(v, 0.483, 0.156), lit)
    shade = p.mad(n, 0.296, p.mul(glow, 0.77))
    bank = p.ramp(
        shade,
        [
            (0.0, "032523"),
            (0.24, "063029"),
            (0.33, "1D452A"),
            (0.51, "545026"),
            (0.72, "94732D"),
            (0.936, "E3A343"),
        ],
    )
    flat("Grassy bank", ridge, -100, p.finish(bank, 0.76))


def seedhead(a, p, x, y, z, r, angle):
    q, s = cos(angle), sin(angle)

    def pos(t, d):
        h = r * t
        w = (r * 0.517 * t * t + d) * (1 if q > 0 else -1)
        return (x + q * h - s * w, y + q * w + s * h, z)

    p.line(lambda t: pos(t, 0), r * 0.022, n=18, taper=0.27)
    for i in range(21):
        t = (i + rand(0.1, 0.66)) / 22
        d = rand(0.02, 0.051) * r * (1 if i % 2 else -1) * sin(t * pi) ** 0.49
        h = angle + (1 if q > 0 else -1) * atan2(1.04 * t, 1) + rand(-0.18, 0.18)
        a.dot(*pos(t, d), r * rand(0.047, 0.094), r * rand(0.012, 0.026), h, n=8, rough=0.31)
        if i % 3 == 2:
            a.line([pos(t, d), pos(t + 0.123, d * 2.2)], 0.57, z, n=4, taper=0.19)


def clump(palette, x, y, z, h, w, tone):
    for j in range(randrange(8, 17)):
        r = h * rand(0.48, 1.31)
        d = rand(-0.57, 0.99) * r
        e = rand(-1, 1)
        px = x + rand(-11, 12)
        droop = abs(d) * rand(0.08, 0.46)
        blade = [
            (px, y, z),
            (px + 0.19 * d + e * 4, y - r * 0.52, z + 1),
            (px + 0.52 * d + 8 * e, y - r * 0.926, z + 0.6),
            (px + d, y - r + droop, z + 4),
        ]
        size = rand(0.47, 1.15) * w
        n = int(clamp(tone + rand(-0.84, 1.17), 0, len(palette) - 1))
        palette[n].line(blade, [0.67 * size, size * 0.95, size * 0.93, 0.034], n=19, rag=0.092, taper=0.274)


def stalk(palette, start, end, head, light):
    x, y, z = start
    a, b = end
    d = a - x
    foot = y + max(27, (971 - y) * 0.844) if z > 300 else y + 7.0
    p = [
        (x - d * 0.07, foot, z - 175),
        (x, y, z - 143),
        (x + d * 0.2, y * 0.536 + b * 0.464, z + 1),
        (a - d * 0.48, y * 0.153 + b * 0.847, z + 1),
        (a, b, z + 2),
    ]
    palette[light - 1].line(p, 2 if head < 50 else 3, n=24, rag=0.15, taper=0.134)
    heading = -0.64 if a > x else pi + 0.64
    seedhead(palette[light], palette[light], a, b, z + 4, head, heading)


def wind(o, amount):
    x, y, _z = coords(o).T
    exposure = np.clip((x - 621) / 393, 0.015, 1)
    weight = amount * exposure * (1.0 - 0.41 * np.cos((y - 738) * 0.032))
    phase = 0.017 * x + 0.009 * y
    v = np.column_stack((weight, weight * 0.22, weight * 0.3))
    oscillate(o, "Nod", v, phase, 4)
    oscillate(o, "Breath", v * 0.29, phase * 1.39, 7)


def grass():
    slope()
    inks = ["032224", "032F2B", "0E3930", "1E4932", "43532B", "65652F", "A1832E", "DDA73B", "FEC35A"]
    a = [Marks() for _ in inks]
    for j in range(45):
        x = rand(748, 1199)
        exp = smooth((x - 790) / 405)
        clump(a, x, 796 - 54 * exp, -128 + j * 0.074, rand(42, 111), 1.549, 2.33 + 3.82 * exp)
    for j in range(373):
        x = rand(515, 1807)
        y = rand(778, 1037)
        fall = bell(x, 1267, 211)
        road = bell(x, 1333, 167)
        if y < 762 + 72 * road and x < 1533:
            continue
        if x < 931 and y < 978 - (x - 557) * 0.429:
            continue
        lit = fall * bell(y, 765, 64)
        h = (0.61 + 0.39 * smooth((y - 770) / 139)) * rand(40, 143) * (1 - 0.49 * road * bell(y, 825, 119))
        clump(a, x, y, 249 + (y - 767) * 0.217, h, rand(1.7, 5.5), 1.25 + lit * 5.34 + rand(-0.35, 1.91))
    for j in range(76):
        x = rand(971, 1430)
        c = bell(x, 1282, 201)
        y = 782 - c * 17 + rand(-4, 41)
        clump(a, x, y, 205, rand(18, 36) * (1 - c * 0.38), 1.12, 2.66 + c * 3.52)
    # fmt: off
    stalks=[(678,952,721,796,63,4),(826,891,803,770,57,5),(945,765,922,690,37,5),
            (994,776,963,665,39,5),(1002,771,1029,673,42,5),(1032,755,1072,689,34,6),
            (1122,749,1095,641,39,7),(1141,775,1103,650,42,7),(1114,751,1156,629,32,6),
            (1131,755,1150,678,33,7),(1154,755,1171,645,24,7),(966,773,1013,635,39,5),
            (1566,811,1596,684,65,5),(1519,849,1494,673,52,6),(1546,823,1564,743,67,6),
            (1368,944,1313,881,68,6),(1372,958,1354,886,62,5),(1391,916,1434,804,69,5),
            (1614,948,1653,779,65,5),(949,896,990,785,46,5),(1012,889,1032,738,44,5)]
    # fmt: on
    for x, y, h, k, r, i in stalks:
        stalk(a, (x, y, 391 if x < 1069 or x > 1184 else -99), (h, k), r, i)
    for j in range(85):
        x = rand(961, 1497)
        c = bell(x, 1220, 142)
        clump(a, x, 779 + rand(-11, 15), 169 + j * 0.07, rand(20, 51) * (1 - c * 0.33), 1.12, 3.57 + c * 2.82)
    for j in range(9):
        x = rand(811, 1710)
        clump(a, x, 988 + j, 365 + j, rand(75, 151), rand(6.6, 8.7), 2.63)
    for j in range(14):
        x = rand(1104, 1194)
        clump(a, x, 738, -117, rand(54, 105), 1.55, 6.196)
    for j, dye in enumerate(inks):
        if o := a[j].make("Seed grass", dye):
            wind(o, 3.58)
