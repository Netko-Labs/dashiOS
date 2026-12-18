"""Capybara • one continuous head from the nose to the nape, just above the water."""

from math import cos, pi, sin, sqrt, tau
from random import uniform as rand

from brush import Marks, stroke
from coat import fur, whiskers
from ears import crown, pinna
from pigment import Plate
from studio import bell, clamp, grid, group, mix, move, smooth, spline, turn

profile = [
    (1012, 553),
    (1014, 532),
    (1020, 508),
    (1033, 487),
    (1053, 470),
    (1083, 454),
    (1131, 441),
    (1184, 425),
    (1231, 407),
    (1297, 395),
    (1353, 400),
    (1408, 414),
    (1441, 433),
    (1472, 467),
    (1501, 489),
    (1535, 532),
    (1559, 577),
    (1590, 614),
    (1616, 654),
    (1652, 723),
]


def bridge(x):
    for j in range(1, len(profile)):
        if x <= profile[j][0]:
            x0, y0 = profile[j - 1]
            x1, y1 = profile[j]
            xa, ya = profile[max(0, j - 2)]
            xb, yb = profile[min(len(profile) - 1, j + 1)]
            u = clamp((x - x0) / (x1 - x0))
            a = (y1 - ya) * (x1 - x0) / (x1 - xa)
            b = (yb - y0) * (x1 - x0) / (xb - x0)
            return mix(y0, y1, smooth(u)) + u * (1 - u) * (a * (1 - u) - b * u)
    return 723.0


def chin(y):
    d = clamp((y - 542) / 103)
    return 3.76 * sin(d * pi * 1.85) + 26.5 * d**3 + 5.91 * bell(y, 637, 11)


def depth(x, y, top):
    span = min(1, max(0.001, (x - 1009) / 182))
    swell = span**0.379
    h = 168 * swell - 25 * bell(x, 1174, 134) + 23 * bell(y, 554, 68)
    h += 21 * bell(x, 1334, 93) * bell(y, 553, 76)
    h -= 13 * bell(y, 462, 30) * bell(x, 1326, 53)
    return h * sqrt(clamp((y - top) / (736 - top) * (1 - (y - top) / (736 - top)) * 4))


def surface(x, y):
    x -= chin(y) * bell(x, 1012, 48)
    return depth(x, y, bridge(x))


def muzzle():
    p = Plate("Umber • undercoat", "AC6938")
    x = p.axis(p.gen, 0)
    y = p.axis(p.gen, 1)
    q = p.noise(p.vector(p.gen, (16, 23, 24)), 1.0, 4, 0.61, 0.52)
    f = p.noise(p.vector(p.gen, (181, 111, 47)), 1.0, 3, 0.74, 0.43)

    def zone(a, b, w, h):
        u = p.mad(x, 1 / w, -a / w)
        v = p.mad(y, 1 / h, -b / h)
        return p.mad(u, u, p.mul(v, v))

    bridge = zone(0.093, 0.305, 0.145, 0.18)
    fleck = p.mad(f, 0.38, p.mad(q, 0.49, p.mul(y, -0.115)))
    base = p.ramp(
        fleck, [(0.148, "724125"), (0.31, "995A2C"), (0.44, "B07036"), (0.57, "C3864C"), (0.773, "E8B268")]
    )
    cheek = p.mad(zone(0.428, 0.415, 0.183, 0.327), -0.49, p.mul(q, 1.38))
    jaw = p.mad(zone(0.276, 0.603, 0.094, 0.373), -0.774, p.mul(q, 1.65))
    nape = p.mad(zone(0.76, 0.345, 0.141, 0.327), -0.814, p.mul(q, 1.68))
    base = p.blend(p.mul(0.489, p.band(cheek, 0.137, 0.776)), base, "CB8546")
    base = p.blend(p.mul(0.503, p.band(jaw, 0.01, 0.87)), base, "6B391C")
    base = p.blend(p.mul(0.645, p.band(nape, 0.01, 0.87)), base, "6B4326")
    mask = p.mad(bridge, -0.171, p.mad(f, 0.058, p.mad(q, 0.092, 0.688)))
    snout = p.ramp(fleck, [(0.204, "473930"), (0.345, "56443A"), (0.47, "726054"), (0.722, "957559")])
    muzzle = p.band(mask, 0.487, 0.724)
    hide = p.blend(muzzle, base, snout)
    shine = p.band(p.mad(zone(0.481, 0.15, 0.116, 0.074), -1, p.mul(q, 1.377)), 0.096, 0.886)
    hide = p.blend(shine, hide, "E2AA64")
    return p.finish(hide, 0.792)


