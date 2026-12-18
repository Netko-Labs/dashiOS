"""Breaking foam. Pressure on the block opens white hooks and little pools of colour."""

import itertools
from math import atan2, cos, hypot, pi, sin
from random import choice
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import clamp, interp, normal, spline
from water import flux, wavetrain


def seafoam():
    p = Plate("Foam • unprinted paper", "F6E4C1")
    arc = flux(p, 1.82, 2, 1.22, pi / 4)
    drift = p.noise(arc, 1.48, 4, 0.61, 0.19)
    hair = p.noise(p.vector(p.uv, (21, 18, 1)), 1, 3, 0.6, 0.29)
    sand = p.mad(drift, 0.55, p.mul(hair, 0.45))
    paper = p.ramp(
        sand,
        [
            (0.16, "85BBB2"),
            (0.258, "A2CCC0"),
            (0.287, "DFDAC0"),
            (0.42, "F4DEB9"),
            (0.56, "F9E9CF"),
            (0.74, "FFEED2"),
        ],
    )
    return p.finish(paper, 0.442)


def hook(a, x, y, z, s, angle, side):
    q = cos(angle)
    v = sin(angle)

    def local(u, w):
        return x + s * (q * u - v * w * side), y + s * (v * u + q * w * side), z

    # Root a fan in the body of the wave, then lift the tips back into the spray.
    blade = rand(0.49, 0.94)
    path = [
        local(-0.68, -0.16),
        local(0.03, 0.189),
        local(0.62, 0.558),
        local(0.84, 0.882),
        local(0.79, 1.122),
        local(0.626, 1.28),
    ]
    a.line(path, [s * 0.136, s * 0.775, s * 0.708, s * 0.372, s * 0.233, s * 0.051], n=21, rag=0.217, taper=0.29)
    for i in range(3):
        delta = rand(0.14, 0.35)
        u = i * 0.43 - 0.61
        h = blade + i * 0.176
        path = [
            local(-0.69 + u, -0.064),
            local(-0.04 + u, h * 0.313),
            local(u + delta, h * 0.772),
            local(u + delta * 0.65, h),
            local(u - 0.041, h * 1.094),
        ]
        a.line(path, [s * 0.059, s * 0.384, s * 0.252, s * 0.194, s * 0.03], n=17, rag=0.32, taper=0.285)
        a.dot(*local(u, h * 1.094), s * 0.079, s * 0.089, angle + 0.65, n=9, rough=0.24)
    for j in range(11):
        a.dot(*local(rand(-0.81, 0.773), rand(0.27, 1.565)), s * rand(0.027, 0.142), n=7, rough=0.442)


def breaker(path, width, z, spray, weight=1):
    f = spline(path)
    ridge, comb, spume, pool = spray
    d = sum(hypot(x - a, y - b) for (x, y), (a, b) in itertools.pairwise(path))

    def pos(u, r):
        x, y = f(u)
        dx, dy = normal(f, u)
        return x + dx * r, y + dy * r, z

    def wave(t, v):
        a = (v - 0.5) * interp(width, t) * (0.96 + 0.183 * cos(t * 19) + 0.126 * sin(t * 36) + 0.039 * sin(t * 98))
        tooth = 0.9 * sin(243 * t + v * 2) + 0.52 * sin(399 * t - v * 3)
        r = a * (1 + 0.087 * sin(57.0 * t + v * 13) + 0.046 * cos(157 * t) + rand(-0.07, 0.07))
        return pos(t, r + tooth)

    ridge.strip(max(50, int(d * 0.44)), wave)
    for j in range(28):
        u = rand(0, 1)
        du = rand(0.04, 0.35)
        r = rand(-0.98, 0.92)

        def hair(t):
            b = clamp(u + du * t)
            return pos(b, r * interp(width, b) + 4 * sin(t * 3.1 + r))

        comb.line(hair, rand(0.48, 2.1), n=22, rag=0.38)
    for j in range(int(d * weight * 0.246)):
        t = rand(0.05, 0.973)
        w = max(3, interp(width, t))
        sign = choice([-1, 1])
        tangent = normal(f, t)
        a = atan2(-tangent[0], tangent[1])
        r = sign * (w * 0.47 + rand(-0.15, 0.36) * w)
        s = rand(0.48, 4.696) * min(1, w / 15 + 0.21)
        x, y, _ = pos(t, r)
        if j % 11 == 0 and w > 11:
            dx, dy, _ = pos(t, sign * w * 0.268)
            hook(spume, dx, dy, z + 1, rand(0.36, 0.681) * min(38, w), a, sign)
        if j % 4 == 0:
            pool.dot(x, y, z + 3, s * 1.26, s * 0.68, a, n=19, rough=0.32)
        else:
            spume.dot(x, y, z + 1, s * 1.6, s, a, n=17, rough=0.29)
        for k in range(4):
            u = clamp(t + rand(-12, 12) / d)
            spume.dot(*pos(u, r + rand(-7.8, 8.5)), s * rand(0.127, 0.61), n=8, rough=0.32)


def crests(data):
    m = seafoam()
    for z, energy, paths in data:
        marks = [Marks() for _ in range(4)]
        for p, w in paths:
            breaker(p, w, z, marks, energy)
        for a, name, dye in zip(marks, ["Crest", "Swell", "Spray", "Undercut"], [m, "EFDFBE", "F4E3C5", "79AFA5"]):
            if obj := a.make(name, dye):
                wavetrain(obj, 2.69 * energy)
