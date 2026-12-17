"""The last local passes a timber stop at the edge of a lake."""

from horizon import *
from water import surface_waves

sky(
    tone(["e99c64", "ffbb70", "ff9564", "696386", "21386d"], ["455881", "255475", "265079", "142d53", "050f28"]),
    (-4.51, 3.44, 0.66),
    160 if night else 48,
)
ambient(tone("9da2dd", "6784c2"), tone(0.42, 0.29))
light("Lantern key", (-4, -6, 8), tone("ffc483", "7396cb"), tone(869, 390), 6, (3, 1, 0))
light("Twilight", (2, 6, 7), "ff763c", tone(1330, 520), 4, (2, 2, 1))
mountains(
    1.09,
    0.77,
    tone(
        [("674566", "cc8581"), ("6e4e69", "98809a"), ("313258", "665378")],
        [("1b294c", "636995"), ("101c37", "355677"), ("091325", "21425c")],
    ),
)
water = surface_waves(tone("375273", "173954"), -0.75, 0.14, 0.71, depth=26)
seed(294)
ebony = mat("Indigo steel", "102133", 0.38, 0.18)
beam = mat("Posts", "6a3524", 0.62, grain=51)
boards = mat("Cedar", "ac5633", 0.56, grain=73)
tiles = mat("Ceramic tiles", "1c4550", 0.29, 0.37)
copper = mat("Trim", "e78338", 0.35, 0.54)
gold = mat("Lantern paper", "ffad3d", 0.43, glow=3.9)
ivory = mat("Milk paint", "fff2c7", 0.3, 0.11)
red = mat("Vermilion", "dd4010", 0.24, 0.12)
trainblue = mat("Ocean paint", "136073", 0.28, 0.33)
glass = gradient("Windows", [(0, "ff841b"), (0.6, "ffd768"), (1, "ffefb1")], glow=tone(2.2, 4.8))

box("Bridge", (0, 2.45, -0.13), (18, 2, 0.44), ebony, 0.018)
for x in range(-8, 10):
    box("Piling", (x, 1.95, -0.57), (0.26, 0.51, 0.67), ebony)
for y in (1.92, 2.85):
    box("Rail", (0, y, 0.095), (18, 0.085, 0.11), tiles, 0.01)
for i in range(4):
    x = -7.6 + 5 * i
    rod("Line pole", (x, 3.33, 0), (x, 3.33, 3.57), 0.056, ebony)
    rod("Bracket", (x, 3.33, 3.34), (x, 1.72, 3.34), 0.045, ebony)
    for y in [2.2, 2.56]:
        curve("Power line", [(x + 5 * j / 42, y, 3.39 - 0.45 * sin(pi * j / 42)) for j in range(43)], 0.012, ebony)

train = group("Night express")
move(train, lambda t: (9.8 - 32 * ((0.37 + t / tau) % 1), 2.41, 0.322), frames)
for j in range(3):
    cabin = group("Passenger car", (2.04 + j * 4.28, 0, 0), train)
    box("Coach", (0, 0, 0.897), (4.11, 1.38, 1.72), ivory, 0.185, cabin)
    box("Roof", (0, 0, 1.755), (4.09, 1.39, 0.216), tiles, 0.1, cabin)
    box("Air unit", (0.25, 0, 1.94), (1.62, 0.76, 0.21), ebony, 0.062, cabin)
    box("Skirt", (0, 0, 0.29), (4.143, 1.402, 0.47), trainblue, 0.11, cabin)
    box("Stripe", (0, 0, 0.622), (4.14, 1.403, 0.097), red, 0.028, cabin)
    for k in range(7):
        x = -1.668 + 0.556 * k
        box("Rubber trim", (x, -0.694, 1.114), (0.509, 0.084, 0.743), ebony, 0.042, cabin)
        box("Lamp", (x, -0.733, 1.114), (0.434, 0.051, 0.66), glass, 0.024, cabin)
        if (k + j) % 3 == 0:
            ball("Traveller", (x, -0.768, 0.99), (0.109, 0.039, 0.14), ebony, cabin)
            ball("Shoulders", (x, -0.768, 0.854), (0.178, 0.034, 0.084), ebony, cabin)
    for x in [-1.55, 1.55]:
        disc("Wheel", (x, -0.46, 0), 0.23, 0.235, ebony, cabin, (pi / 2, 0, 0))
    if j == 0:
        box("Windscreen", (-2.034, 0, 1.14), (0.094, 1.16, 0.79), ebony, 0.037, cabin)
        for y in [-0.496, 0.496]:
            ball("Headlamp", (-2.06, y, 0.478), 0.09, gold, cabin)
