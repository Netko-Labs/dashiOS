"""A tufted ear, its far counterpart, and a single yuzu nestled in the crown."""

from math import cos, sin, tau
from random import choice
from random import uniform as rand

from botany import leaf
from brush import Marks, oval, stroke
from citrus import fruit
from pigment import Plate
from studio import bell, clamp, grid, group, turn


def pinna(parent, near):
    a = group("Ear • near" if near else "Ear • far", (1434, 455, 205) if near else (1242, 430, -94), parent)
    if not near:
        a.scale = (0.72, 0.68, 0.72)

    def rim(u, v):
        b = tau * v
        w = 0.94 + 0.051 * sin(3 * b) + 0.031 * cos(5 * b)
        y = 52 * sin(b) * u
        x = u * cos(b) * 47 * w
        return x - y * 0.238 + 2, y - 33, 14 * u * u + 7 * bell(u, 0.81, 0.21) + 3 * u * sin(b * 3)

    p = Plate("Ear • chestnut", "73412D")
    n = p.noise(p.gen, 18, 4, 0.714, 0.31)
    v = p.mad(n, -0.116, p.axis(p.uv, 0))
    ear = p.ramp(
        v,
        [
            (0, "6D3F2B"),
            (0.295, "753C23"),
            (0.54, "492C20"),
            (0.704, "382823"),
            (0.747, "462D21"),
            (0.841, "936135"),
            (1, "CA9256"),
        ],
    )
    grid("Pinna", 54, 129, rim, p.finish(ear, 0.764), parent=a)
    marks = [Marks() for _ in range(4)]
    # Give every overlap a stable order, even when the whole ear tilts.
    # The rim, lower fringe and cheek occupy separate bands above the cup.
    for j in range(292):
        b = rand(0.067, 1.049)
        u = rand(0.74, 0.982)
        h = rand(0.058, 0.116)
        k = rand(-0.021, 0.043)

        def hair(t):
            x, y, _ = rim(u + h * t, b + k * t)
            return x + 2 * t, y - 2 * t, 25 + 0.043 * j

        color = rand(0, 3.176) + (0.809 if 0.437 < b < 0.786 else 0)
        marks[int(clamp(color, 0, 3))].line(hair, rand(0.532, 1.21), n=6, rag=0.34)
    for j in range(86):
        x = rand(-55, -27)
        y = -26 + 0.934 * (x + 36) + rand(-12, 23)
        reach = rand(14, 33)
        marks[choice([1, 2, 2, 2, 3])].line(
            [(x - 16, y + 11), (x, y + 1), (x + reach, y - rand(4, 13))],
            [0.41, rand(0.86, 2.04), 0.15],
            47 + 0.045 * j,
            n=16,
            taper=0.42,
            rag=0.26,
        )
    for j in range(46):
        y = rand(1, 23)
        x = rand(-37, 4)
        marks[choice([1, 2, 2, 2])].line(
            [(x - 21, y - 7), (x - 3, y), (x + rand(9, 29), y + rand(1, 19))],
            [0.23, rand(0.84, 2.23), 0.21],
            43 + 0.066 * j,
            n=13,
            taper=0.315,
            rag=0.19,
        )
    for j, c in zip(marks, ["3B251C", "5C3522", "B68053", "EDC68F"]):
        j.make("Tufts", c, a)

    def twitch(t):
        # Two small, unsynchronised movements across a long rest.
        k = 0.09 if near else -0.12
        time = t / tau
        b = 0.33 if near else 0.676
        rise = bell(time, b, 0.009) + 0.81 * bell(time, b + 0.026, 0.016)
        settle = bell(time, b + 0.016, 0.006)
        return (0.054 * rise, 0, k * (rise - 0.62 * settle))

    turn(a, twitch)


def crown(parent):
    shade = Plate("Contact", "5F3013").finish(grain=0.83, opacity=0.617)
    oval("Weight of the fruit", 1309, 400, 68, 46, 5.4, shade, parent, n=42, rough=0.13)
    f = group("Winter yuzu", (1305, 363, 69), parent)
    fruit(f, (0, 0, 0), 48, 0.98, 0.03)
    f.scale = (1.103, 0.944, 1)
    stroke(
        "Twig",
        [(-4.8, -31), (-3.9, -42), (-2.1, -58), (-2.5, -62)],
        [6.11, 4.92, 4.05, 2.66],
        56,
        "53421A",
        f,
        taper=0.09,
        n=32,
    )
    stroke("Light", [(-5.5, -36), (-4.6, -47), (-3.2, -60)], 1.51, 57, "AB7C2E", f, taper=0.27, n=19)
    shoot = group("Citrus leaf", (-3.5, -53, 55), f)
    stroke("Node", [(-3, -53), (6, -52), (17, -50)], [4.1, 3.2, 2.49], 58, "555321", f, taper=0.02)
    shoot.scale = (0.30, 0.30, 0.30)
    leaf(shoot, [(0, 0), (94, 2), (197, 33), (287, 121)], [2, 38, 47, 0.22], 2, False, 3, 0.515)
    tips = Marks()
    for j in range(61):
        x = rand(1255, 1344)
        y = 405.1 + rand(0, 6) - 0.0027 * (x - 1301) ** 2
        tips.line(
            [(x - 6, y + 4), (x, y), (x + rand(6, 17), y - rand(4, 12))], rand(0.74, 1.95), 166, n=9, rag=0.25
        )
    tips.make("Over the rind", "DB9D54", parent)
    turn(f, lambda t: (0.038 * sin(2 * t), 0.026 * sin(2 * t), 0.034 * sin(t * 4 + 0.71)), 240)
