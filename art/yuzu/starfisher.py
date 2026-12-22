"""Starfisher • the moon rests on a breaching humpback."""

from math import cos, pi, sin
from random import uniform as rand

import numpy as np
from brush import Marks
from cirrus import clouds
from flukes import fins
from humpback import whale
from pigment import Plate, pigment
from studio import coords, grid, group, layer, mix, oscillate, paper, scene, spline


def sky():
    p = Plate("Aizuri • night", "142457")
    n = p.noise(p.vector(p.gen, (167, 94, 1)), 1, 5, 0.79, 0.24)
    fibres = p.noise(p.vector(p.gen, (443, 312, 1)), 1, 4, 0.76, 0.53)
    blue = p.ramp(
        p.mad(n, 0.58, p.mad(fibres, 0.42, p.mul(p.axis(p.gen, 1), 0.118))),
        [(0.14, "0B1443"), (0.42, "102055"), (0.596, "172862"), (0.91, "273983")],
    )
    paper(p.finish(blue, 0.938))


def moon(parent):
    p = Plate("Waxing • gold leaf", "EDB348")
    n = p.noise(p.gen, 23, 5, 0.78, 0.27)
    light = p.mad(p.axis(p.gen, 1), 0.354, p.mul(n, 0.591))
    gold = p.ramp(
        light, [(0.13, "986428"), (0.31, "B17E38"), (0.558, "D59239"), (0.59, "F9CF77"), (0.78, "FFE3A4")]
    )

    def face(u, v):
        a = (u - 0.5) * 3.86
        b = pi * (u - 0.5)
        x = mix(60 * sin(a), 56.19 * sin(b), v)
        y = mix(60 * cos(a), -21.089 + 56.19 * cos(b), v)
        return (1115 + 0.703 * x + 0.711 * y, 273 - 0.711 * x + 0.703 * y, -60 + 4 * sin(pi * v))

    grid("Gold crescent", 146, 11, face, p.finish(gold, 0.53), parent=parent)


def spray(parent):
    gold = Marks()
    paths = [
        [(534, 99), (698, 132), (814, 188), (933, 254), (1060, 289)],
        [(1175, 304), (1291, 323), (1410, 292), (1485, 256), (1542, 146)],
        [(1619, 161), (1635, 345), (1596, 437), (1460, 552), (1347, 606), (1215, 635)],
        [(1296, 648), (1378, 710), (1359, 757), (1134, 703), (981, 644), (910, 570)],
        [(646, 440), (702, 506), (729, 540)],
    ]
    for arc in paths:
        f = spline(arc)
        for i in range(81):
            u = rand(0, 1)
            x, y = f(u)
            s = rand(-1, 1)
            z = rand(-1, 1)
            w = rand(0.42, 1.51) * (2.8 if i % 17 == 0 else 1)
            gold.dot(x + 19 * s, y + rand(-19, 19), -65 + z, w, w * 0.64, rand(-0.68, 0.55), 7, 0.75)
    o = gold.make("Gold dust", pigment("Mica", "A65F10", "F0BA59", 45, 0.83, 0.71), parent)
    x, y, z = coords(o).T
    d = np.column_stack((np.cos(0.004 * y), np.sin(0.013 * x), np.zeros_like(x)))
    oscillate(o, "Lift", d * 4, x * 0.021 - y * 0.012, 2)


def motion(parent):
    for obj in (o for o in scene.objects if o.parent == parent):
        p = coords(obj)
        x, y = p[:, :2].T
        s = np.clip((x - 662) / 966, 0, 1)
        # Begin the lift gradually behind the head. Keep the engraved throat
        # steady where it meets the open indigo.
        shoulder = np.clip(s / 0.213, 0, 1)
        s *= shoulder * (2 - shoulder)
        phase = -3.15 * s
        bend = np.column_stack((-2.43 * s, 1.21 * s + 14.7 * s**2, 3.3 * s))
        oscillate(obj, "Rise", bend, phase, 2)
        if obj.name.startswith(("Near fin", "Far fin")):
            near = obj.name.startswith("Near")
            a, b = (907, 396) if near else (773, 450)
            k = np.clip(((x - a) + (y - b)) / 214, 0, 1)
            hinge = np.column_stack((-(y - b), x - a, 1.66 * (y - b)))
            oscillate(obj, "Pectoral stroke", hinge * (k * 0.03)[:, None], -k * 1.89 + (0 if near else 1.7), 3)
        if obj.name.startswith(("Fluke", "Keel")):
            k = np.clip((223 - y) / 138, 0, 1)
            angle = np.column_stack((188 - y, x - 1540, y - 172))
            oscillate(obj, "Fluke stroke", angle * (k * 0.066)[:, None], k * 1.1, 2)


layer("01 • Indigo sky")
sky()
layer("02 • Humpback")
body = group("Megaptera")
whale(body)
layer("03 • Fins")
fins(body)
layer("04 • Crescent")
moon(body)
layer("05 • Mica spray")
spray(body)
motion(body)


layer("06 • Violet banks")
clouds()