box("Jetty", (3.77, 0.28, -0.063), (9.8, 2.31, 0.51), ebony)
box("Platform rim", (3.76, 0.19, 0.228), (9.87, 2.28, 0.088), boards, 0.03)
for i in range(10):
    box("Pier", (-0.9 + i, -0.66, -0.55), (0.24, 0.35, 0.76), beam)
box("Warning stripe", (3.7, -0.982, 0.152), (9.7, 0.03, 0.051), gold, 0.013)
box("Building", (4, 0.31, 1.42), (3.86, 1.51, 2.32), beam, 0.022)
for i in range(31):
    box("Vertical board", (2.14 + 0.124 * i, -0.463, 1.44), (0.111, 0.096, 2.26), boards, 0.01)
for x in [1.18, 2.07, 3.8, 5.94, 6.84]:
    box("Pillar", (x, -0.622, 1.44), (0.145, 0.15, 2.46), beam, 0.014)
    box("Cuff", (x, -0.622, 0.423), (0.19, 0.19, 0.315), ebony)
for x in [2.95, 4.88]:
    box("Waiting room", (x, -0.54, 1.52), (1.43, 0.089, 1.29), glass, 0.012)
    for k in range(6):
        box("Lattice", (x - 0.72 + 0.288 * k, -0.606, 1.52), (0.046, 0.061, 1.32), beam, 0.003)
    for z in [0.88, 1.81, 2.15]:
        box("Lattice", (x, -0.615, z), (1.54, 0.069, 0.055), beam, 0.002)
for s in [-1, 1]:
    box("Eaves", (4, 0.2 + 0.78 * s, 2.91), (6.2, 1.91, 0.157), tiles, 0.046, rot=(-0.43 * s, 0, 0))
    for i in range(46):
        x = 0.944 + i * 0.136
        rod("Roof tile", (x, 0.22, 3.35), (x, 0.22 + s * 1.73, 2.57), 0.044, tiles)
rod("Ridgeline", (0.78, 0.22, 3.375), (7.22, 0.22, 3.375), 0.124, ebony)
for x in [1.54, 6.43]:
    rod("Cord", (x, -0.811, 2.74), (x, -0.811, 2.15), 0.022, beam)
    ball("Lantern", (x, -0.811, 2.03), (0.171, 0.171, 0.28), gold)
    light("Warm pool", (x, -1, 1.95), "ff972b", 41, 0.56)
for x in [3, 5]:
    light("Window light", (x, -0.82, 1.31), "ffb447", 37, 0.64)
box("Bench", (3.92, -0.71, 0.66), (2.79, 0.39, 0.15), boards)
for x in [2.81, 4.97]:
    box("Leg", (x, -0.69, 0.47), (0.13, 0.26, 0.42), beam)
grass = mat("Reeds", "173631")
for i in range(108):
    x = choice([-1, 1]) * rand(5.4, 8.53)
    y = rand(-9.6, -6)
    h = rand(0.62, 1.74)
    dx = rand(-0.68, 0.68)
    curve(
        "Reed",
        [(x + dx * (j / 10) ** 2, y, -0.96 + h * j / 10) for j in range(11)],
        0.038,
        grass,
        weights=[1 - i / 11 for i in range(11)],
    )
for i in range(49):
    x, y, z = rand(-8, 8), rand(-6.1, -1.9), rand(-0.28, 2.89)
    r = rand(0.019, 0.051)
    firefly = ball("Firefly", (x, y, z), r, gold, n=12)
    move(firefly, lambda t: (x + 0.54 * cos(t + i), y + 0.51 * sin(2 * t + i), z + 0.24 * sin(t + i)))
    animate(firefly, "scale", lambda t: (r * (0.17 + 0.83 * (0.5 + 0.5 * sin(t * 2 + i)) ** 2),) * 3)
