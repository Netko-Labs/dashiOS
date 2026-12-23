"""A capybara's coat changes grain from nose leather to cheek, brow and nape."""

from math import atan2, cos, pi, sin
from random import choice
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import bell, mix, smooth


def comb(x, y):
    back = smooth((x - 1324) / 188)
    crown = -0.339 + 0.52 * back - 0.126 * bell(x, 1179, 121)
    jaw = 0.596 + 0.575 * bell(x, 1203, 141) + 0.34 * back
    angle = mix(crown, jaw, smooth((y - 430 + 0.141 * (x - 1232)) / 135))
    lid = bell(x, 1314, 76) * bell(y, 465, 39)
    angle += 0.728 * sin((y - 466) * 0.058) * lid
    direction = atan2(y - 504, (x - 1068) * 0.8)
    return mix(angle, direction, smooth((1231 - x) / 131) * smooth((y - 483) / 62))


def cleared(x, y):
    nose = ((x - 1066) / 86) ** 2 + ((y - 508) / 42) ** 2
    eye = ((x - 1325) / 45) ** 2 + ((y - 465) / 13) ** 2
    return nose < 1.0 or eye < 1.0


def small(inks, top, skin, chin):
    for _ in range(6735):
        x = rand(1017, 1543)
        y = rand(top(x) + rand(-2, 4), 644)
        if cleared(x, y):
            continue
        x = max(x, 1019 + chin(y))
        flank = smooth((x - 1130) / 218)
        s = rand(2.4, 8.5) * (1 + flank * 1.44)
        a = comb(x, y) + rand(-0.28, 0.28)
        q, v = cos(a) * s, sin(a) * s
        tilt = rand(-0.04, 0.154)

        def hair(t):
            u = x + q * t - v * t * t * tilt
            w = y + v * t + q * t * t * tilt
            return u, w, skin(u, w) + 1.56

        p = rand(0.12, 4.94)
        if y < top(x) + 11:
            p = rand(2.16, 4.98)
        if x > 1381:
            p *= 0.764
        if 1185 < x < 1240 and y > 537:
            p *= 0.79
        inks[int(p)].line(hair, rand(0.346, 1.25), n=4, rag=0.315, taper=0.458)


def clump(inks, skin, x, y, angle, length, d, light):
    # One low broad shadow and a few tapering hairs sharing that root.
    for i in range(5):
        a = angle + rand(-0.07, 0.07)
        start = rand(-3, 3)
        h = length * rand(0.84, 1.14)
        dx, dy = h * cos(a), h * sin(a)

        def point(t):
            q = start * (1 - t * t) + d * sin(t * pi)
            cx = x + dx * t - sin(a) * q
            cy = y + dy * t + cos(a) * q
            return cx, cy, skin(cx, cy) + 4.53 + i * 0.42

        if i == 0:
            k = choice([0, 0, 1])
            r = rand(1.98, 4.42)
        else:
            k = choice([1, 2, 3, 3, 4]) if light else choice([0, 1, 1, 2, 2, 3])
            r = rand(0.54, 1.69)
        inks[k].line(point, [r * 0.03, r, r * 0.68, r * 0.14], n=9, rag=0.193, taper=0.45)


def tufts(inks, top, skin):
    for _ in range(606):
        x = rand(1143, 1549)
        y = rand(top(x), 631)
        if cleared(x, y):
            continue
        nape = smooth((x - 1328) / 148)
        length = rand(12, 38) + nape * rand(21, 54)
        angle = comb(x, y) + rand(-0.075, 0.075)
        light = y < top(x) + 29 or rand(0, 1) > 0.616 + nape * 0.14
        if y < 467 and 1222 < x < 1352:
            length *= 0.59
        clump(inks, skin, x, y, angle, length, rand(-0.824, 3.87), light)
    for _ in range(79):
        x = rand(1230, 1411)
        y = top(x) + rand(3, 23)
        clump(inks, skin, x, y, rand(-0.491, -0.041), rand(13, 42), rand(0.82, 3.61), True)


