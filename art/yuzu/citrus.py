"""Citrus junos. A folded rind, carved flecks of ochre and a recessed calyx."""

from math import cos, exp, pi, sin, tau
from random import uniform as rand

from brush import Marks, oval, stroke
from pigment import Plate
from studio import grid, group, title


def peel(r):
    p = Plate("Yuzu • gamboge and ochre", "FFBD09")
    fleck = p.noise(p.gen, 25, 4, 0.74, 0.38)
    pores = p.noise(p.gen, max(52, r * 0.773), 2, 0.7, 0.21)
    flake = p.noise(p.gen, 8, 5, 0.62, 0.14)
    a = p.axis(p.uv, 1)
    ribs = p.calc("COSINE", p.mul(a, 8 * tau))
    x, y, z = [p.axis(p.gen, i) for i in range(3)]
    # Cut the ink into islands that follow the segmented shoulders and lower rim.
    fold = p.mad(ribs, -0.018, p.mul(flake, 0.16))
    pressure = p.mad(y, 0.143, p.mad(x, 0.137, p.mul(z, -0.221)))
    value = p.mad(fleck, 0.458, p.mad(pores, 0.24, p.plus(fold, pressure)))
    cut = p.ramp(
        value,
        [
            (0.09, "FFCF23"),
            (0.288, "FFC817"),
            (0.305, "FFBD04"),
            (0.377, "FFBF03"),
            (0.395, "FFB80A"),
            (0.447, "FFBE06"),
            (0.45, "EE8203"),
            (0.51, "E57704"),
            (0.53, "D56306"),
            (0.74, "D75F0D"),
        ],
    )
    stain = p.noise(p.vector(p.gen, (12, 16, 7)), 1, 3, 0.688, 0.413)
    mottling = p.mad(stain, 0.542, p.mad(fleck, 0.476, p.mul(pores, 0.166)))
    pick = p.mad(y, 0.073, p.mad(x, 0.042, -0.027 if r < 127 else -0.04))
    mottling = p.plus(mottling, pick)
    islands = p.ramp(mottling, [(0.588, 0), (0.66, 0.022), (0.673, 0.962), (0.707, 0.994), (0.751, 1)])
    cut = p.blend(islands, cut, "E97402")
    speck = p.band(pores, 0.663, 0.685)
    gold = p.band(fleck, 0.658, 0.672)
    if title == "saffron-bath":
        ochre = p.mad(y, 0.37, p.mad(x, 0.29, p.mul(fleck, 0.53)))
        shade = p.ramp(ochre, [(0.0, "FFE7B5"), (0.39, "F6C66C"), (0.56, "E49931"), (0.785, "BB600D")])
        cut = p.blend(0.791, cut, shade)
        pips = p.band(p.mad(pores, 0.68, p.mul(fleck, 0.32)), 0.626, 0.644)
        cut = p.blend(pips, cut, "AA530D")
        hollows = p.band(p.noise(p.gen, 42, 2, 0.53, 0.107), 0.658, 0.706)
        cut = p.blend(p.mul(0.781, hollows), cut, "AC5F0A")
    return p.finish(p.blend(gold, p.blend(speck, cut, "DC7E0A"), "FFD644"), grain=0.58)


def lobes(r, phase):
    def globe(u, v):
        a = tau * v
        t = pi * (u - 0.5)
        h = sin(t)
        segment = cos(8 * a + phase + t * 0.68)
        s = max(0, cos(t)) ** 0.962
        d = s * (1 + 0.012 * segment + 0.006 * cos(15 * a - t + phase) + 0.012 * sin(6 * t + 3 * a + phase))
        d += 0.003 * sin(29 * a + 17 * t) * cos(t) + 0.0043 * cos(48 * a + 24 * t) * s
        x = d * cos(a) + 0.113 * h - 0.032 * sin(2 * t) + 0.006 * cos(t * 8) + 0.0031 * cos(t * 34 + 4 * a) * s
        z = d * sin(a)
        crease = 0.051 if t < 0 else 0.019
        dip = 0.217 if t < 0 else 0.04
        y = h * (1 - dip * exp(-s * s * 17) + crease * segment * s + 0.018 * cos(5 * a + 1.4 * t) * s)
        y += 0.008 * sin(14 * a + 2 * t + phase) * s + 0.005 * cos(a * 37) * s
        # The shoulders tip forward to expose the hollow at the stem.
        return (r * x, 0.878 * r * (0.929 * y + 0.37 * z), 0.84 * r * (0.929 * z - 0.37 * y))

    return globe


def flecks(parent, r, globe):
    deep, sun, rind = Marks(), Marks(), Marks()
    for _ in range(1350):
        u = rand(0.077, 0.89)
        v = rand(0.012, 0.497)
        x, y, z = globe(u, v)
        brush = deep if rand(0, 1) < 0.39 + 0.35 * (x + y) / r else sun
        brush.dot(x, y, z + r * 0.013, r * rand(0.001, 0.0076), r * rand(0.0014, 0.009), rand(-1, 1), 7, 0.68)
    for i in range(8):
        v = 0.011 + i * 0.065
        for _ in range(29):
            u = rand(0.03, 0.27)
            a = rand(-0.016, 0.016) + v
            x, y, z = globe(u, a)
            w = r * rand(0.0017, 0.008)
            rind.dot(x, y, z + 0.035 * r, w * 1.75, w, rand(-0.66, 0.52), 6, 0.61)
        length = rand(0.106, 0.249)

        def groove(t):
            x, y, z = globe(0.032 + t * length, v + 0.014 * sin(t * pi))
            return x, y, z + r * 0.028

        rind.line(groove, [r * 0.017, r * 0.0069, r * 0.0018], n=54, rag=0.82)
    deep.make("Oil glands", "DF7F06", parent)
    sun.make("Dry brush", "FFE359", parent)
    rind.make("Creases", "F59A08", parent)


def calyx(body, r):
    x, y = -0.117 * r, -0.647 * r
    oval("Recess", x, y, 0.73 * r, 0.076 * r, 0.027 * r, "8F500F", body, n=20, rough=0.19)
    for i in range(6):
        a = tau * i / 6 + 0.21
        h = rand(0.066, 0.118) * r
        path = [
            (x, y),
            (x + 0.39 * h * cos(a), y + 0.17 * h * sin(a)),
            (x + h * cos(a), y + 0.42 * h * sin(a) + rand(-0.011, 0.019) * r),
        ]
        stroke(
            "Sepal",
            path,
            [0.03 * r, 0.034 * r, 0.001 * r],
            r * (0.76 + 0.002 * i),
            "44411C",
            body,
            taper=0.22,
            n=20,
            rag=0.27,
        )
    oval("Stalk base", x, y - 0.021 * r, 0.79 * r, 0.037 * r, 0.03 * r, "353118", body, n=21, rough=0.18)


def fruit(parent, at, r, phase=0, tilt=0):
    body = group("Yuzu", at, parent)
    body.rotation_euler = (0, 0, tilt)
    globe = lobes(r, phase)
    grid("Dimpled peel", 214, 313, globe, peel(r), parent=body, wrap=True)
    flecks(body, r, globe)
    calyx(body, r)
    return body
