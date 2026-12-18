"""Megaptera. A continuous spine between the two profiles, with pleats on the throat."""

from math import cos, hypot, pi, sin, tau
from random import uniform as rand

from brush import Marks, oval, stroke
from pigment import Plate, pigment
from studio import bell, grid, interp, mix, smooth, spline

back = [
    (461, 145),
    (481, 124),
    (523, 123),
    (589, 134),
    (659, 158),
    (733, 185),
    (792, 211),
    (853, 241),
    (944, 280),
    (1038, 309),
    (1118, 331),
    (1204, 335),
    (1262, 349),
    (1340, 351),
    (1423, 334),
    (1488, 298),
    (1523, 257),
    (1537, 219),
    (1520, 162),
    (1517, 123),
]
belly = [
    (461, 145),
    (474, 190),
    (519, 244),
    (580, 315),
    (646, 390),
    (715, 453),
    (792, 492),
    (855, 523),
    (936, 555),
    (1026, 575),
    (1114, 581),
    (1206, 578),
    (1281, 568),
    (1377, 541),
    (1464, 497),
    (1537, 434),
    (1582, 356),
    (1594, 286),
    (1582, 219),
    (1576, 158),
]
dorsal = spline(back)
ventral = spline(belly)
line = [0.264, 0.22, 0.192, 0.205, 0.231, 0.29, 0.362, 0.398, 0.478, 0.481]


def side(u, v):
    a = tau * v
    top, low = dorsal(u), ventral(u)
    h = hypot(low[0] - top[0], low[1] - top[1]) * 0.417
    across = (1 - cos(a)) * 0.5
    x, y = [mix(top[j], low[j], across) for j in (0, 1)]
    # The leading edge of the throat is fluted. The very back bears a short dorsal fin.
    ridge = 1.82 * sin(332 * v + u * 7) * smooth((v - 0.254) / 0.057) * smooth((0.77 - u) / 0.24)
    y += 0.28 * ridge - 7 * bell(u, 0.578, 0.016) * bell(v, 0, 0.073)
    y += 0.29 * sin(391 * u + 5 * v) + 0.21 * cos(676 * u - 4 * v)
    return (x, y, h * sin(a) + ridge)


def hide():
    p = Plate("Indigo and oyster white", "DED0B7")
    u, v = p.axis(p.uv, 0), p.axis(p.uv, 1)
    brush = p.noise(p.vector(p.uv, (24, 59, 1)), 1, 5, 0.77, 0.36)
    tooth = p.noise(p.vector(p.uv, (145, 158, 1)), 1, 3, 0.68, 0.36)
    fibres = p.noise(p.vector(p.uv, (14, 283, 1)), 1, 3, 0.65, 0.20)
    oxidised = p.noise(p.vector(p.uv, (11, 16, 1)), 1.3, 5, 0.73, 0.31)
    patina = p.mad(brush, 0.46, p.mad(oxidised, 0.56, p.mad(fibres, 0.18, p.mul(tooth, 0.26))))
    # The indigo pools at the nape and under the flukes.
    veil = p.ramp(
        u,
        [
            (0, 0.33),
            (0.261, 0.35),
            (0.411, 0.61),
            (0.556, 0.24),
            (0.68, 0.73),
            (0.806, 0.798),
            (0.91, 0.91),
            (1, 0.728),
        ],
    )
    high = p.calc("ABSOLUTE", p.plus(v, -0.121))
    sky = p.mad(high, -1.86, p.mul(veil, 0.58))
    ink = p.plus(sky, p.mad(patina, 0.88, -0.21))
    c = p.ramp(
        ink,
        [
            (0, "F3DDBE"),
            (0.36, "EAD4B7"),
            (0.519, "DDC3A6"),
            (0.618, "DBC1A7"),
            (0.625, "A69BAA"),
            (0.681, "8A83A5"),
            (0.83, "716D99"),
            (1, "575C92"),
        ],
    )
    fleck = p.band(fibres, 0.35, 0.7)
    c = p.blend(p.mul(fleck, 0.233), c, "FFE6C4")
    border = p.ramp(u, [(i / (len(line) - 1), h) for i, h in enumerate(line)])
    flow = p.calc("SUBTRACT", v, border)
    dry = p.mad(p.plus(patina, -0.74), 0.174, flow)
    shade = p.band(dry, -0.012, 0.004)
    stain = p.mad(fibres, 0.31, p.mad(brush, 0.29, p.mul(tooth, 0.40)))
    blue = p.ramp(
        stain,
        [
            (0.18, "B19C99"),
            (0.374, "AF9D9D"),
            (0.432, "676789"),
            (0.51, "343B6E"),
            (0.619, "282E5F"),
            (0.73, "DEC099"),
        ],
    )
    flecks = p.noise(p.vector(p.uv, (74, 67, 1)), 1.0, 5, 0.74, 0.42)
    field = p.mad(flecks, 0.52, p.mad(oxidised, 0.45, p.mul(tooth, 0.34)))
    island = p.band(field, 0.729, 0.81)
    blue = p.blend(p.mul(island, 0.67), blue, "D4B29F")
    return p.finish(p.blend(shade, c, blue), 0.57)


