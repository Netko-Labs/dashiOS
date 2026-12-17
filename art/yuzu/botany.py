"""Pigmented yuzu peel and folded leaves. A fruit and its calyx hang from a shared pivot."""

from math import cos, pi, sin
from random import choice
from random import uniform as rand

from brush import Marks, oval, stroke, volume
from pigment import Plate
from studio import bell, grid, group, interp, normal, smooth, spline, title, turn


def leaf_ink(c, back):
    p = Plate("Back of leaf" if back else "Leaf • malachite", c)
    fibre = p.noise(p.vector(p.uv, (8, 21, 1)), 1, 4, 0.63, 0.35)
    n = p.noise(p.vector(p.gen, (27, 22, 12)), 1, 4, 0.66)
    tooth = p.noise(p.vector(p.gen, (160, 117, 55)), 1, 3, 0.7)
    base = p.blend(p.band(fibre, 0.21, 0.72), c, "789278" if back else "546731")
    stain = p.mad(n, 0.37, p.mad(fibre, 0.274, p.mul(tooth, 0.46)))
    marks = p.ramp(stain, [(0.45, 0), (0.623, 0), (0.637, 0.56), (0.656, 0.82), (0.69, 1.0)])
    return p.finish(p.blend(marks, base, "E1C978"), 0.80)


def leaf(parent, path, width, z, back=False, freq=2, strength=1):
    x, y = path[0]
    root = group("Petiole", (x, y, z), parent)
    spine = spline([(a - x, b - y) for a, b in path])
    phase = rand(-pi, pi)
    a = rand(0.02, 0.048) * strength
    sheltered = min(x for x, _ in path) < 768
    exposure = 0.041 if min(b for _, b in path) < 25 else 0.145 if sheltered else 1

    def wind(t):
        twist = 0.063 * sin(t * freq + phase)
        rise = 0.048 * sin((freq + 1) * t + phase)
        wave = a * sin(freq * t + phase) + 0.008 * sin(5 * t)
        return (twist * exposure, rise * exposure, wave * exposure)

    # Preserve the opening drawing. The long leaves over the desktop catch
    # less of the breeze than the tips beside the bird.
    rest = wind(0)

    def sway(t):
        return tuple(start + (angle - start) * 0.32 for start, angle in zip(rest, wind(t)))

    turn(root, sway if sheltered else wind, 240)
    tone = choice(["517461", "4D725D"]) if back else choice(["34451F", "3A502C", "3C4A1E"])

    def surface(u, v):
        cx, cy = spine(u)
        nx, ny = normal(spine, u)
        t = 2 * v - 1
        side = 1 + 0.12 * sin(5 * u + 2 * phase + t * 2) + 0.025 * sin(30 * u + t * 4)
        r = t * interp(width, u) * side * smooth((u - 0.054) / 0.116)
        r += t * smooth((u - 0.054) / 0.116) * sin(pi * u) * (0.72 * cos(65 * u + t) + 0.39 * cos(302 * u + phase))
        r -= t * 4 * (bell(u, 0.19 + 0.03 * phase, 0.008) + bell(u, 0.56 + 0.06 * phase, 0.004))
        h = sin(pi * u) * (11 * sin(3 * u + phase) - 0.18 * abs(r) + 0.08 * r * sin(8 * u + phase))
        return (cx + r * nx, cy + r * ny, h)

    grid("Leaf", 140, 12, surface, leaf_ink(tone, back), parent=root)

    def mid(u):
        x, y, z = surface(0.072 + 0.928 * u, 0.5)
        return x, y, z + 1.55

    stroke(
        "Midrib",
        mid,
        [0.61, 3.42, 4.07, 2.31, 0.39],
        0,
        "E9CD8D" if back else "F1D687",
        root,
        n=96,
        rag=0.108,
        taper=0.437,
    )

    def join(t):
        a, b, c = surface(t * 0.098, 0.5)
        dx, dy = normal(spine, 0.071)
        return a + dx * sin(pi * t) * 1.53, b + dy * sin(pi * t) * 1.53, c + 1.11

    stroke("Leaf stalk", join, [4.16, 5.47, 3.85, 1.26], 0, "445227", root, n=27, taper=0.092, rag=0.14)
    oval("Leaf scar", 0, 0, 0.82, 2.21, 2.28, "444326", root, n=13, rough=0.28)
    if not back:

        def tipped(t):
            x, y, z = surface(0.146 + 0.854 * t, 1.0)
            return x, y, z + 1

        stroke("Sliver of ground", tipped, [0.47, 1.51, 1.72, 0.77, 0.34], 0, "D2D593", root, n=141, rag=0.22)
    secondary = Marks()
    for j in range(9):
        t0 = rand(0.163, 0.75)
        v1 = choice([0.08, 0.89])

        def vein(s):
            x, y, z = surface(t0 + s * 0.17, 0.5 + s * (v1 - 0.5))
            return x, y, z + 0.67

        secondary.line(vein, rand(0.27, 0.76), n=14, rag=0.45)
    secondary.make("Veins", "9C9F5C" if back else "A89558", root)
    return root


