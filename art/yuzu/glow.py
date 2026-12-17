"""A single trail of fireflies. The pinprick and its haze travel together."""

from functools import lru_cache
from math import cos, sin, tau
from random import randrange
from random import uniform as rand

from brush import oval
from pigment import Plate, ink
from studio import clamp, group, move, scale, smooth, spline


@lru_cache(None)
def aura(color, energy):
    p = Plate("Aureole", color)
    d = p.node("VectorMath", p.uv, (0.5, 0.5, 0), operation="DISTANCE").outputs[1]
    bright = p.ramp(
        d, [(0, 1.0), (0.032, 0.957), (0.09, 0.683), (0.152, 0.38), (0.27, 0.106), (0.397, 0.027), (0.5, 0)]
    )
    return p.finish(grain=0.113, opacity=p.mul(bright, energy))


def firefly(x, y, z, size, i):
    a = group("Hotaru", (x, y, z))
    low = rand(0.24, 0.53)
    freq = randrange(3, 7)
    bright = i % 2
    phase = rand(0, tau)

    def pulse(t):
        w = 0.62 * sin(t * freq + phase) + 0.38 * sin(t * (freq - 1) + phase + 0.5)
        return low + (1 - low) * smooth(0.58 + 0.67 * w)

    radius = size * rand(4.14, 6.42)
    if size > 1.14:
        oval("Green glow", 0, 0, 0, radius * 1.64, radius * 1.61, aura("A8AB24", 0.13), a, n=27)
        oval("Haze", 0, 0, 1, radius, radius, aura("FDDD3E", 0.418), a, n=27)
    oval("Light", 0, 0, 2, size, size * 1.04, ink("FFDA39", 0.15), a, n=18, rough=0.12)
    oval("Heart", 0, -0.2, 3, size * 0.74, size * 0.81, ink("FFF499", 0.12), a, n=16, rough=0.08)
    energy = rand(7, 17) if size > 2.0 else rand(2.2, 9)

    def meander(t):
        r = phase
        u = t * (2 + bright)
        b = energy * (cos(r + u) - cos(r) + 0.33 * (sin(5 * t + r) - sin(r)))
        c = energy * (sin(r + u) - sin(r) + 0.38 * (cos(4 * t - r) - cos(r)))
        return (x + b, y + c, z)

    move(a, meander, 300)
    scale(a, lambda t: (pulse(t), pulse(t), 1), 300)


def fireflies():
    points = [
        (924, 286),
        (984, 232),
        (1071, 182),
        (1137, 160),
        (1177, 192),
        (1112, 213),
        (1177, 258),
        (1288, 303),
        (1344, 353),
        (1283, 406),
        (1155, 437),
        (1073, 480),
        (1092, 518),
        (1154, 561),
        (1147, 596),
        (1051, 615),
        (1015, 627),
        (1006, 663),
    ]
    path = spline(points)
    for i in range(79):
        u = clamp((i + rand(-0.31, 0.31)) / 79)
        x, y = path(u)
        size = rand(0.69, 1.37) if i % 5 else rand(2.24, 3.2)
        firefly(x + rand(-5.9, 5.9), y + rand(-3.1, 3.1), 260 + i * 0.12, size, i)
