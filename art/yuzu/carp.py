"""A longfin koi. The body loft and the individual rays of its fins share a travelling spine wave."""

from math import pi, sin, sqrt, tau
from random import seed

import numpy as np
from brush import stroke, volume
from pigment import Plate, ink
from silk import plume
from studio import (
    H,
    bell,
    coords,
    grid,
    group,
    interp,
    mix,
    move,
    normal,
    oscillate,
    scene,
    spline,
)


def kohaku(index):
    p = Plate("Kohaku • vermilion and shell", "E2B981")
    u = p.axis(p.uv, 0)
    across = p.calc("COSINE", p.mul(p.axis(p.uv, 1), tau))
    n = p.noise(p.vector(p.gen, (6, 6, 1.7)), 1.9, 5, 0.61, 0.2)
    patch = p.noise(p.vector(p.gen, (3, 3, 1)), 1.9, 5, 0.62, 0.24)
    field = p.mad(n, 0.38, patch)
    mask = 0.0
    # Hand placed hi markings, with broken edges where the pigment runs.
    spots = [
        [
            (0.130, -0.11, 0.116, 1.67),
            (0.235, 0.28, 0.126, 0.88),
            (0.33, -0.81, 0.112, 0.78),
            (0.44, -0.488, 0.066, 0.48),
            (0.543, 0.59, 0.116, 0.71),
            (0.68, 0.373, 0.164, 0.95),
            (0.87, -0.062, 0.128, 1.1),
        ],
        [
            (0.144, 0.37, 0.116, 0.791),
            (0.225, 0.72, 0.139, 0.695),
            (0.473, -0.48, 0.122, 0.763),
            (0.621, 0.37, 0.132, 0.51),
            (0.882, -0.42, 0.096, 0.78),
            (0.926, 0.37, 0.076, 0.51),
        ],
    ]
    for center, y, r, h in spots[index]:
        a = p.mad(u, 1 / r, -center / r)
        b = p.mad(across, 1 / h, -y / h)
        radius = p.mad(a, a, p.mul(b, b))
        cut = p.mad(radius, -0.37, 1.01)
        mask = p.calc("MAXIMUM", mask, cut)
    dye = p.band(p.plus(mask, field), 1.327, 1.357)
    worn = p.noise(p.gen, 44, 3, 0.65)
    white = p.ramp(
        p.mad(patch, 0.4, p.mul(worn, 0.6)),
        [(0.18, "856747"), (0.33, "C2A375"), (0.49, "DDB883"), (0.72, "E8C990")],
    )
    scarlet = p.ramp(
        p.mad(patch, 0.6, p.mul(worn, 0.4)),
        [(0.22, "862217"), (0.47, "BC2607"), (0.64, "CF3511"), (0.85, "ED6D26")],
    )
    body = p.blend(dye, white, scarlet)
    hairs = p.noise(p.vector(p.gen, (8, 88, 18)), 1.0, 4, 0.62, 0.4)
    comb = p.mad(hairs, 0.167, p.mad(worn, 0.068, u))
    body = p.blend(p.band(comb, 1.012, 1.04), body, white)
    return p.finish(body, 0.714, p.band(comb, 1.123, 1.045))


