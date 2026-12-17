"""Sky painted with light, and sculpted terrain beyond the subject."""

from studio import *


def sky(colors, sun, stars=0):
    camera((0, -24, 7), (0, 0, 1), blur=6.4)
    # In this view a unit of depth lifts a distant object by a quarter metre.
    m = gradient("Atmosphere", [(i / (len(colors) - 1), c) for i, c in enumerate(colors)], lit=False, glow=1.32)
    wall = box("Sky cyclorama", (0, 17, -3.25), (26, 0.1, 9.7), m, 0)
    wall.visible_shadow = False
    x, z, r = sun
    glow = mat("Solar light", tone("ffe596", "fff0bd"), glow=4.6)
    disk = ball("Distant sun", (x, 14, z - 2.5), r, glow, n=80)
    disk.visible_shadow = False
    for i in range(stars):
        a = rand(-8.6, 8.6)
        b = rand(-2, 5.0)
        radius = 0.013 + rand(0, 1) ** 6 * 0.022
        if (a - x) ** 2 + (b - z) ** 2 < (r * 1.18) ** 2:
            continue
        ball("Star", (a, 6.5, b - 0.625), radius, glow, n=8)


def mountains(peak, h, tints):
    for j, c in enumerate(tints):
        d = 10 - j * 2.3
        m = gradient("Mountain haze", [(0, c[0]), (1, c[1])], glow=0.28)

        def point(u, v):
            x = u * 22 - 11
            a = x + j * 4.4
            y = d - v * 2.2 + 0.07 * cos(4 * x)
            high = (
                0.6 * sin(a * 0.7)
                + 0.4 * cos(a * 1.69)
                + 0.15 * sin(a * 3.7)
                + 0.1 * cos(a * 6)
                + 0.052 * sin(13.5 * a)
            ) * h
            return x, y, 1 + peak - 0.25 * d + high * (1 - 0.84 * v) - j * 0.84 - v * 5

        grid("Folded peaks", m, 180, 6, point)


def cloudbank(height, y, material, rows=7, sway=0.25, seed_offset=0):
    root = group("Cloud bank")
    for j in range(rows):
        x = j * 20 / (rows - 1) - 10
        r = rand(1, 2.35)
        z = height + 1 - y * 0.25 + 0.64 * cos(1.18 * x + seed_offset) + rand(-0.45, 0.45) - r * 0.87
        ball("Cloud", (x, y, z), (r * 1.44, r, r * 0.94), material, root, n=36)
        for k in range(9):
            s = rand(0.28, 0.87) * r
            ball(
                "Condensation",
                (x + rand(-1.4, 1.4) * r, y - rand(0, 0.8) * r, z + rand(-0.72, 0.62) * r),
                (s * 1.14, s, s),
                material,
                root,
                n=32,
            )
    move(root, lambda t: (sway * sin(t + seed_offset), 0, 0.045 * sin(2 * t + seed_offset)))


def sparkle(parent, at, s, m):
    ball("Glint", at, (s * 0.14, s * 0.13, s), m, parent, n=12)
    ball("Glint", at, (s * 0.65, s * 0.12, s * 0.14), m, parent, n=12)
