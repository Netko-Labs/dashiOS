"""Vermilion cable car in the high sun."""

from horizon import *

softbox()
sky(
    tone(["ff9e73", "ffcfa1", "ffd094", "57c2ec", "1062aa"], ["e97661", "fc9f72", "835991", "343364", "111732"]),
    (-4.58, 2.53, 0.78),
    130 if night else 0,
)
mountains(-0.32, 0.99, [("76678d", "de9c90"), ("565777", "ae7282"), ("29344d", "58678a")])
back = mat("Sunlit peach", tone("ffdcc4", "c586a6"), 0.76, glow=0.24)
cloudbank(-1.59, 4.4, back, 10, 0.48, 1)
cloudbank(-2.94, 1, mat("White mist", tone("fff4df", "9c82ab"), 0.7, glow=0.14), 10, 0.75, 3)
iron = mat("Cast iron", "223248", 0.3, 0.55)
brass = mat("Copper", "efad58", 0.23, 0.73)
paint = mat("Persimmon lacquer", "eb2d08", 0.21, 0.21, coat=0.57)
gold = mat("Band", "ffcd62", 0.23, 0.38, glow=0.13)
cream = mat("Porcelain", "ffeccb", 0.32, 0.13)
window = gradient(
    "Reflective glazing",
    [(0, tone("10304f", "ff853e")), (0.55, tone("236082", "ffbc62")), (1, tone("a2d8e8", "ffe595"))],
    2,
    glow=tone(0.09, 1.5),
    rough=0.16,
)
shine = mat("Glare", tone("8fbcd1", "ffdf86"), 0.17, 0.28, glow=0.24)


def cable(x):
    return 2.78 + 0.182 * x + 0.009 * x * x


for y in [-0.055, 0.055]:
    curve("Suspension wire", [(x / 5, y, cable(x / 5)) for x in range(-50, 51)], 0.032, iron)
carrier = group("Trolley")


def path(t):
    return ((t / tau + 0.611) % 1) * 20 - 10


# Interpolate only the visible portion. The carriage re-enters outside the frame.
for i in range(frames + 1):
    x = path(tau * i / frames)
    carrier.location = (x, 0, cable(x))
    carrier.keyframe_insert(data_path="location", frame=i + 1)
bogie = group("Bogie", parent=carrier)
turn(bogie, lambda t: (0, -atan2(0.182 + 0.018 * path(t), 1), 0), frames)
rod("Rail", (-0.43, 0, 0), (0.43, 0, 0), 0.049, iron, bogie)
for x in [-0.29, 0.29]:
    for y in [-0.11, 0.11]:
        disc("Roller", (x, y, 0), 0.115, 0.083, iron, bogie, (pi / 2, 0, 0))
        disc("Hub", (x, 1.46 * y, 0), 0.043, 0.02, brass, bogie, (pi / 2, 0, 0))
g = group("Free hanger", parent=carrier)
turn(g, lambda t: (0.05 * cos(2 * t), 0.046 * sin(4 * t), -0.27 + 0.029 * sin(2 * t)))
curve("Hanger", [(0, 0, 0), (0, 0, -0.24), (-0.26, 0, -0.52), (-0.26, 0, -0.8)], 0.067, iron, g)
box("Mount", (-0.19, 0, -0.76), (0.62, 0.51, 0.18), brass, 0.05, g)
box("Shell", (0, 0, -1.73), (2.35, 1.47, 1.84), paint, 0.255, g)
box("Roof", (0, 0, -0.92), (2.38, 1.48, 0.27), cream, 0.135, g)
box("Underframe", (0, 0, -2.62), (2.02, 1.22, 0.22), iron, 0.095, g)
box("Pinstripe", (0, 0, -2.12), (2.39, 1.506, 0.10), gold, 0.048, g)
for s in [-1, 1]:
    for i in range(4):
        x = (i - 1.5) * 0.52
        box("Seal", (x, s * 0.736, -1.53), (0.512, 0.12, 0.93), iron, 0.055, g)
        box("Pane", (x, s * 0.766, -1.53), (0.435, 0.09, 0.82), window, 0.043, g)
        rod("Sky reflection", (x + 0.13, s * 0.81, -1.2), (x - 0.12, s * 0.81, -1.8), 0.012, shine, g)
    for x in [-0.53, 0.53]:
        box("Door seam", (x, s * 0.755, -2.245), (0.023, 0.025, 0.56), iron, 0.01, g)
    box("End window", (s * 1.154, 0, -1.53), (0.118, 1.14, 0.94), iron, 0.05, g)
    box("Glazing", (s * 1.18, 0, -1.53), (0.081, 1.023, 0.814), window, 0.04, g)
    for y in [-0.38, 0.38]:
        ball("Headlight", (s * 1.16, y, -2.34), (0.08, 0.112, 0.112), gold, g)
disc("Citrus crest", (0, -0.76, -2.36), 0.158, 0.064, cream, g, (pi / 2, 0, 0))
disc("Mark", (0, -0.8, -2.36), 0.089, 0.036, paint, g, (pi / 2, 0, 0))
cloudbank(-3.84, -4.0, mat("Foreground", tone("fff2d9", "8582ae"), 0.7), 9, 0.94, 0.2)
for k in range(5):
    flock = group("Swallow", (-3.27 + k * 0.57, 5.1, 1.2 + 0.35 * sin(k * 2)))
    move(
        flock,
        lambda t: (
            -3.27 + k * 0.57 + 0.38 * sin(t + k * 0.2),
            5.1,
            2.26 + 0.34 * sin(k * 2) + 0.11 * cos(t * 2 + k),
        ),
    )
    for s in [-1, 1]:

        def wing(u, v):
            return (
                s * (0.25 - 0.02 * k) * u,
                0.076 * sin(pi * u) * v,
                0.105 * sin(u * 2.55) + 0.04 * v * sin(pi * u),
            )

        w = grid("Wing", iron, 9, 3, wing, parent=flock)
        turn(w, lambda t: (0, s * (0.43 * sin(8 * t + k * 2.4) - 0.05), 0))