def fins(root, i):
    if i == 0:
        plume(
            root,
            [(1072, 157), (971, 146), (876, 139), (798, 149), (744, 161), (698, 210), (648, 318)],
            [13, 32, 42, 38, 31, 10, 0],
            -5,
            60,
            5,
        )
        plume(
            root,
            [(1009, 154), (958, 164), (892, 208), (838, 284), (777, 340), (747, 411), (769, 487)],
            [13, 26, 32, 43, 32, 7, 0],
            2,
            56,
            9,
        )
        plume(root, [(1026, 154), (941, 170), (873, 204), (800, 278), (768, 327)], [9, 25, 31, 19, 0], 14, 32, 4)
        plume(
            root,
            [(1081, 163), (975, 129), (892, 109), (816, 130), (756, 175), (724, 225)],
            [8, 26, 33, 19, 12, 0],
            -16,
            31,
            2,
        )
        plume(
            root,
            [(1206, 195), (1104, 148), (1042, 96), (970, 61), (870, 48), (804, 91)],
            [13, 22, 27, 17, 7, 0],
            -25,
            33,
        )
        plume(root, [(1252, 288), (1195, 288), (1134, 285), (1077, 291), (1007, 271)], [3, 25, 34, 22, 0], -58, 38)
        plume(root, [(1261, 271), (1274, 218), (1281, 163), (1254, 115), (1174, 66)], [8, 17, 26, 10, 0], -61, 30)
        plume(root, [(1188, 221), (1116, 217), (1057, 212), (1025, 191)], [6, 14, 8, 0], -24, 19)
    else:
        plume(
            root,
            [(1273, 793), (1187, 822), (1099, 848), (1027, 854), (938, 800), (873, 785), (824, 824)],
            [12, 35, 43, 43, 36, 14, 0],
            -5,
            65,
        )
        plume(
            root,
            [(1241, 807), (1155, 806), (1069, 783), (1001, 716), (951, 651), (903, 616), (823, 626)],
            [11, 25, 37, 39, 32, 6, 0],
            2,
            54,
            8,
        )
        plume(
            root,
            [(1268, 793), (1172, 804), (1071, 812), (985, 788), (947, 794), (890, 800)],
            [5, 18, 23, 17, 7, 0],
            21,
            30,
        )
        plume(
            root,
            [(1258, 802), (1141, 832), (1018, 858), (925, 825), (877, 796), (815, 829)],
            [9, 31, 32, 19, 8, 0],
            -14,
            27,
            2,
        )
        plume(root, [(1418, 681), (1342, 740), (1261, 745), (1195, 715), (1107, 718)], [8, 17, 23, 19, 0], -31, 26)
        plume(root, [(1464, 506), (1419, 542), (1352, 579), (1314, 625), (1247, 664)], [6, 17, 35, 21, 0], -40, 34)
        plume(root, [(1514, 491), (1552, 548), (1595, 616), (1609, 672), (1576, 733)], [10, 19, 31, 12, 0], -56, 37)
        plume(root, [(1473, 623), (1484, 694), (1459, 752), (1361, 807)], [7, 16, 15, 0], -34, 20)


def face(root, i, path, width, thick):
    along = spline(path)
    for side in [-1, 1]:

        def point(u, r, lift=0):
            x, y, z = along(u)
            nx, ny = normal(along, u)
            w = width(u) * r * side
            return (x + nx * w, y + ny * w, z + thick(u) * sqrt(max(0.0, 1 - r * r)) + lift)

        # The eye is seen edge-on. Its pale surround breaks the silhouette just behind the lips.
        def socket(u, v):
            w = max(0, sin(pi * u)) ** 0.59
            bend = 0.083 * bell(u, 0.57, 0.346) * w
            return point(0.066 + 0.059 * u, mix(0.966 - 0.122 * w, 1.0 + bend, v), 0.94 + 2.62 * w)

        grid("Gill cover • eye", 64, 12, socket, ink("E5C385"), parent=root)

        def fold(u):
            x, y, z = socket(0.15 + 0.71 * u, 0.42 + 0.172 * sin(3 * u))
            return x, y, z + 3.95

        stroke("Eyelid", fold, [0.1, 0.871, 0.64, 0.023], 0, "BC8045", root, n=29, rag=0.232)
        # The operculum hooks forward and then follows the flank.
        gill = spline(
            [(0.212, 0.974), (0.188, 0.91), (0.177, 0.806), (0.204, 0.744), (0.253, 0.825), (0.292, 0.981)]
        )
        shade = "CE8045" if i == 0 or side == 1 else "846A4A"
        for offset, c in [(0, shade), (0.004, "ECC17B")]:

            def contour(t):
                u, r = gill(t)
                return point(u + offset, r, 3.0)

            stroke("Gill", contour, [0.11, 1.23, 0.95, 0.68, 0.12], 0, c, root, n=53, rag=0.32)

        def lip(t):
            return point(0.007 + 0.0225 * t**2, 0.94 * t, 3)

        stroke("Lip", lip, [1.25, 1.5, 1.11, 0.38], 0, "996236", root, n=29, rag=0.28, taper=0.09)
    if not i:
        arcs = [
            [(1286, 336), (1256, 362), (1215, 359), (1173, 369)],
            [(1295, 338), (1278, 360), (1282, 371), (1300, 379)],
        ]
    else:
        arcs = [
            [(1427, 425), (1407, 385), (1416, 351), (1435, 336), (1422, 311)],
            [(1432, 424), (1403, 441), (1395, 478), (1368, 505)],
        ]
    for line in arcs:
        stroke("Barbel", line, [2.5, 1, 0.61], 35, "E8B971", root, taper=0.28, n=46)


