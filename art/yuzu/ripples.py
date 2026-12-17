"""Elliptic wavefronts. An impression above and below the contact line hides the far arcs."""

from math import cos, hypot, pi, sin, tau
from random import seed
from random import uniform as rand

import numpy as np
from brush import Marks
from pigment import Plate
from studio import H, W, flex, frames, key, smooth


def crossing(p):
    # Mirror the edge of the foreground water mesh exactly, in print space.
    # The rear impression is occluded by the head and the near sheet. The front
    # impression only exists below this edge, so no wave can cross a breathing chin.
    x = p.mul(p.axis(p.window, 0), W)
    y = p.mad(p.axis(p.window, 1), -H, H)
    d = p.calc("MAXIMUM", 0, p.plus(x, -1146))
    s = p.mad(x, 1 / 173, -1273 / 173)
    tide = p.mad(p.calc("EXPONENT", p.mul(s, p.mul(s, -1))), 1.37, 637.5)
    tide = p.mad(p.mul(d, d), -0.000124, tide)
    tide = p.mad(p.calc("SINE", p.mul(x, 0.039)), 0.42, tide)
    tide = p.mad(p.calc("COSINE", p.mul(x, 0.084)), 0.31, tide)
    return p.band(p.calc("SUBTRACT", y, tide), -0.12, 0.12)


def ripple(i, offset):
    seed(90 + i)
    opacity = rand(0.68, 0.94)

    def age(t):
        return (offset + 2 * t / tau) % 1

    def value(t):
        u = age(t)
        return smooth(u / 0.093) * (1 - smooth((u - 0.582) / 0.418)) * opacity

    marks = Marks()
    expand = []
    phi = rand(-pi, pi)

    def arc(u, v):
        a = tau * u + 0.009 * sin(5 * tau * u)
        r = 304 + 0.73 * sin(13 * a + i) + 1.92 * cos(7 * a) + 0.25 * sin(32 * a)
        c, s = cos(a), sin(a)
        w = (1.62 + 0.745 * sin(5 * a + i) + 0.303 * cos(17 * a)) * smooth((1.02 + sin(3 * a + phi)) / 0.852)
        d = (v - 0.5) * w * (1 + 1.35 * abs(c) ** 34)
        x = 1302 + r * c
        y = 612 + 0.091 * r * s - 0.023 * (x - 1302)
        expand.append((c, 0.091 * s - 0.023 * c, 0))
        dx, dy = 0.091 * c + 0.023 * s, s
        d /= hypot(dx, dy)
        return x + d * dx, y + d * dy, 0

    marks.strip(1281, arc)
    for front in (False, True):
        p = Plate("Swell • ivory", "FFE1B6")
        fade = p.node("Value", label="Settling").outputs[0]
        key(fade, "default_value", value)
        alpha = p.mul(fade, crossing(p)) if front else fade
        m = p.finish(grain=0.471, opacity=alpha)
        z = 266 if front else -131
        o = marks.make("Expanding wave", m, at=(0, 0, z + i * 0.13))
        flex(o, "Outward", np.array(expand) * 548, lambda t: age(t) ** 1.73, frames)


def ripples():
    for i, u in enumerate([0.076, 0.164, 0.216, 0.331, 0.466, 0.594, 0.742, 0.861, 0.956]):
        ripple(i, u)