def head(parent):
    def point(u, v):
        x = 1012 + 640 * (1 - cos(pi * u)) * 0.5
        a = v * tau
        top = bridge(x)
        y = mix(top, 736, (1 - cos(a)) * 0.5)
        z = depth(x, y, top)
        return x + chin(y) * bell(x, 1012, 57), y, z if sin(a) > 0 else -z

    grid("Hydrochoerus", 314, 131, point, muzzle(), parent=parent, wrap=True)
    fur(parent, bridge, surface, chin)
    whiskers(parent, chin)


def nostril(a, b, x, y, angle, s):
    path = [(-12, 4), (-9, -2), (-1, -7), (7, -6), (11, -1), (8, 4), (-1, 6), (-7, 6), (-14, 9)]

    def point(p):
        u, v = p
        return x + s * (u * cos(angle) - v * sin(angle)), y + s * (u * sin(angle) + v * cos(angle))

    outline = spline([point(p) for p in path])
    a.patch([outline(i / 51) for i in range(52)], 205)
    b.line(
        [point(p) for p in [(-13, 2), (-5, -7), (8, -6), (14, -1), (12, 6), (8, 8)]],
        [0.6, 2.9, 3.54, 1.3, 0.6],
        203,
        n=24,
        taper=0.28,
        rag=0.231,
    )


def expression(root):
    dark = Marks()
    warm = Marks()
    nostril(dark, warm, 1105, 513, -0.16, 1.035)
    nostril(dark, warm, 1030, 512, -1.367, 0.774)
    lip = Marks()
    lip.line(
        [(1042, 655), (1058, 634), (1064, 619), (1071, 632), (1089, 655)],
        [8.52, 7.03, 3.8, 5.3, 8.36],
        202,
        n=67,
        taper=0.165,
        rag=0.237,
    )
    lip.make("Lip", "623320", root)
    dark.make("Nostrils", "281D17", root)
    warm.make("Nose • edge", "835338", root)
    groove = [(1064, 482), (1057, 512), (1056, 547), (1059, 586), (1067, 627)]
    stroke("Philtrum", groove, [0.019, 0.74, 1.29, 1.9, 3.29], 205, "533924", root, n=82, taper=0.23, rag=0.33)
    stroke(
        "Rim",
        [(1060, 538), (1061, 575), (1065, 599), (1069, 621)],
        [0.14, 0.94, 1.41, 0.018],
        209,
        "D19B5F",
        root,
        n=35,
        taper=0.15,
        rag=0.48,
    )
    lid = [(1280, 471), (1296, 465), (1312, 466), (1329, 468), (1344, 466), (1358, 462), (1363, 460)]
    stroke(
        "Lower lid",
        [(x, y + 3.7) for x, y in lid],
        [0.1, 3.37, 4.2, 2.24, 0.05],
        216,
        "84482A",
        root,
        n=57,
        rag=0.238,
    )
    stroke(
        "Resting eye",
        lid,
        [0.15, 3.92, 5.58, 5.62, 5.27, 2.1, 0.08],
        218,
        "281A11",
        root,
        n=63,
        taper=0.273,
        rag=0.084,
    )
    lashes = Marks()
    for j in range(6):
        u = 0.52 + 0.055 * j
        x, y = spline(lid)(u)
        lashes.line([(x, y), (x + 3.5, y - 1.0), (x + rand(4, 8), y - rand(3, 5))], 1.09, 219, n=11, taper=0.35)
    lashes.make("Lashes", "2B180F", root)
    stroke(
        "Fold",
        [(1286, 463), (1307, 458), (1332, 461), (1350, 460), (1361, 457)],
        [0.05, 0.95, 0.846, 1.32, 0.12],
        217,
        "8A512C",
        root,
        n=43,
        rag=0.391,
    )
    stroke("Glint", [(1323, 466), (1329, 466), (1337, 465)], 1.27, 220, "CB8E4C", root, n=23, rag=0.24)


def bather():
    # Pivot under the cheek so the chin breaks the water with each breath.
    lift = group("Breath", (1333, 614, 0))
    root = group("Head", (-1333, -614, 0), lift)
    head(root)
    expression(root)
    pinna(root, False)
    pinna(root, True)
    crown(root)

    def breath(t):
        return (1333 + 2 * sin(2 * t), 614 - 3.2 * sin(4 * t) + 0.716 * sin(t * 8), 0)

    move(lift, breath)
    turn(lift, lambda t: (0.007 * sin(2 * t), 0.012 * sin(t), 0.0052 * sin(4 * t + 0.24)), 240)