def flex_fish(root, i):
    # Travel from the gills to the caudal peduncle. Depth changes delay the distal rays.
    center = (1298, 350) if not i else (1441, 409)
    for obj in [o for o in scene.objects if o.parent == root and o.type == "MESH"]:
        p = coords(obj)
        x = p[:, 0] - center[0]
        y = p[:, 1] - center[1]
        s = np.clip((-0.88 * x + (-0.42 if not i else 0.68) * y) / 670, 0, 1.25)
        bend = 32 * s**1.68
        extra = 3.4 if obj.name.startswith(("Chiffon", "Fin rays")) else 0
        direction = np.column_stack((y / 720, -x / 720, np.full_like(x, 0.24)))
        direction[:, 1] *= np.clip(np.minimum(p[:, 1] - 15, H - 17 - p[:, 1]) / 104, 0.03, 1)
        phase = -4.75 * s - 1.3 * i + 0.003 * p[:, 2]
        oscillate(obj, "Swimming", direction * (bend + extra)[:, None], phase, 6 + 2 * i)
        if extra:
            flutter = np.column_stack((np.sin(0.015 * x), np.cos(0.013 * y), np.ones_like(s)))
            oscillate(obj, "Undulation", flutter * (1.3 + 2.4 * s)[:, None], phase + 0.011 * y, 10 + i * 3)

    # Slow, opposing arcs towards or away from the rain drop.
    def arc(t):
        if i:
            return (14 * sin(2 * t), 14 * sin(t) - 2, 0)
        return (-19 * sin(t), 9 * sin(2 * t) + 3, 0)

    move(root, arc)


def koi(i):
    root = group(["Upper • Kohaku", "Lower • Kohaku"][i])
    if not i:
        path = [(1308, 353, 27), (1255, 271, 29), (1192, 215, 26), (1118, 176, 19), (1045, 154, 15), (936, 149, 5)]
        half = [0, 40, 51, 55, 53, 48, 41, 39, 33, 26, 20, 15]
    else:
        path = [
            (1441, 399, 25),
            (1471, 478, 27),
            (1472, 564, 25),
            (1435, 663, 22),
            (1364, 741, 17),
            (1284, 793, 13),
            (1164, 828, 6),
        ]
        half = [0, 43, 53, 58, 55, 47, 41, 36, 29, 24, 21, 14]

    def width(u):
        if u < 0.092:
            return half[1] * sqrt(max(0, 1 - ((0.092 - u) / 0.092) ** 1.595)) + 1.44 * bell(u, 0.092, 0.021)
        return (
            interp(half, u)
            + 1.44 * bell(u, 0.092, 0.021)
            - 1.6 * bell(u, 0.217, 0.035)
            + 2.4 * bell(u, 0.276, 0.061)
        )

    def depth(u):
        return 0.92 * width(u)

    seed(361 + i * 927)
    fins(root, i)
    volume("Kohaku", path, width, depth, kohaku(i), root, nu=398, nv=84)
    if not i:
        plume(root, [(1183, 211), (1151, 194), (1090, 170), (1011, 159), (922, 188)], [1, 7, 13, 7, 0], 76, 23)
    else:
        plume(root, [(1460, 621), (1418, 677), (1375, 710), (1333, 722), (1281, 750)], [2, 9, 10, 7, 0], 83, 23)
    face(root, i, path, width, depth)
    flex_fish(root, i)
