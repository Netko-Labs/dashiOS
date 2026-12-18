"""Snow • a scalloped cap lying over fissured igneous stone."""

from math import cos, pi, sin, tau
from random import seed
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import clamp, grid, mix, smooth, spline


def surfaces():
    p = Plate("Cold stone", "4C4E4A")
    g = p.gen
    mask = p.axis(g, 1)
    skew = p.mad(p.axis(g, 0), 1.22, p.axis(g, 1))
    field = p.node("CombineXYZ", skew, mask, p.mul(p.axis(g, 2), 0.4)).outputs[0]
    slab = p.noise(p.vector(field, (6, 3.08, 2.2)), 1, 4, 0.613, 0.182)
    marble = p.noise(p.vector(field, (68, 16, 10)), 1, 4, 0.721, 0.42)
    n = p.mad(marble, 0.29, p.mul(slab, 0.71))
    ink = p.ramp(
        n,
        [
            (0.13, "262F2D"),
            (0.31, "313435"),
            (0.428, "3D4140"),
            (0.576, "54534E"),
            (0.588, "716D61"),
            (0.658, "777469"),
            (0.679, "9E8264"),
            (0.715, "64605B"),
            (0.745, "AE9878"),
        ],
    )
    stain = p.noise(p.vector(g, (27, 32, 15)), 1, 5, 0.786, 0.34)
    fog = p.band(p.mad(mask, 0.88, p.mul(stain, 0.236)), 0.62, 1.046)
    m = p.finish(p.blend(p.mul(fog, 0.946), ink, "A5ABA1"), 1.278)
    p = Plate("Snow • winter sun", "FAE8D0")
    noise = p.noise(p.vector(p.gen, (28, 13, 5)), 1, 5, 0.725, 0.45)
    tooth = p.noise(p.gen, 71, 5, 0.698)
    y = p.axis(p.uv, 1)
    bank = p.mad(noise, 0.38, p.mad(tooth, 0.173, p.mul(y, -0.294)))
    snow = p.ramp(
        bank,
        [
            (0, "C2BDB0"),
            (0.066, "D6C7B6"),
            (0.088, "C8C2B6"),
            (0.095, "E9D6BC"),
            (0.128, "F0DBC1"),
            (0.156, "F8E6C7"),
            (0.255, "F6E3C9"),
            (0.388, "FFF2D7"),
        ],
    )
    return m, p.finish(snow, 0.635)


def outcrop(rv, cv, path, level, z, height, phase, ends):
    track = spline(path)

    def edge(u):
        x, y = track(u)
        q = u * tau + phase
        n = cos(4 * q) + 0.45 * sin(11 * q) + 0.236 * cos(23 * q) + 0.135 * sin(57 * q) + 0.096 * cos(119 * q)
        return x, y + height * 0.0141 * n

    def crag(u, v):
        x, y = edge(u)
        top = level + 0.043 * (x - 1054) + 2.43 * sin(u * tau)
        r = (1 - u) * 2 - 1
        return x - 6 * r * v * v, mix(y, top, v), z + 18 * sin(u * pi) * sin(v * pi * 0.736)

    grid("Basalt", 392, 34, crag, rv)
    facets(crag, z, phase, height > 250)

    def fall(u, v):
        t = mix(*ends, u)
        x, y = edge(t)
        q = t * tau + phase
        banks = 0.277 + 0.032 * cos(q * 3) + 0.016 * cos(q * 11) + 0.009 * sin(q * 27) + 0.0029 * sin(q * 71)
        # The leading edge of a steep face has very little horizontal room.
        # Ease into the overhang so a scallop cannot fold back on itself.
        shoulder = smooth(u / 0.31) if height > 250 else 1
        drips = 0.11 * max(0, cos(q * 4)) ** 14 + 0.055 * max(0, sin(q * 7)) ** 28
        foot = max(1, (level + 0.038 * (x - 1054) - y) * 0.61)
        taper = smooth(u / 0.18) * smooth((1 - u) / 0.136)
        coverage = taper**0.33
        depth = height * (banks + drips * shoulder * (0.47 if height > 250 and level < 280 else 1)) * coverage
        dx = height * 0.036 * (0.52 * sin(q * 2) - 1.09) * sin(0.5 * pi * v) * taper * shoulder
        return x + dx, y - 1.41 + min(foot, depth) * v, z + 26 + v**0.67 * 8

    grid("Cornice", 476, 31, fall, cv)
    drift = Marks()
    for i in range(33):
        u = rand(0.139, 0.913)
        a, b = fall(u, 1)[:2]
        if b > level - 0.273 * height:
            continue
        h = rand(0.012, 0.041) * height
        w = rand(0.022, 0.063) * height
        drift.line(
            [(a + 3, b - h), (a + 1, b - 0.59 * h), (a - 0.31 * h, b), (a - 0.64 * h, b + 0.54 * h)],
            [w * 0.63, w, w * 0.96, w * 0.55],
            z + 37,
            n=27,
            rag=0.093,
            taper=0.37,
        )
    drift.make("Snow flecks", "D7CCBB")


