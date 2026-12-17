"""Coursed blue kawara tiles with glazed ends and a capped ridge."""

from math import cos, pi, sin, tau
from random import uniform as rand

from brush import Marks, oval, stroke, volume
from pigment import Plate, ink, pigment
from studio import flat, mix, spline


def tile_ink():
    p = Plate("Glaze • dark indigo", "0B4257")
    rough = p.noise(p.vector(p.gen, (45, 33, 16)), 1.0, 4, 0.6, 0.394)
    rib = p.axis(p.uv, 1)
    value = p.mad(rough, 0.32, p.mul(rib, 0.713))
    c = p.ramp(
        value,
        [
            (0.08, "051C27"),
            (0.223, "0D3442"),
            (0.34, "0F3E51"),
            (0.386, "155568"),
            (0.50, "19627C"),
            (0.566, "0C465F"),
            (0.71, "083448"),
            (0.83, "041B29"),
            (1, "122735"),
        ],
    )
    return p.finish(c, 0.68)


def rooftile(u, v):
    ridge = (1214 + 288 * v, 474 - 43 * v)
    lip = (1141 + 292 * v, 523 - 34 * v)
    x = mix(ridge[0], lip[0], u)
    y = mix(ridge[1], lip[1], u) + sin(u * pi) * 2.66 + sin(v * pi) * 2.53
    return (x, y, 26 + u * 44)


def tiles():
    surface = Marks()
    join = Marks()
    tips = Marks()
    for j in range(9):
        for i in range(5):
            for row in range(2):
                for k in range(19):
                    a = k / 18
                    rib = cos(tau * a)
                    x, y, z = rooftile((i + row) / 5, (j + a) / 9)
                    y -= rib * 2.31
                    z += rib * 2.44 + row
                    surface.v.append((x, y, z))
                    surface.uv.append((row, a))
                    if row and k:
                        h = len(surface.v) - 1
                        surface.f.append((h - 20, h - 19, h, h - 1))

            def edge(t):
                x, y, z = rooftile((i + 1) / 5, (j + t) / 9)
                return x, y - 2.31 * cos(tau * t), z + 5

            join.line(edge, 1.41 if i < 4 else 3.8, n=20, taper=0.08, rag=0.236)
            if i == 4 and j < 8:
                tips.line(edge, rand(0.94, 1.7), n=19, taper=0.131, rag=0.21)
        x, y, z = rooftile(1, j / 9)
        oval("End tile", x, y - 1, z + 9, 5.46, 4.19, "051B27", angle=-0.32, n=22, rough=0.11)
        oval("Roundel", x, y - 1, z + 10, 3.7, 2.85, "1E4D57", angle=-0.29, n=19)
        if 1 < j < 8:
            stroke(
                "Gold edge",
                [(x - 4, y - 1), (x - 1.3, y + 2.63), (x + 3, y + 1.54), (x + 4, y - 0.9)],
                1.26,
                z + 11,
                "E9A540",
                rag=0.201,
            )
    surface.make("Kawara", tile_ink())
    join.make("Course", "041E2B")
    tips.make("Eave light", "D2943C", at=(0, 1.61, 1))


def roof():
    flat("Eave", [(1140, 523), (1440, 490), (1502, 428), (1213, 474)], 21, ink("081F2C"))
    tiles()
    c = pigment("Ridge caps", "082A36", "135575", 8, 0.76)
    path = [(1214, 471, 53), (1310, 457, 57), (1403, 443, 60), (1500, 429, 63)]
    volume("Ridge", path, [5.2, 6, 5.59], [6, 6, 6], c, nu=84, nv=24)
    stroke("Cool edge", [(1215, 466), (1327, 450), (1415, 437), (1499, 424)], 1.66, 73, "29718A", rag=0.38)
    stroke("Recess", [(1213, 474), (1320, 459), (1496, 431)], 2.37, 74, "061B28", rag=0.24)
    mid = spline(path)
    for j in range(11):
        x, y, _z = mid(j / 10)
        stroke(
            "Joint",
            [(x - 1, y + 5), (x, y - 2), (x + 1, y - 6), (x + 6, y - 7)],
            4.58,
            79,
            "071F2E",
            rag=0.13,
            taper=0.08,
        )
        stroke(
            "Cap",
            [(x, y + 5), (x + 1, y - 1), (x + 3, y - 6), (x + 6, y - 7)],
            2.28,
            80,
            "205568",
            rag=0.14,
            taper=0.16,
        )
    stroke(
        "Verge",
        [(1433, 490), (1465, 462), (1499, 431), (1534, 479), (1568, 525)],
        [7, 9, 13, 8, 6],
        85,
        "051A22",
        rag=0.124,
        taper=0.04,
    )
    stroke(
        "Verge • light",
        [(1433, 489), (1471, 451), (1499, 430), (1518, 453)],
        3.67,
        86,
        "16465C",
        rag=0.159,
        taper=0.18,
    )
