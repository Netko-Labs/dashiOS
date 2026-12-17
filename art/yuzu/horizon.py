"""The fine joining tips of a waxing moon, drawn as a single curved ribbon."""

from math import cos, pi, sin

from pigment import ink
from studio import grid, group


def crescent(x, y, z, r, thickness, angle, m, parent=None):
    moon = group("Crescent", (x, y, z), parent)
    moon.rotation_euler.z = angle

    def arc(u, v):
        a = pi * (u - 0.5) * 0.94
        x, y = sin(a), cos(a)
        return (r * x, r * (y - v * thickness * sin(pi * u) ** 0.78), sin(pi * v) * 1.2)

    return grid("Moon • inner edge", 144, 3, arc, ink(m, 0.29) if isinstance(m, (tuple, str)) else m, parent=moon)
