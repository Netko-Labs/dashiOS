"""Curved watercourses with moving, longitudinal woodcut grain and fixed banks."""

from math import cos, pi, sin, tau
from random import uniform as rand

import numpy as np
from brush import Marks
from pigment import Plate
from studio import clamp, coords, grid, key, mix, oscillate, spline


def flux(p, travel, rate, lanes, phase):
    # Wrap the longitudinal coordinate around a cylinder. A complete turn puts
    # each thread of foam exactly back on the same carved line.
    clock = p.node("Value", label="Watercourse").outputs[0]
    key(clock, "default_value", lambda t: t, 120, period=tau)
    a = p.plus(p.mad(p.axis(p.uv, 0), tau * travel, phase), p.mul(clock, -rate))
    x, y = p.calc("COSINE", a), p.calc("SINE", a)
    v = p.axis(p.uv, 1)
    cross = p.mul(v, lanes)
    arc = p.node("CombineXYZ", x, y, cross).outputs[0]
    return arc


def river_plate(name, inks, dist, width, rate=1):
    p = Plate(name, inks[1])
    direction = p.vector(p.uv, (dist / 148, width / 13, 1))
    west = p.band(p.axis(p.window, 0), 0.414, 0.558)
    lower = p.band(p.axis(p.window, 1), 0.965, 0.868)
    rate_mask = p.mad(p.mul(west, lower), 0.936, 0.064)
    shear = p.noise(direction, 1, 4, 0.6, 0.38)
    cut = p.noise(p.vector(p.uv, (dist / 43, width / 2.62, 1)), 1, 3, 0.63, 0.28)
    # The current always moves downstream. The bed holds the quieter colours.
    arc = flux(p, dist / 412 * rate, rate, width / 8.6, rand(0, pi))
    swirl = p.noise(arc, 1.08, 4, 0.56, 0.19)
    glints = p.noise(p.vector(arc, (2.0, 2.0, 5.0)), 1, 3, 0.63, 0.18)
    swirl = p.mad(rate_mask, p.plus(swirl, -0.5), 0.5)
    glints = p.mad(rate_mask, p.plus(glints, -0.5), 0.5)
    turbulence = p.mad(swirl, 0.225, p.mad(shear, 0.55, p.mul(cut, 0.225)))
    base = p.ramp(
        turbulence,
        [
            (0.19, inks[0]),
            (0.38, inks[0]),
            (0.392, inks[1]),
            (0.5, inks[1]),
            (0.52, inks[2]),
            (0.609, inks[2]),
            (0.631, inks[3]),
            (0.8, inks[4]),
        ],
    )
    comb = p.mad(cut, 0.46, p.mad(glints, 0.31, p.mul(swirl, 0.23)))
    filament = p.ramp(comb, [(0.4, 0), (0.590, 0), (0.603, 0.45), (0.669, 0.97)])
    src = p.blend(filament, base, inks[4])
    if name == "Upper cascade":
        return p.finish(src, 0.625, p.band(p.axis(p.uv, 0), 0.982, 0.79))
    if name in ("Counter-current", "Backwater", "Narrows", "Lower cascade", "Fork", "Turnover"):
        v = p.axis(p.uv, 1)
        u = p.axis(p.uv, 0)
        rim = 0.64 if name in ("Counter-current", "Backwater") else 0.12
        edge = p.band(v, 0.012, rim)
        dry = p.mul(edge, p.band(p.plus(1, p.mul(v, -1)), 0, 0.18))
        end = p.mul(p.band(u, 0, 0.097), p.band(u, 1, 0.885))
        return p.finish(src, 0.654, p.mul(dry, end))
    return p.finish(src, 0.578)


def wavetrain(obj, amount=1, exposure=1):
    x, y, _z = coords(obj).T
    profile = np.clip((x - 750) / 214, 0, 1) * np.clip((y - 32) / 85, 0, 1)
    lift = exposure * amount * (0.021 + 0.979 * profile)
    dx = np.sin((x + y) * 0.006) * lift
    dy = np.sin((x - y) * 0.004 + 1.42) * lift
    along = x * 0.014 - y * 0.018
    oscillate(obj, "Undertow", np.stack([dx, dy, lift], axis=1), along, 2)


def runnel(name, west, east, z, inks, distance, breadth, rate=1, lines=42, energy=1):
    a, b = spline(west), spline(east)

    def point(u, v):
        x, y = a(u)
        x1, y1 = b(u)
        d = sin(u * 50 + v * 4.3) * sin(u * 31 - v * 8.4)
        r = (0.71 * sin(247 * u + v * 20) + 0.68 * sin(122 * u - 12 * v) + 0.36 * cos(780 * u + v)) * sin(
            9.0 * v + u * 6
        )
        return mix(x, x1, v) + d * 2 + r, mix(y, y1, v) + d - r, z + 3.5 * d + 0.5 * r

    material = river_plate(name, inks, distance, breadth, rate)
    o = grid(name, len(west) * 24, 36, point, material)
    wavetrain(o, energy * 3)
    stroke = Marks()
    for i in range(lines):
        start = rand(-0.12, 0.94)
        span = rand(0.018, 0.29)
        v = rand(0, 1)

        def path(t):
            x, y, h = point(clamp(start + t * span), v + 0.018 * sin(5 * t + v * 10))
            return x, y, h + 2

        # The white tips start in the channel, never in the quiet eddy.
        outside = name == "Narrows" and v < 0.24 and start < 0.623 and start + span > 0.45
        brush = Marks() if outside else stroke
        brush.line(path, rand(0.54, 1.64), n=36, taper=rand(0.43, 1.13), rag=0.29)
    thread = inks[1] if name in ("Backwater", "Counter-current") else inks[-1]
    wavetrain(stroke.make("Water threads", thread), energy * 3)
