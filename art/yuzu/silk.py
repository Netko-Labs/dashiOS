"""Longfin koi. Gold at the edge, broad, translucent folds between ivory ribs."""

from math import cos, pi, sin, tau
from random import choice
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import bell, clamp, grid, interp, mix, normal, smooth, spline


def silk(side=0):
    p = Plate("Veils • pearl", "EAC68D")
    u = p.axis(p.uv, 0)
    v = p.axis(p.uv, 1)
    edge = p.calc("ABSOLUTE", p.plus(v, -0.5))
    wash = p.noise(p.vector(p.uv, (2.4, 4.2, 1)), 1.0, 4, 0.694, 0.36)
    stroke = p.noise(p.vector(p.uv, (2.37, 9.16, 1)), 1, 4, 0.646, 0.27)
    fibre = p.noise(p.vector(p.uv, (78, 42, 1)), 1, 3, 0.76, 0.34)
    # Tears expose the pond in distinct pools. A thin film continues out to the hem.
    # The leading side catches the sun, the other half falls into the pond.
    orient = p.mad(v, side * 0.143, -side * 0.0715)
    folds = p.mul(p.calc("SINE", p.mad(v, 13.16, p.mul(u, 3.826))), 0.054)
    fall = p.mad(u, -0.36, p.mad(edge, -0.119, 0.104 - abs(side) * 0.014))
    fall = p.plus(p.plus(orient, fall), folds)
    base = p.mad(wash, 0.64, p.mad(stroke, 0.42, p.mad(fibre, 0.36, fall)))
    edge_ink = p.mul(p.band(edge, 0.484, 0.5), 0.082)
    mask = p.plus(base, edge_ink)
    ink = p.ramp(
        mask,
        [
            (0.15, "235759"),
            (0.456, "105354"),
            (0.516, "296364"),
            (0.572, "A09769"),
            (0.618, "CFAD7C"),
            (0.697, "DEBB83"),
            (0.81, "E1BC86"),
        ],
    )
    veil = p.ramp(
        mask,
        [
            (0.221, 0.104),
            (0.482, 0.134),
            (0.535, 0.216),
            (0.582, 0.391),
            (0.627, 0.67),
            (0.676, 0.816),
            (0.739, 0.908),
            (0.843, 0.947),
        ],
    )
    broken = p.noise(p.vector(p.uv, (56, 67, 1)), 1, 4, 0.65, 0.29)
    return p.finish(ink, 0.74, p.mul(veil, p.band(broken, 0.238, 0.436)))


veils = [silk(), silk(1), silk(-1)]


def stroke_ink(c, red=False):
    p = Plate("Fin ray", c)
    value = p.noise(p.vector(p.uv, (29, 3, 2)), 1, 4, 0.701, 0.43)
    tip = p.axis(p.uv, 0)
    wear = p.band(p.mad(tip, -0.137, value), 0.199, 0.418)
    if red:
        return p.finish(grain=0.823, opacity=p.mul(0.81, wear))
    return p.finish(grain=0.832, opacity=p.mul(0.629, wear))


outlines = [stroke_ink(c, c == "AD3918") for c in ["D9B781", "C69D6B", "876E4D", "AD3918", "D0B07D"]]


def rays(root, surface, count):
    marks = [Marks() for _ in range(5)]
    for i in range(count):
        v = (i + rand(0.162, 0.822)) / count
        start = rand(0.041, 0.235)
        length = rand(0.683, 0.974)
        phase = rand(0, tau)

        def ray(t):
            u = mix(start, length, t)
            offset = 0.014 * sin(u * 6 + phase) + 0.012 * sin(u * 9 + v)
            x, y, z = surface(u, clamp(v + offset))
            return x, y, z + height + i * 0.026

        height = 1.0
        k = choice([0, 0, 1, 1, 2])
        w = rand(0.771, 1.93)
        marks[k].line(ray, [w * 0.117, w, w * 0.689, w * 0.102], n=97, rag=0.306, taper=0.463)
        if i % 3 != 1:
            height = 2.1
            start = 0
            length = rand(0.246, 0.428)
            marks[3].line(ray, [2.14, 1.74, 0.973, 0.23], n=34, rag=0.35, taper=0.535)
    for side in [0, 1]:

        def rim(u):
            x, y, z = surface(u, side)
            return x, y, z + 1.78

        marks[4].line(rim, [0.11, 1.16, 0.86, 0.57, 0.74, 0.15], n=203, rag=0.283, taper=0.24)
    for a, c in zip(marks, outlines):
        a.make("Fin rays", c, root)


def plume(root, path, width, z, count=34, base=0):
    """A fin is one folded membrane, split along the ray at its trailing edge."""
    spine = spline(path)
    axis = rand(-pi, pi)

    def surface(u, v):
        w = 2 * v - 1
        ripple = sin(tau * u + axis + 5 * w)
        # The tip is ragged in the direction of the rays, the sides have two long bends.
        cut = (
            0.045 * (0.53 + 0.47 * cos(21 * v + axis))
            + 0.162 * bell(v, 0.33, 0.079)
            + 0.077 * bell(v, 0.775, 0.046)
        )
        s = u - cut * smooth((u - 0.62) / 0.38)
        x, y = spine(s)
        nx, ny = normal(spine, s)
        r = max(0, interp(width, s)) * w * (1.014 + 0.092 * ripple)
        tear = 0.022 * sin(14 * u + 6 * v) + 0.014 * cos(33 * u + 3 * v) + 0.006 * cos(118 * u + w)
        tear -= 0.058 * bell(u, 0.73 + 0.052 * sin(axis + v * 7), 0.066)
        r *= 1 + tear * abs(w) ** 3
        r += (1 - smooth((u - 0.7) / 0.3)) * u**2 * (sin(4 * w + axis) * 8 + w * 2) * sin(5 * u + axis)
        r *= smooth(u / 0.15)
        h = z + (1 - u) * base + sin(pi * u) * (6 * ripple + 4 * cos(v * 13 + u))
        return (x + nx * r, y + ny * r, h)

    grid("Chiffon", 171, 53, surface, veils[int(axis * 7) % 3] if z < 66 else veils[1], parent=root)
    rays(root, surface, max(4, round(count * 0.172)))
