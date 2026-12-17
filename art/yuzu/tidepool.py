"""Kohaku and Tancho • two veil tails around a rain drop."""

from math import cos, exp, pi, sin, tau
from random import choice, seed
from random import uniform as rand

import numpy as np
from brush import Marks
from carp import koi
from pigment import Plate
from studio import flex, frames, grid, group, key, layer, paper, smooth, turn

layer("01 • Aizome • pond")
p = Plate("Aizome • deep teal", "022324")
field = p.vector(p.window, (1.7778, 1, 1))
w = p.noise(field, 169, 4, 0.81, 0.68)
ground = p.ramp(w, [(0.17, "001417"), (0.5, "012123"), (0.87, "073135")])
paper(p.finish(ground, 1.62))

layer("02 • Kohaku • upper")
koi(0)
layer("03 • Kohaku • lower")
koi(1)


def pad(at, width, height, rot, seed_angle):
    stem = group("Nymphaea", at)
    turn(stem, lambda t: (0.009 * sin(4 * t + rot), 0.014 * cos(2 * t), 0.0034 * sin(2 * t + rot)), 180)

    def leaf(u, v):
        a = tau * v
        w = a + seed_angle
        edge = 1 + 0.019 * cos(4 * w) + 0.007 * sin(17 * w) + 0.004 * cos(43 * w + 3) + 0.002 * sin(99 * a)
        nick = 0.057 * max(0, cos(5 * w)) ** 295 + 0.028 * max(0, cos(9 * w + 1)) ** 281
        y = height * u * (edge - nick) * sin(a)
        x = width * u * (edge - nick) * cos(a)
        h = 7.4 * cos(5 * w) * u * u + 5 * u
        return (x + y * rot, y, h)

    p = Plate("Malachite", "2B503C")
    blotches = p.noise(p.gen, 7, 5, 0.627, 0.43)
    tooth = p.noise(p.gen, 57, 3, 0.739)
    stain = p.mad(tooth, 0.53, p.mul(blotches, 0.47))
    leafink = p.ramp(
        stain,
        [
            (0.11, "112B29"),
            (0.33, "143730"),
            (0.53, "30543D"),
            (0.646, "445F42"),
            (0.678, "6F8351"),
            (0.718, "D7AC65"),
        ],
    )
    grid("Folded leaf", 21, 833, leaf, p.finish(leafink, 0.981), parent=stem)
    rim = Marks()

    def margin(v):
        x, y, z = leaf(0.999, v)
        return x, y, z + 2

    rim.line(margin, 0.875, n=833, taper=0, rag=0.359)
    for i in range(40):
        v = rand(0, 1)
        length = rand(0.004, 0.031)
        rim.line(lambda u: margin(v + u * length), rand(0.68, 2.04), n=18, rag=0.61)
    rim.make("Gilt margin", "C99C5E", stem)
    veins(stem, leaf, seed_angle)


def veins(stem, leaf, phase):
    a = Marks()
    for i in range(14):
        v = (i + rand(0.23, 0.77)) / 14 + phase
        offset = rand(-0.013, 0.013)

        def vein(u, r=0):
            x, y, z = leaf(u, v + sin(pi * u) * offset + r)
            return x, y, z + 1.01

        a.line(lambda t: vein(t * 0.994), [0.81, rand(1, 1.8), 0.96, 0.55], n=83, taper=0.22, rag=0.42)
        side = choice([-1, 1])
        for j in range(3):
            start = 0.248 + j * 0.209 + rand(-0.039, 0.039)
            direction = side * (-1 if j == 1 else 1) * rand(0.011, 0.021)
            length = rand(0.132, 0.212)
            a.line(
                lambda t: vein(start + t * length, direction * t), [1.04, 0.714, 0.19], n=23, taper=0.104, rag=0.245
            )
    a.make("Leaf • veins", "A58A56", stem)


layer("04 • Lily pads")
pad((1618, -55, 254), 98, 105, 0.027, 2.81)
pad((1746, 92, 289), 91, 85, -0.096, 0.329)
pad((1424, -7, 318), 132, 157, 0.15, 1.039)
pad((1657, 211, 358), 152, 119, 0.247, 2.88)


def wave(idx, phase):
    seed(701 + idx)
    start = rand(-pi, pi)
    sweep = tau
    phi = rand(0, tau)
    n = 516

    def age(t):
        return (t * 2 / tau + phase) % 1

    tone = "BCA773" if idx == 0 else choice(["638882", "557570", "6C9182", "8D9C78"])
    p = Plate("Rain • reflection", tone)
    v = p.node("Value", label="Ripple strength").outputs[0]

    def shine(t):
        a = age(t)
        return smooth(a / 0.035) * (1 - smooth((a - 0.79) / 0.21)) * (0.35 + 0.53 * exp(-a * 7))

    key(v, "default_value", shine)
    ring = grid(
        "Rain • wave front", n, 1, lambda u, v: (0, 0, 0), p.finish(opacity=v), (1246, 454, 120 + idx * 0.5)
    )
    xy = np.linspace(start, start + sweep, n + 1)
    normal = np.column_stack((np.cos(xy), np.sin(xy) * 0.914, np.zeros(n + 1)))
    rim = normal * (1 + 0.005 * np.sin(4 * xy + idx) + 0.0025 * np.cos(9 * xy + phi))[:, None]
    fade = np.sin(np.linspace(0.0, pi, n + 1)) ** 0.51
    widths = fade * (0.486 + 0.236 * np.sin(7 * xy + phi) + 0.203 * np.cos(4 * xy) + 0.092 * np.sin(53 * xy))
    widths = np.maximum(0.0, widths)
    # A complete drop at the centre. The rim thins and breaks as it expands.
    centre = normal * (0.698 + 0.052 * np.cos(4 * xy) - widths)[:, None]
    start_pressure = np.repeat(centre, 2, axis=0)
    start_pressure[::2] *= -1
    flex(ring, "Drop", start_pressure, lambda t: 1.25 * (1 - smooth((age(t) - 0.069) / 0.081)), frames)
    pressure = np.repeat(normal * widths[:, None], 2, axis=0)
    pressure[::2] *= -1
    flex(ring, "Travel", np.repeat(rim, 2, axis=0) * 467, lambda t: 0.009 + age(t) ** 1.926, frames)
    flex(ring, "Settle", pressure, lambda t: 1.0 + 0.25 * exp(-age(t) * 8), frames)


layer("05 • Rain rings")
for i, k in enumerate([0.049, 0.178, 0.259, 0.331, 0.51, 0.664, 0.805, 0.962]):
    wave(i, k)
