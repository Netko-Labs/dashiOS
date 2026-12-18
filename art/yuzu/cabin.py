"""A miniature lacquer-red ferry on a shallow catenary."""

from math import atan2, cos, sin, tau

from brush import oval, stroke
from pigment import ink, wash
from studio import flat, frames, group, mix, move, turn


def wire(x):
    u = x - 1162
    return 598 - 0.06 * u - 0.00079 * u * u + 0.000000644 * u * u * u


def carriage(rig):
    car = group("Lacquer carriage", parent=rig)

    def panel(name, points, z, c):
        flat(name, points, z, ink(c, 0.23), car)

    panel("Near wall", [(-19, 27), (4, 24), (5, 49), (-19, 51)], 0, "EC3324")
    panel("End wall", [(4, 24), (20, 26), (20, 48), (5, 49)], 1, "B41324")
    panel("Eaves", [(-21, 27), (-18, 24), (4, 21), (18, 22), (21, 26), (4, 25)], 2, "522042")
    panel("Awning", [(-20, 28), (4, 25), (19, 27), (19, 29), (4, 28), (-20, 31)], 3, "FFD995")
    panel("Shadow", [(-19, 51), (4, 49), (20, 48), (19, 50), (4, 52), (-18, 53)], 4, "5C2B4C")
    for x0, x1, y0, y1, total in [(-19, 4, 30, 27, 4), (4, 20, 27, 29, 3)]:

        def pt(u, h):
            return (mix(x0, x1, u), mix(y0, y1, u) + h)

        panel(
            "Window surround", [pt(0, -0.2), pt(1, -0.2), pt(1, 11), pt(0, 11)], 5, "FFE4B5" if x0 < 0 else "FFB766"
        )
        for i in range(total):
            a, b = (i + 0.14) / total, (i + 0.82) / total
            panel("Pane", [pt(a, 0.7), pt(b, 0.7), pt(b, 9), pt(a, 9)], 6, "3C3D70" if x0 < 0 else "4B2E50")
            stroke("Sky", [pt(b - 0.03, 1), pt(a + 0.007, 7)], 0.72, 7, "83B7E3", car, rag=0)
    for x in [-14, -8, -2]:
        stroke("Join", [(x, 42), (x, 49)], 0.67, 8, "F18A5C", car)
    for x in [7, 17]:
        oval("Pin light", x, 44, 9, 1, 1, "FBC760", car, n=14)
    for x in [-7, 9]:
        stroke("Hanger", [(0, -0.2), (x / 2, 12), (x, 22)], 1.49, -1, "854154", car, taper=0, rag=0.03)
        stroke("Rim", [(0.5, 0), (x / 2 + 0.5, 12), (x + 0.5, 22)], 0.72, -0.4, "FFCE97", car, taper=0)
    stroke("Pivot", [(-6, 21), (1, 22), (10, 21)], 2.6, 4, "693348", car, taper=0.1)
    turn(car, lambda t: (0.037 * cos(5 * t), 0, 0.035 * sin(5 * t) + 0.014 * sin(11 * t)), 240)


def ferry():
    m = wash(
        "Saffron cable",
        [(0, "66496B"), (0.31, "D78382"), (0.55, "FFE5A2"), (0.79, "F9AF83"), (1, "A96370")],
        axis=0,
        jitter=0.09,
        grain=0.31,
    )
    stroke("High wire", lambda u: (969 + 758 * u, wire(969 + 758 * u)), 1.65, -52, m, n=215, taper=0.06, rag=0.097)
    rig = group("Trolley")

    def x(t):
        return 1093 + ((t / tau + 178 / 635) % 1) * 635

    move(rig, lambda t: (x(t), wire(x(t)), -40))
    bogie = group("Bogie", parent=rig)
    turn(bogie, lambda t: (0, 0, atan2(wire(x(t) + 1) - wire(x(t)), 1)), frames)
    stroke("Brass bracket", [(-7, -1), (0, -1), (6, -1)], 2.21, 1, "E7BE8C", bogie)
    for h in [-4, 4]:
        oval("Wheel", h, -1, 2, 1.35, 1.36, "673958", bogie)
        oval("Pin", h, -1, 3, 0.54, 0.54, "FFECA2", bogie)
    carriage(rig)