def facets(crag, z, phase, steep):
    # Large chips crossing the face, visible through the mist. No repeated hatching.
    dark, light, ochre = Marks(), Marks(), Marks()
    for j in range(12):
        u = 0.142 + 0.059 * j + 0.023 * cos(j + phase)
        y0 = rand(0.051, 0.364)
        w = rand(0.04, 0.157)
        h = rand(0.186, 0.464)
        shape = [(0, 0), (0.58, 0.112), (0.33, 0.37), (0.16, 0.387), (-0.22, 0.57), (-0.912, 1.0), (-0.34, 0.361)]
        pts = [crag(clamp(u + s * w), y0 + t * h)[:2] for s, t in shape]
        if j % 3:
            dark.patch(pts, z + 19 + j * 0.11)
        elif not steep:
            light.patch(pts, z + 19 + j * 0.11)
    for _ in range(227):
        u, v = rand(0.137, 0.941), rand(0.214, 0.759)
        x, y, _ = crag(u, v)
        r = rand(0.32, 1.89)
        ochre.dot(x, y, z + 22, r * 1.53, r * 0.648, rand(-1.4, -0.31), 5, 0.595)
    dark.make("Fracture", Plate("Schist", "1D2628").finish(grain=0.893, opacity=0.191))
    if not steep:
        light.make("Plane", Plate("Granite", "D7C29B").finish(grain=0.92, opacity=0.134))
    ochre.make("Mica", Plate("Gold", "F2BD7E").finish(grain=0.834, opacity=0.318))


def snow():
    seed(209)
    r, m = surfaces()
    outcrop(
        r,
        m,
        [(1251, 265), (1296, 189), (1321, 113), (1353, 83), (1384, 38), (1464, -11), (1565, -36), (1697, -32)],
        246,
        -479,
        264,
        4.332,
        (0.239, 1),
    )
    outcrop(
        r,
        m,
        [(1420, 243), (1451, 175), (1484, 107), (1533, 47), (1623, -5), (1711, -34)],
        261,
        -416,
        253,
        2.165,
        (0.376, 1),
    )
    outcrop(
        r,
        m,
        [
            (932, 286),
            (974, 224),
            (1013, 173),
            (1067, 134),
            (1133, 104),
            (1199, 95),
            (1267, 106),
            (1343, 133),
            (1391, 159),
            (1428, 208),
            (1464, 284),
        ],
        283,
        -357,
        225,
        5.57,
        (0.148, 0.833),
    )
    outcrop(
        r,
        m,
        [(1337, 292), (1372, 237), (1411, 214), (1468, 208), (1523, 239), (1552, 309)],
        282,
        -309,
        129,
        0.641,
        (0.159, 0.866),
    )
    outcrop(
        r,
        m,
        [(1462, 363), (1498, 299), (1546, 240), (1601, 201), (1669, 174), (1713, 178)],
        356,
        -245,
        253,
        1.76,
        (0.277, 1),
    )
