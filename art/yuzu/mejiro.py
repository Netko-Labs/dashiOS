"""One continuous loft from the bill through the white-eye's crown, nape and rump."""

from math import cos, pi, sin, tau
from random import uniform as rand

import numpy as np
from brush import Marks, oval, stroke, volume
from pigment import Plate, ink, pigment
from studio import bell, coords, flat, flex, frames, grid, group, interp, key, scale, turn


def feet(perch):
    for x, y in [(1251, 233), (1291, 236)]:
        stroke(
            "Tarsus",
            [(x + 56, 184), (x + 32, 213), (x, y), (x - 5, y + 4)],
            [3, 4.5, 5.9, 3.5],
            43,
            "1D1A14",
            perch,
            taper=0.18,
        )
        oval("Joint", x, y, 45, 6, 4.3, "1A1713", perch, rough=0.14)
        for dx in [-9, -2, 6]:
            a = x + dx
            path = [(x + 6, y - 6), (a, y), (a - 6, y + 9), (a - 5, y + 20), (a, y + 26), (a + 4, y + 22)]
            stroke("Curved toes", path, [3.7, 5.6, 5.4, 4.6, 2.2, 0.3], 47 + dx * 0.05, "141410", perch, taper=0.12)
            stroke("Scale line", [(p - 1.65, q - 0.36) for p, q in path[0:4]], 1.04, 48, "E2C780", perch, rag=0.36)


def primaries(b):
    # The long flight feathers fan from the shoulder, with pale inner vanes.
    wing = pigment("Olive back", "847A10", "554B0D", 6, 0.74, 0.62)
    p = [(1238, 121, 70), (1256, 127, 72), (1301, 132, 75), (1364, 147, 70), (1413, 158, 70)]
    volume("Scapulars", p, [2, 19, 29, 17, 0.3], [2, 11, 17, 9, 0.2], wing, b)
    for i in range(6):
        x = 1411 - 12 * i
        y = 158 - 6 * i
        path = [(1251 + i * 3, 139 - i * 4), (1293 + i * 3, 151 - i * 4), (x - 16, y + 2), (x, y)]
        stroke("Primary", path, [12, 19, 8, 0.3], 94 + i * 2, "555014" if i < 2 else "676414", b, taper=0.15)
        stroke(
            "Buff vane",
            [(a, q + 5) for a, q in path[:-1]] + [(x - 2, y + 1)],
            [4, 2, 1.7, 0.4],
            95 + i * 2,
            "F9DD96",
            b,
            rag=0.28,
        )
    for i in range(7):
        x, y = 1262 + 8 * i, 147 - 4 * i + rand(-1.7, 0.7)
        stroke(
            "Covert",
            [(x - 19, y - 12), (x - 4, y - 3), (x + 10, y + 1), (x + 17, y)],
            (14, 12, 6, 0.6),
            107 + i * 2,
            "77720F",
            b,
        )
        stroke(
            "Pale fringe",
            [(x - 3, y - 3), (x + 9, y + 1), (x + 16, y + 1), (x + 13, y - 2)],
            2.02,
            108 + i * 2,
            "FFF1B4",
            b,
            rag=0.31,
        )
    stroke(
        "Fold of wing",
        [(1240, 135), (1265, 155), (1318, 164), (1380, 162), (1412, 158)],
        [0.1, 2, 3.6, 1.6, 0.2],
        123,
        "312F19",
        b,
        rag=0.25,
    )


def eye(b):
    orbit = group("White eye-ring", (1199.5, 100.7, 82), b)
    oval("Eye ring", 0, 0, 0, 12.6, 12.1, "FFF6D7", orbit, rough=0.04)
    oval("Limbus", -1, 0, 1, 8.1, 7.3, "24201B", orbit, rough=0.03)
    oval("Catchlight", -3, -1, 2, 2, 1.9, "FFF6E9", orbit)
    stroke("Brow", [(-14, 1), (-6, -10), (5, -11), (14, -4)], 1.6, 3, "625527", orbit)

    # The pale feathers stay in place. A thin membrane sweeps away from the bill
    # as the bird shifts its gaze, then slips back behind the corner of the eye.
    def blink(t):
        return max(bell(t, tau * u, 0.0205) for u in (0.091, 0.301, 0.545, 0.703, 0.792))

    p = Plate("Nictitating membrane", "AA9F79")
    opacity = p.node("Value", label="Blink").outputs[0]
    key(opacity, "default_value", lambda t: 0.61 * min(1.0, blink(t) * 5))
    edge = p.band(p.axis(p.uv, 1), 0.876, 0.98)
    tint = p.blend(edge, "827862", "3F392E")
    sweep, bow = [], []

    def lid(u, v):
        angle = pi * (u - 0.5)
        r = 8.25 * cos(angle)
        y = 7.48 * sin(angle)
        sweep.append((1.982 * r * v, 0, 0))
        bow.append((0.046 * y * r * v, 0, 0))
        return -1 - r + 0.018 * r * v, y, 4 + 0.36 * cos(angle)

    film = grid("Blink", 46, 6, lid, p.finish(tint, 0.25, opacity), parent=orbit)
    flex(film, "Third eyelid", np.array(sweep), blink, frames)
    flex(film, "Lid sweep", np.array(bow), lambda t: 4 * blink(t) * (1 - blink(t)), frames)