def silhouette(inks, top, chin):
    for _ in range(592):
        x = rand(1023, 1574)
        y = top(x)
        a = atan2(top(x + 3) - top(x - 3), 6)
        h = rand(2, 13)
        s = rand(3, 13)
        if x < 1111:
            s *= 0.48
            h *= 0.416
        if x > 1464:
            h *= 2.9
            s *= 1.7
        d = rand(0.61, 1.73)
        path = [
            (x, y + 4, 3),
            (x + h * cos(a), y + h * sin(a) - 0.28 * s, 4),
            (x + s * cos(a) + h, y + h * sin(a) - 0.78 * s, 2),
        ]
        c = rand(2.39, 4.99) if x < 1410 else rand(0.43, 3.2)
        inks[int(c)].line(path, [d * 0.16, d, 0.024], n=7, rag=0.324)
    for _ in range(191):
        y = rand(495, 637)
        x = 1012 + chin(y) + 21 * (max(0, (553 - y) / 65)) ** 1.9
        a = rand(-5, 7)
        inks[4].line(
            [(x + 5, y - 3), (x - 1, y + 3), (x - rand(2, 6), y + a)], [0.62, 1.33, 0.05], 5, n=5, rag=0.25
        )


def fur(root, top, skin, chin):
    inks = [Marks() for _ in range(5)]
    small(inks, top, skin, chin)
    tufts(inks, top, skin)
    silhouette(inks, top, chin)
    for k, c in enumerate(["64351A", "874421", "B46A35", "D59954", "FFE2A7"]):
        m = Plate("Fur • " + c, c).finish(grain=0.612, opacity=0.784 if k == 4 else 0.683)
        inks[k].make("Guard hairs", m, root)


def whiskers(parent, chin):
    dark, light, nose = Marks(), Marks(), Marks()
    for _ in range(199):
        x = rand(1075, 1173)
        y = rand(535, 616)
        dark.dot(x, y, 191, rand(0.34, 1.27), rand(0.4, 1.22), 0.56, 5, 0.338)
    for i in range(1367):
        x = rand(1022, 1156)
        y = rand(466, 551)
        if y < 514 and x < 1038:
            continue
        if ((x - 1088) / 76) ** 2 + ((y - 516) / 44) ** 2 > 1:
            continue
        mark = dark if i % 4 else nose
        mark.dot(x, y, 189, rand(0.326, 0.963), rand(0.33, 0.701), rand(-1.0, 1.0), 6, 0.392)
    nose.make("Stipple", Plate("Leather", "CDAD83").finish(grain=0.666, opacity=0.578), parent)
    # Individual follicles in staggered lanes with a gradual fan towards the water.
    for row in range(3):
        for j in range(6):
            x = 1099 + j * 13.73 - row * 4 + rand(-4, 4)
            y = 556 + row * 11.2 - 0.313 * (x - 1099) + rand(-3, 3)
            h = min(rand(58, 114), 108 - row * 8)
            angle = 0.919 - 0.197 * j + 0.16 * row + rand(-0.071, 0.067)
            d = rand(0.24, 0.66)
            dark.dot(x, y, 192, 1.24, 1.06)

            def w(t):
                reach = h * (1 - 0.117 * t)
                return x + t * reach * cos(angle + 0.62 * t * d), y + t * reach * sin(angle + t * d), 281

            light.line(w, [0.18, rand(0.96, 1.58), 0.793, 0.082], n=42, taper=0.316, rag=0.086)
    dark.make("Whisker pad", "614331", parent)
    for i in range(13):
        y = 519 + i * 5.49 + rand(-2.44, 2.71)
        x = 1013 + chin(y) + 21 * (max(0, (553 - y) / 65)) ** 1.9
        dx = rand(58, 135) - i * 2.11
        a = rand(-7, 7) + i * 7.68 - 14
        light.line(
            [(x + 0.5, y), (x - dx * 0.48, y + 0.241 * a - 10.31), (x - dx, y + a + 17)],
            [0.22, rand(0.82, 1.37), 0.12],
            282,
            n=38,
            taper=0.287,
            rag=0.118,
        )
    light.make("Whiskers", "FFE6B4", parent)