def bough(parent, points, width, z):
    p = Plate("Bark • sumi", "292518")
    n = p.noise(p.vector(p.gen, (22, 14, 6)), 1, 4, 0.75, 0.26)
    g = p.noise(p.vector(p.gen, (149, 100, 19)), 1, 3, 0.65, 0.2)
    bark = p.ramp(
        p.mad(n, 0.4, p.mul(g, 0.6)),
        [
            (0.1, "110F0B"),
            (0.43, "252019"),
            (0.55, "363123"),
            (0.59, "423B21"),
            (0.62, "928149"),
            (0.682, "D8C77D"),
        ],
    )
    if title == "orchard":
        torn = p.noise(p.vector(p.gen, (43, 32, 7)), 1, 4, 0.74, 0.34)
        fleck = p.ramp(p.mad(torn, 0.58, p.mul(g, 0.42)), [(0.611, 0), (0.63, 0.053), (0.676, 0.818), (0.772, 1)])
        bark = p.blend(fleck, bark, "C7BE72")
        if max(width) < 12:
            exposed = p.ramp(torn, [(0.159, 0.038), (0.474, 0.087), (0.48, 0.394), (0.541, 0.622), (0.674, 0.762)])
            bark = p.blend(exposed, bark, "6A6B32")

    def rough(u, v, r, d):
        e = 1 + 0.088 * sin(u * 51 + v * 7) + 0.046 * cos(v * 5 + u * 179) + 0.045 * sin(u * 314 + v * 11)
        knuckles = 0.36 * bell(u, 0.171, 0.018) + 0.28 * bell(u, 0.50, 0.019) + 0.49 * bell(u, 0.804, 0.016)
        if title == "orchard":
            e += 0.061 * sin(44 * u + 11 * v) + 0.033 * sin(151 * u + 9 * v)
            if max(width) < 12:
                e = 0.98 + (e - 1) * 0.464
            else:
                knuckles += (
                    0.292 * bell(u, 0.237, 0.009) + 0.316 * bell(u, 0.479, 0.014) + 0.31 * bell(u, 0.864, 0.009)
                )
        return r * (e + knuckles), d * (e + knuckles)

    volume(
        "Bough",
        [(x, y, z) for x, y in points],
        width,
        width,
        p.finish(bark, 0.84),
        parent,
        nu=160,
        nv=18,
        relief=rough,
    )
    bark_details(parent, points, width, z)


def bark_details(parent, points, width, z):
    path = spline(points)
    for t in (0.171, 0.50, 0.804):
        r = interp(width, t)
        x, y = path(t)
        nx, ny = normal(path, t)
        s = rand(-1.0, 1.0)
        x, y = x + r * nx * s, y + r * ny * s
        oval(
            "Knot",
            x,
            y,
            z + 1.5 * r,
            r * 0.65,
            r * 0.58,
            "302918",
            parent,
            n=21,
            rough=0.365 if title == "orchard" else 0.16,
        )
        off = rand(-1.9, 2.6)
        arc = [
            (x + r * 0.48 * cos(a + off), y + r * 0.42 * sin(a + off))
            for a in [2, 2.6, 3.4, 4.25, 5, 5.9, 6.7, 7.1]
        ]
        if title == "orchard":
            arc = arc[2:-1]
        stroke("Knot ring", arc, r * 0.11, z + 1.6 * r, "665C32", parent, rag=0.64)
    moss = Marks()
    grain = Marks()
    for j in range(60):
        u = rand(0, 1)
        r = interp(width, u)
        x, y = path(u)
        nx, ny = normal(path, u)
        x += nx * r * 0.56
        y += ny * r * 0.56
        for i in range(4):
            grain.dot(
                x + rand(-r, r) * 0.32,
                y + rand(-r, r) * 0.32,
                z + r + 1,
                r * rand(0.045, 0.24),
                rough=0.557 if title == "orchard" else 0.45,
            )
        if j % 8 == 0:
            moss.dot(x, y, z + r + 2, r * rand(0.06, 0.21), rough=0.21)
    grain.make("Torn bark", "59532D" if title == "orchard" else "433720", parent)
    moss.make("Lichen", "716332" if title == "orchard" else "A4A145", parent)