def nod(t):
    return 0.095 * bell(t, 1.7, 0.26) + 0.13 * bell(t, 4.71, 0.32) - 0.12 * bell(t, 4, 0.59) + 0.017 * sin(6 * t)


def listen(body):
    # Shape keys turn the face with the bill while the back and tail stay still.
    p = coords(body)
    s = np.clip((1262 - p[:, 0]) / 59, 0, 1) ** 1.3 * np.clip((178 - p[:, 1]) / 44, 0, 1)
    axis = np.column_stack((p[:, 0] - 1223, p[:, 1] - 119, np.zeros_like(s)))
    skew = np.column_stack((-axis[:, 1], axis[:, 0], np.zeros_like(s)))
    flex(body, "Tilt", skew * s[:, None], lambda t: sin(nod(t)), 240)
    flex(body, "Foreshorten", axis * s[:, None], lambda t: cos(nod(t)) - 1, 240)


def plumage():
    p = Plate("Mejiro • olive and buff", "8B800A")
    x, y = [p.axis(p.gen, i) for i in (0, 1)]
    feather = p.noise(p.vector(p.gen, (60, 22, 9)), 1, 4, 0.67, 0.25)
    d = p.mad(feather, 0.151, p.mad(x, -0.49, y))
    yel = p.ramp(
        d,
        [
            (0.11, "847907"),
            (0.274, "928409"),
            (0.371, "9A8912"),
            (0.411, "E1B82A"),
            (0.503, "E2C040"),
            (0.593, "FFE6A6"),
        ],
    )
    fawn = p.ramp(d, [(0.1, "706706"), (0.29, "85750C"), (0.37, "91802E"), (0.450, "B39F64"), (0.53, "FFEAB6")])
    return p.finish(p.blend(p.band(x, 0.144, 0.427), yel, fawn), 0.59)


def contour(b):
    x = [1165, 1171, 1184, 1202, 1219, 1235, 1251, 1270, 1293, 1320, 1347, 1371, 1396, 1407]
    back = [105, 94, 82, 72, 69, 72, 80, 90, 96, 104, 116, 133, 151, 165]
    bib = [106, 111, 119, 145, 174, 188, 198, 204, 206, 204, 196, 183, 178, 165]

    def around(u, v):
        s = sin(tau * v)
        a = interp(back, u)
        h = (interp(bib, u) - a) / 2
        return interp(x, u), a + h * (1 - cos(tau * v)), 15 + 0.84 * h * s

    listen(grid("Breast and crown", 177, 72, around, plumage(), parent=b, wrap=True))
    for v in [0, 0.5]:
        listen(
            stroke(
                "Key line",
                lambda t: (*around(t, v)[:2], 65),
                [0.7, 1.1, 1.22, 0.8, 0.55],
                0,
                "5E4A25",
                b,
                n=161,
                rag=0.68,
                taper=0.19,
            )
        )
    buff, ochre = Marks(), Marks()
    for _ in range(400):
        x0 = rand(1207, 1342)
        y = rand(127, 160) + 18 * sin((x0 - 1233) / 57)
        d = (x0 - 1195) * 0.056
        off = rand(-3, 3)
        a = buff if rand(0, 1) > 0.46 else ochre
        a.line(
            [(x0, y), (x0 + 5 + d, y + 6 + off), (x0 + 7 + d * 1.7, y + 11 - d + off)],
            rand(0.37, 1.15),
            61,
            n=4,
            rag=0.44,
        )
    listen(buff.make("Down", "FFEAB8", b))
    listen(ochre.make("Soft feathering", "A5905A", b))


def bird(parent):
    feet(parent)
    trunk = group("Mejiro • breath", (1310, 205, 44), parent)
    scale(trunk, lambda t: (1, 1 + 0.010 * sin(10 * t) + 0.009 * sin(3 * t), 1), 240)
    b = group("White-eye", (-1310, -205, 0), trunk)
    tail = group("Fan", (1350, 153, -14), b)
    turn(tail, lambda t: (0, 0, 0.032 * sin(2 * t) + 0.067 * bell(t, 0.83, 0.14) - 0.087 * bell(t, 4.87, 0.13)))
    for i in range(4):
        path = [(0, i * 3), (54, 11 + i * 4), (113 - [0, 9, 4, 11][i], 30 + i * 5)]
        stroke(
            "Tail feathers", path, [18, 13 - i, 3], i, "756918" if i % 2 else "686312", tail, taper=0.18, rag=0.076
        )
        stroke("Rachis", [(x, y + 1.5) for x, y in path], 1.34, i + 0.1, "403821", tail)
    stroke(
        "Rump",
        [(1333, 146), (1364, 151), (1399, 163), (1428, 182)],
        [2, 17, 14, 0.14],
        1.2,
        "695E11",
        b,
        taper=0.36,
        rag=0.148,
    )
    contour(b)
    tilt = group("Listen", (1223, 119, 12), b)
    h = group("Head", (-1223, -119, 0), tilt)
    turn(tilt, lambda t: (0, 0, nod(t)), 240)
    flat(
        "Bill",
        [(1136, 110), (1148, 104), (1168, 99), (1172, 103), (1198, 99), (1195, 104), (1173, 110), (1160, 109)],
        71,
        ink("24201C"),
        h,
    )
    stroke("Bill • ridge", [(1145, 107), (1152, 106), (1171, 106)], 0.9, 72, "B19A78", h)
    eye(h)
    primaries(b)