def pleats(parent):
    pale, deep = Marks(), Marks()
    for i in range(23):
        # More space between the nearest grooves, pinched together at both ends.
        f = 1 - (1 - (i + 0.4) / 23) ** 0.83
        a = rand(0.027, 0.072) + f * 0.027
        b = rand(0.659, 0.833) - 0.125 * abs(0.48 - f)
        bias = rand(-0.002, 0.002)

        def drawn(t):
            u = mix(a, b, t)
            start = interp(line, u) + bias + 0.004 * sin(u * 20 + f * 11) * sin(pi * t)
            v = mix(start, 0.482, f)
            x, y, z = side(u, v)
            return (x, y, z + 2.5)

        w = rand(0.74, 1.59)
        pale.line(drawn, [w, w * 1.26, w * 1.06, 0.63], n=184, rag=0.27, taper=0.37)
        for j in range(6):
            c = rand(0.01, 0.78)
            length = rand(0.04, 0.18)
            off = rand(0.8, 3.6)

            def dry(s):
                x, y, z = drawn(c + s * length)
                return x - 1.31, y + off, z + 2.1

            (deep if j % 2 else pale).line(dry, rand(0.43, 1.29), n=21, rag=0.67)
    pale.make("Throat • engraved pleats", "D9BD9F", parent)
    deep.make("Throat • indigo", "484572", parent)


def rostrum(parent):
    tubercles, shadow, gleam = Marks(), Marks(), Marks()
    for row in range(3):
        for j in range([9, 13, 8][row]):
            u = 0.025 + j * [0.027, 0.016, 0.013][row] + rand(-0.004, 0.004)
            v = [0.022, 0.152, 0.247][row] + rand(-0.012, 0.012)
            x, y, z = side(u, v)
            z += 24
            w = rand(3.8, 9.5) * (1 - 0.052 * j) * (1 if not row else 0.78)
            h = rand(0.58, 0.83) * w
            angle = 0.13 + u * 1.2
            shadow.dot(x + 1, y + 2, z - 2, w * 1.09, h * 1.11, angle, 23, 0.14)
            tubercles.dot(x, y, z, w, h, angle, 25, 0.08)
            gleam.dot(x - 0.16 * w, y - 0.38 * h, z + 2, 0.73 * w, 0.56 * h, angle, 17, 0.18)
            for _ in range(5):
                tubercles.dot(x + rand(-w, w), y + rand(-h, h), z + 1, w * 0.19, w * 0.12, rough=0.36)
    shadow.make("Tubercles • blue shadow", "A48E8C", parent)
    tubercles.make("Tubercles • lip and jaw", pigment("Rostrum", "E5CFAF", "978496", 42, 0.81, 0.67), parent)
    gleam.make("Tubercles • buff", "F5DFBE", parent)
    marks = Marks()
    for i in range(90):
        u = rand(0.017, 0.289)
        v = rand(0.044, 0.21)
        x, y, z = side(u, v)
        marks.dot(x, y, z + 6, rand(0.54, 2.61), rand(0.41, 1.61), rand(0, 1), rough=0.46)
    marks.make("Rostrum • stipple", "EFD9B4", parent)
    mouth = [
        (462, 144),
        (478, 132),
        (512, 130),
        (571, 142),
        (637, 165),
        (701, 202),
        (730, 246),
        (760, 276),
        (803, 294),
    ]
    stroke("Upper jaw", mouth, [1.2, 2.3, 3.4, 2.7, 1], 174, "333763", parent, n=151, rag=0.26)
    stroke("Lip", [(x, y + 3.2) for x, y in mouth], [1, 2.4, 1.5, 0.6], 175, "F8DFB7", parent, n=169, rag=0.36)
    eye(parent)


def eye(parent):
    oval("Orbital fold", 784, 281, 179, 17.1, 7.2, "C3AFA3", parent, 0.566, rough=0.08)
    stroke(
        "Lid shadow",
        [(760, 268), (773, 278), (784, 288), (809, 295)],
        [0.16, 4.6, 5.9, 0.21],
        180,
        "514D79",
        parent,
        n=49,
        rag=0.116,
    )
    stroke(
        "Eye",
        [(773, 275), (780, 279), (786, 282), (794, 286)],
        [1.5, 7.1, 6.4, 0.28],
        182,
        "2C3262",
        parent,
        n=39,
        taper=0.54,
        rag=0.071,
    )
    stroke(
        "Lower lid",
        [(764, 266), (774, 278), (782, 286), (798, 289), (806, 293)],
        [0.03, 3.72, 4.43, 2.5, 0.23],
        183,
        "ECD3AF",
        parent,
        n=45,
        rag=0.116,
    )
    stroke(
        "Fold",
        [(770, 265), (785, 271), (796, 282), (804, 293)],
        [0.58, 1.58, 2.7, 0.14],
        181,
        "F8DFBA",
        parent,
        n=40,
        rag=0.23,
    )
    stroke("Lid", [(767, 272), (777, 273), (788, 278), (799, 289)], 2.4, 182, "FBE7CD", parent, rag=0.115)


def engrave(parent):
    pale, indigo = Marks(), Marks()
    for _ in range(624):
        start = rand(0.01, 0.955)
        v = rand(0.038, 0.439)
        length = rand(0.007, 0.049)
        e = rand(-0.016, 0.016)

        def brush(u):
            x, y, z = side(min(0.99, start + length * u), v + e * u)
            return x, y, z + 3

        dark = v > interp(line, start)
        if rand(0, 1) < 0.06:
            dark = not dark
        (indigo if dark else pale).line(brush, rand(0.27, 1.03), n=12, rag=0.64)
    pale.make("Oyster • pigmented fibres", "EED6B5", parent)
    indigo.make("Indigo • dry fibres", "625E84", parent)


def whale(parent):
    grid("Humpback", 418, 170, side, hide(), parent=parent, wrap=True)
    pleats(parent)
    engrave(parent)
    rostrum(parent)
