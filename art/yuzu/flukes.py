"""Tapered, scalloped hydrofoils for Starfisher."""

from math import cos, pi, sin, tau
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import grid, mix, smooth, spline


def quill(c):
    p = Plate("Brush • flipper", c[2])
    u, v = p.axis(p.uv, 0), p.axis(p.uv, 1)
    dry = p.noise(p.vector(p.gen, (11, 9, 2)), 1.0, 5, 0.75, 0.516)
    ray = p.noise(p.vector(p.uv, (9, 41, 1)), 1, 4, 0.68, 0.41)
    clump = p.noise(p.vector(p.gen, (4, 5, 1)), 1, 5, 0.76, 0.28)
    d = p.mad(dry, 0.507, p.mad(ray, 0.21, p.mul(clump, 0.564)))
    edge = p.calc("ABSOLUTE", p.plus(v, -0.51))
    term = p.mad(edge, 0.19, p.mad(u, 0.05, -0.218 if c is not pale else -0.127))
    shoulder = None
    if c is pale:
        # The pale pectoral grows out of the engraved pleats at the throat.
        tooth = p.mad(ray, -0.082, p.mul(dry, -0.048))
        shoulder = p.band(p.plus(u, tooth), -0.041, 0.089)
    return p.finish(
        p.ramp(
            p.plus(d, term),
            [(0.06, c[0]), (0.39, c[0]), (0.476, c[1]), (0.512, c[2]), (0.605, c[3]), (0.731, c[4])],
        ),
        0.574,
        shoulder,
    )


shell = ["514D80", "7D759A", "B4A5A2", "DDC2A4", "F1DBBC"]
deep = ["323366", "464A80", "565C87", "82799A", "E3C29D"]
pale = ["8582A1", "B3A4AC", "D7BFA3", "EAD0AE", "F2DCBD"]


def foil(name, top, low, z, palette, parent, count):
    a, b = spline(top), spline(low)
    shift = rand(0, pi)

    def shape(t, v):
        x, y = a(t)
        r, h = b(t)
        fin = sin(t * pi) ** 0.39
        # Uneven bumps on the leading margin, tapering to the tip.
        bumps = cos(count * t * tau + shift + 0.48 * sin(13 * t)) * 0.5 + 0.5
        scallop = fin * bumps**3.3 * smooth((1 - t) * 7)
        x += 1.3 * fin * sin(t * 39) * smooth((1 - t) * 6)
        if name.startswith("Fluke"):
            scallop *= 0.26
        r -= scallop * 6.2
        h += scallop * 4.3
        k = 0.5 - 0.5 * cos(v * tau)
        dx = mix(x, r, k)
        dy = mix(y, h, k) + 0.29 * fin * cos(t * 242 + v)
        return dx, dy, z + fin * (15 * sin(tau * v) + 7 * sin(v * 19 + t * 5))

    grid(name, 226, 42, shape, quill(palette), parent=parent, wrap=True)
    a1, a2 = Marks(), Marks()
    for i in range(119):
        start = rand(0.061 if palette is pale else 0.01, 0.913)
        stop = min(start + rand(0.016, 0.167), 0.991)
        axis = rand(0.029, 0.482)
        bend = rand(-0.032, 0.026)

        def brush(s):
            x, y, h = shape(mix(start, stop, s), axis + s * bend)
            return x, y, h + 2

        (a1 if rand(0, 1) > 0.47 else a2).line(brush, rand(0.39, 1.34), n=17, rag=0.72)
    a1.make(name + " • light", palette[3], parent)
    a2.make(name + " • fibres", palette[2], parent)


def tail(parent):
    foil(
        "Fluke • left",
        [(1541, 206), (1513, 119), (1476, 111), (1424, 128), (1395, 126), (1376, 109)],
        [(1551, 246), (1524, 207), (1492, 195), (1431, 193), (1391, 171), (1374, 141), (1376, 109)],
        23,
        shell,
        parent,
        5,
    )
    foil(
        "Fluke • right",
        [(1517, 139), (1521, 102), (1550, 70), (1599, 46), (1631, 15), (1644, -16)],
        [(1575, 231), (1579, 183), (1599, 146), (1633, 112), (1657, 73), (1661, 27), (1644, -16)],
        29,
        shell,
        parent,
        6,
    )
    foil(
        "Keel",
        [(1517, 120), (1540, 155), (1558, 216), (1555, 272)],
        [(1517, 120), (1530, 157), (1544, 214), (1555, 272)],
        52,
        shell,
        parent,
        2,
    )


def fins(parent):
    foil(
        "Far fin",
        [(731, 402), (831, 451), (871, 553), (907, 608), (945, 674), (976, 698), (977, 704)],
        [(731, 402), (748, 474), (777, 555), (841, 625), (901, 676), (959, 702), (977, 704)],
        -178,
        deep,
        parent,
        9,
    )
    foil(
        "Near fin",
        [
            (886, 377),
            (925, 382),
            (1001, 415),
            (1065, 478),
            (1129, 522),
            (1166, 578),
            (1227, 621),
            (1249, 662),
            (1308, 698),
            (1334, 710),
            (1342, 717),
        ],
        [
            (886, 377),
            (924, 423),
            (946, 485),
            (998, 554),
            (1060, 615),
            (1133, 657),
            (1204, 692),
            (1263, 710),
            (1307, 720),
            (1334, 722),
            (1342, 717),
        ],
        173,
        pale,
        parent,
        11,
    )
    tail(parent)
