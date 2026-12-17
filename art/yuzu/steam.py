"""A rising current of vapour built from loose, overlapping helices."""

from math import cos, sin, tau
from random import seed
from random import uniform as rand

import numpy as np
from pigment import Plate
from studio import coords, grid, oscillate


def wet_ink(opacity, shade, thread):
    p = Plate("Steam • bokashi", shade)
    u, v = [p.axis(p.uv, i) for i in (0, 1)]
    cloud = p.noise(p.vector(p.uv, (9.23, 2.63, 1)), 1, 5, 0.695, 0.517)
    edge = p.noise(p.vector(p.uv, (26.7, 8.72, 1)), 1, 4, 0.693, 0.593)
    fibre = p.noise(p.vector(p.uv, (13.25, 33.12, 1)), 1, 6, 0.642, 0.451)
    grain = p.mad(edge, 0.34, p.mad(cloud, 0.46, p.mul(fibre, 0.20)))
    rise = p.ramp(
        u, [(0, 0.0), (0.139, 0.516), (0.271, 0.863), (0.39, 0.968), (0.678, 0.88), (0.888, 0.914), (1, 0.0)]
    )
    field = p.plus(v, p.mad(edge, 0.312, -0.156))
    if thread:
        veil = p.ramp(field, [(0, 0.0), (0.23, 0.28), (0.404, 0.976), (0.576, 0.78), (0.79, 0.17), (1, 0.0)])
        room = p.band(grain, 0.359, 0.655)
    else:
        veil = p.ramp(
            field,
            [
                (0, 0.0),
                (0.112, 0.216),
                (0.237, 0.849),
                (0.412, 0.476),
                (0.584, 0.739),
                (0.786, 0.437),
                (0.914, 0.104),
                (1.0, 0.0),
            ],
        )
        room = p.band(grain, 0.242, 0.718)
    sides = p.ramp(v, [(0, 0.0), (0.074, 0.8), (0.27, 1.0), (0.874, 0.923), (1.0, 0.0)])
    ink = p.mul(p.mul(veil, sides), p.mul(rise, p.mul(room, opacity)))
    return p.finish(grain=0.808, opacity=ink)


def coil(x, y, height, radius, turns, width, phase, alpha, depth, breeze, cycle, thread=False):
    # A pitched helix. Change its radius and phase across the sheet to form
    # braids without extruding the inside of a tight bend through itself.
    mat = wet_ink(alpha, "FFEED9" if thread else "FCE2C7", thread)

    def track(u, v):
        t = tau * u * turns + phase
        q = 0.802 + 0.192 * cos(1.87 * t) + 0.14 * sin(2.07 * t + 2 * phase)
        v -= 0.5
        # Open out the turns. A slower change of angle at each crest keeps
        # the individual strands apart as they curl back over the rising air.
        a = t + v * 0.283 * sin(0.97 * t) + 0.124 * sin(2 * t)
        r = radius * (0.88 + 0.128 * sin(t * 0.46 + phase)) * (1 + 0.064 * v)
        flutter = sin(6.2 * t + 4 * v) + 0.6 * cos(10.13 * t + 3 * v)
        d = width * q * v + flutter * (1.54 if thread else 2.11)
        cx = x + r * sin(a) + d + 0.062 * radius * cos(1.51 * t)
        cy = y - u * height + 0.061 * radius * sin(t * 2) + 0.013 * width * flutter
        cz = depth + cos(a) * min(20, 0.19 * radius) + 9 * v
        return cx, cy, cz

    o = grid("Filament" if thread else "Hot vapour", 331, 7 if thread else 28, track, mat)
    x, y, _ = coords(o).T
    travel = breeze * (0.13 + 0.87 * np.clip((y - 19) / 141, 0, 1)) * (0.43 + 0.57 * np.clip((690 - y) / 224, 0, 1))
    # In the cooler air the outer wisps settle. Keep the fast curl over the bath.
    heat = np.clip((x - 696) / 172, 0, 1)
    travel *= 0.059 + 0.941 * heat**2 * (3 - 2 * heat)
    angle = (y - 242) / 97 + 0.00172 * x
    bias = np.column_stack((travel * 0.864, travel * 0.579, 0.32 * np.cos(angle)))
    oscillate(o, "Waft", bias, angle, cycle)
    curl = np.column_stack(
        (np.sin(0.02 * y) * travel * 0.24, np.cos(0.011 * x) * travel * 0.15, 0.42 * np.sin(angle))
    )
    oscillate(o, "Unwind", curl, 2.21 * angle + 0.53 * phase, cycle + 1)


def mist():
    seed(753)
    # Main column, rising just to the left of the animal.
    coil(835, 627, 786, 109, 2.57, 254, -0.855, 0.376, -67, 24, 2)
    coil(850, 611, 785, 129, 2.651, 151, -1.336, 0.313, -64, 22, 2)
    coil(830, 595, 783, 90, 2.54, 124, -0.965, 0.268, -37, 24, 2)
    coil(793, 604, 762, 77, 2.53, 91, -1.562, 0.249, -33, 23, 2)
    coil(791, 459, 351, 48, 1.39, 119, -0.381, 0.242, -35, 20, 2)
    coil(783, 492, 384, 77, 1.54, 72, 1.212, 0.239, -43, 21, 2)
    coil(851, 621, 798, 111, 2.601, 132, -1.106, 0.418, -55, 19, 2)
    coil(856, 610, 784, 132, 2.573, 84, -1.294, 0.279, -42, 18, 2)
    for j in range(17):
        coil(
            rand(789, 887),
            rand(601, 618),
            783,
            rand(62, 138),
            rand(2.49, 2.69),
            rand(1.6, 8.7),
            rand(-1.82, -0.49),
            rand(0.162, 0.427),
            -22 + j * 0.29,
            22,
            2,
            True,
        )
    for j in range(6):
        coil(
            rand(736, 791),
            455,
            324,
            rand(35, 76),
            1.36,
            rand(2.3, 12.2),
            rand(-0.73, 0.42),
            rand(0.216, 0.376),
            -33 + j * 0.28,
            23,
            2,
            True,
        )
    # Faint countercurrents behind and in front of the hot spring.
    coil(366, 566, 736, 72, 1.73, 183, -0.674, 0.237, -82, 17, 1)
    coil(487, 538, 705, 74, 1.76, 124, 0.567, 0.221, -74, 13, 1)
    coil(612, 552, 712, 78, 1.44, 174, -1.11, 0.22, -71, 14, 2)
    coil(1115, 481, 498, 60, 1.41, 201, 0.153, 0.313, -74, 21, 2)
    coil(1212, 427, 364, 46, 1.64, 158, -0.28, 0.462, -72, 21, 2)
    coil(1316, 442, 355, 51, 1.26, 129, -0.635, 0.336, -68, 18, 2)
    coil(1604, 679, 452, 63, 1.44, 179, 0.236, 0.422, -44, 25, 2)
    coil(1649, 1090, 517, 101, 1.15, 259, -1.73, 0.557, 314, 22, 1)
    coil(1651, 1062, 443, 87, 1.14, 129, -1.34, 0.39, 311, 18, 1)
