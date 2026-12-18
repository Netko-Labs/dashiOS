"""Leaf sprays on flexible spurs, with a second ochre block near the fireflies."""

from math import cos, pi, sin, tau
from random import randrange
from random import uniform as rand

import numpy as np
from brush import Marks
from pigment import Plate
from studio import clamp, coords, oscillate


def mineral(index):
    lo, mid, hi = [
        ("0A322D", "0F3832", "183D32"),
        ("12372E", "1A422F", "295235"),
        ("183D30", "2A502E", "385A38"),
        ("1C442F", "345936", "42613B"),
        ("344E23", "5C692F", "9B8933"),
        ("556227", "988533", "B79D33"),
    ][index]
    p = Plate("Foliage • " + mid, mid)
    age = p.noise(p.vector(p.gen, (124, 37, 6)), 1, 4, 0.71, 0.57)
    dry = p.noise(p.vector(p.gen, (318, 115, 8)), 1.0, 3, 0.74, 0.18)
    r = p.mad(age, 0.48, p.mad(dry, 0.46, p.mul(p.axis(p.uv, 0), 0.134)))
    return p.finish(p.ramp(r, [(0.23, lo), (0.47, mid), (0.58, mid), (0.665, hi), (0.722, lo)]), 0.834)


def cluster(inks, outlines, x, y, z, r, light):
    for i in range(randrange(6, 11)):
        a = i * 2.3999 + rand(-0.43, 0.43)
        q, v = cos(a), sin(a)
        h = r * rand(0.71, 1.36)
        b = r * rand(0.17, 0.34)
        lobes = rand(-0.29, 0.29)

        def lamina(t, e):
            along = t * h
            side = lobes * h * sin(pi * t) + e * b * max(0, sin(pi * clamp(t) ** 1.57)) ** 0.55
            return x + along * q - side * v, y + along * v + side * q + t * 4, z + t * t

        fill = int(clamp(light + rand(-0.7, 0.96), 0, 5))
        inks[fill].strip(11, lambda t, e: lamina(t, e * 2 - 1))

        def mid(t):
            a, b, c = lamina(t * 0.872, 0)
            return a, b, c + 0.21

        outlines.line(mid, rand(0.3, 0.78), n=6, taper=0.5, rag=0.272)
        if i % 3 == 1:
            outlines.line(lambda t: lamina(t, 1.02), rand(0.38, 0.93), n=11, rag=0.21)


def foliage():
    # x, y, spread, height, how many sprays, value, plane
    # fmt: off
    layers=[
        (676,14,272,33,36,.9,-276),(873,157,200,53,45,1.26,-273),
        (1044,131,251,64,77,.66,-274),(1221,22,320,74,88,.85,-274),
        (1306,191,251,58,58,.66,-259),(1161,286,157,47,26,.69,-256),
        (1550,75,195,101,56,.4,-218),(1612,165,137,43,28,1.6,-217),
        (1403,43,111,43,33,1.91,-29),(1229,42,106,65,35,2.78,57),
        (1051,-4,119,34,23,1.93,193),(1605,32,146,89,26,2.29,86),
        (876,115,144,51,42,2.82,-34),(762,206,112,37,28,3.14,-33),
        (911,231,120,36,35,2.38,-32),(1022,209,132,31,30,2.47,-23),
        (935,306,93,34,29,2.75,-18),(1114,301,102,37,20,1.42,-67),
        (557,25,189,62,66,2.86,128),(607,104,92,36,24,2.69,57),
        (1272,84,129,39,31,2.95,214),(1372,-8,139,38,34,2.49,217),
        (1037,236,40,13,7,4.56,-15),(1088,176,40,16,7,3.93,-18),
        (931,336,76,19,11,4.23,-4),(857,245,24,9,4,3.76,-3)]
    # fmt: on
    inks = [Marks() for _ in range(6)]
    outlines = Marks()
    for x, y, w, h, n, value, z in layers:
        for j in range(n):
            a = rand(0, tau)
            b = rand(0, 1) ** 0.47
            cluster(inks, outlines, x + w * b * cos(a), y + h * b * sin(a), z + j * 0.119, rand(12, 19), value)
    for j, a in enumerate([*inks, outlines]):
        m = mineral(j) if j < 6 else Plate("Veins", "032B29").finish(grain=0.84, opacity=0.593)
        o = a.make("Camphor leaves" if j < 6 else "Fine veins", m)
        x, y, z = coords(o).T
        w = np.clip((x - 607) / 325, 0, 1) * np.clip((y - 19) / 162, 0, 1)
        bend = np.column_stack((w * 1.73, w * 1.31, w * 0.25))
        oscillate(o, "Breeze", bend, x * 0.019 + y * 0.0086, 3)
