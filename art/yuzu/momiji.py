"""Acer palmatum • pleated blades with seven serrated fingers."""

from functools import lru_cache
from math import cos, pi, radians, sin
from random import randrange
from random import uniform as rand

from brush import Marks, stroke
from pigment import Plate
from studio import group, interp, smooth, turn


@lru_cache(None)
def lacquer(shade):
    red, orange, tip = [
        ("830D24", "AF181C", "B31B26"),
        ("AB1016", "D31B17", "BF1E1D"),
        ("CF3014", "F05216", "F9611F"),
        ("A63023", "D6512A", "D96037"),
        ("96111A", "C61D16", "EE680F"),
    ][shade]
    p = Plate("Momiji • " + red, orange)
    f = p.noise(p.vector(p.uv, (7.6, 5.4, 1)), 1, 4, 0.64, 0.84)
    a = p.mad(f, 0.269, p.mul(p.axis(p.uv, 0), 0.81))
    base = p.ramp(a, [(0, red), (0.228, red), (0.52, orange), (0.83, tip)])
    vein = p.band(p.axis(p.uv, 1), 0.485, 0.54)
    face = p.blend(p.mul(0.127, vein), base, red)
    dust = p.noise(p.vector(p.gen, (73, 73, 8.6)), 1, 4, 0.76, 0.49)
    n = p.mad(dust, 0.72, p.mul(f, 0.28))
    return p.finish(p.blend(p.ramp(n, [(0.62, 0), (0.691, 0.026), (0.738, 0.43)]), face, "EDAB5D"), 0.72)


def blade(a, vein, k, r, shade):
    theta = (k * rand(39.3, 44.6)) * pi / 180
    h = r * [1.0, 0.94, 0.817, 0.48][abs(k)] * rand(0.86, 1.045)
    w = r * [0.153, 0.137, 0.119, 0.090][abs(k)] * rand(0.9, 1.12)
    bend = rand(-0.096, 0.096)
    q, v = cos(theta), sin(theta)
    s = rand(-0.11, 0.139)
    teeth = rand(7, 11)

    def point(t, e):
        x = h * t
        tooth = max(0, sin(pi * t)) ** 0.54 * (0.096 * ((t * teeth + e * 0.231) % 1 - 0.5) + 0.016 * sin(t * 79))
        b = interp([0.095, 0.47, 0.875, 1, 0.788, 0.437, 0.117, 0], t)
        tip = e * w * (b + tooth)
        y = h * bend * (sin(pi * t) + 0.25 * sin(2 * pi * t) + 0.11 * sin(t * 10)) + tip
        z = s * x - 0.159 * abs(tip) + 0.047 * r * sin(t * 5 + 0.41 * k) * smooth(t * 5)
        return (q * x - v * y, v * x + q * y, z)

    n = 68 if r > 28 else 24
    for i in range(n + 1):
        for j in range(3):
            a.v.append(point(i / n, j - 1))
            a.uv.append((i / n, j / 2))
            if i and j:
                b = len(a.v) - 1
                a.f.append((b - 4, b - 3, b, b - 1))

    def mid(t):
        x, y, z = point(t * 0.91, 0)
        return x, y, z + 0.46

    vein.line(mid, [r * 0.0038, r * 0.0093, r * 0.0036], n=21, taper=0.41, rag=0.22)


def maple(parent, pt, z, size, angle, shade, anchor=None, tipped=None, flatten=0.88):
    x, y = pt
    r = group("Maple", (x, y, z), parent)
    p = rand(-pi, pi)
    a = radians(angle)
    if anchor:
        exposure = smooth((y - 33) / 87) * smooth((x - 715) / 110)
        freq = randrange(2, 5)
        roll = rand(-0.53, 0.53)

        def stir(t):
            turn = 0.047 * sin(freq * t + p) + 0.019 * sin(t * 5 - p)
            return (
                roll + 0.12 * exposure * cos((freq + 1) * t + p),
                0.11 * exposure * sin(2 * t - p),
                a + exposure * turn,
            )

        turn(r, stir, 180)
        sx, sy = anchor
        stroke(
            "Stalk",
            [(sx, sy), ((sx + x) * 0.5 + 2, (sy + y) * 0.5 - 4), (x, y)],
            [1.2, 2, 1],
            z - 0.5,
            "811C1A" if shade != 2 else "B9451A",
            parent,
            taper=0.06,
        )
    else:
        r.rotation_euler.z = a
    r.scale = (1.149, flatten * 1.233, 1)
    leaf, tip, veins = Marks(), Marks(), Marks()
    for k in range(-3, 4):
        blade(tip if tipped and k in tipped else leaf, veins, k, size, shade)
    leaf.dot(0, 0, -2, size * 0.055, size * 0.043, n=12)
    leaf.make("Seven lobes", lacquer(shade), r)
    if tipped:
        tip.make("Early colour", lacquer(2), r)
    veins.make("Red veins", "BC3631" if shade < 2 else "AF4525", r)
    return r
