"""A miniature river, with a school of windblown maple leaves."""

from water import *

camera((0, -11, 21), (0, 0, 0), 16, blur=1.71)
ambient(tone("9bd6fa", "6a91b5"), tone(0.46, 0.22))
light("Forest opening", (-3, 2, 9), tone("ffe7b0", "7dd7ff"), tone(1080, 790), 4, (0, 0, 0))
light("Leaf rim", (4, 4, 6), "ffa026", tone(640, 600), 3, (4, 2, 1))
light("Spring", (-2, -3, 2), tone("64ffdf", "148ccd"), tone(74, 71), 1)
water = surface_waves(tone("095968", "093e56"), 0, 0.26, 1.15)
stone = [mat("River stone", s, 0.43, grain=26) for s in ["204953", "173444", "305867", "405559"]]
moss = mat("Moss", tone("829c43", "385e39"), 0.84, grain=44)
foam = mat("Froth", "87d8be", 0.34, 0.16, 0.18)
gleam = mat("Glitter", "ffcf73", 0.16, 0.6, 0.45)


def river(y):
    return y * 0.66 + 0.77 * sin(y * 0.67)


for j in range(113):
    y = rand(-7.2, 7.2)
    s = choice([-1, 1])
    x = river(y) + s * rand(5.4, 10)
    if abs(x) > 9.5:
        continue
    a = rand(0.56, 1.68)
    ball(
        "Slate",
        (x, y, -0.24),
        (a * 1.15, a, 0.6 * a),
        choice(stone),
        rot=(rand(-0.2, 0.2), -0.17, rand(-1, 1)),
        n=18,
    )
    if j % 4 == 0:
        for i in range(11):
            b = rand(0.08, 0.26)
            ball(
                "Moss cushion",
                (x + 0.15 * a + rand(-0.39, 0.39), y + rand(-0.3, 0.3), 0.53 * a - 0.19),
                (b, b, 0.65 * b),
                moss,
                n=14,
            )
for x, y, r in [(-2.46, 1.4, 1.02), (3, -0.62, 0.84), (2.36, -1.82, 0.38), (-3.73, 1.88, 0.43)]:
    ball("Wet boulder", (x, y, -0.15), (r * 1.13, r * 1.6, r), choice(stone), rot=(0, 0.14, -0.72), n=24)
    for j in range(3):
        pts = []
        for i in range(40):
            a = -0.9 + 3.6 * i / 39
            pts.append(
                (x + cos(a) * r * (1.40 + 0.11 * j) + 0.21 * sin(a), y + sin(a) * r * (1.48 + 0.15 * j), 0.043)
            )
        curve("Eddy", pts, 0.010, foam, weights=[sin(pi * i / 39) for i in range(40)])
bark = mat("Sapwood", "4a1c11")
leaves = [
    gradient("Crimson maple", [(0, "ac0e02"), (1, c)], 0, glow=0.1)
    for c in ["ff3c03", "ff8502", "ffbe04", "ed2609"]
]
vein = mat("Maple vein", "ffb532", 0.51, glow=0.085)


def maple(parent):
    root = group("Acer", parent=parent)
    m = choice(leaves)
    rod("Petiole", (-0.51, 0, 0), (0.08, 0, 0), 0.016, bark, root)
    for i in range(-3, 4):
        a = i * 0.66
        l = 1 - 0.068 * abs(i) ** 1.74

        def blade(u, v):
            w = (
                (v * 2 - 1)
                * (0.21 * 0.93 * sin(pi * (u**0.77)) + 0.046 * (1 - u) * sin(12 * pi * u) ** 2)
                * l**0.38
            )
            d = u * l
            return d * cos(a) - w * sin(a), d * sin(a) + w * cos(a), 0.13 * d * d + 0.21 * abs(w)

        grid("Blade", m, 24, 4, blade, parent=root)
        curve(
            "Vein",
            [blade(k / 12, 0.5) for k in range(13)],
            0.01,
            vein,
            root,
            weights=[1 - k / 14 for k in range(13)],
        )
    return root


branch = group("Canopy", (8, 2.16, 1.99))
turn(branch, lambda t: (0.035 * cos(t), 0.022 * sin(t * 2), 0.043 * sin(t)))
curve(
    "Twig",
    [(0, 0, 0), (-1.6, -0.46, 0), (-2.62, -0.24, 0.07), (-3.3, 0.31, 0.08), (-6, 0.37, 0)],
    0.079,
    bark,
    branch,
    weights=[1.45, 1.12, 0.76, 0.51, 0.1],
)
for j in range(18):
    x = rand(-6.26, -0.12)
    at = (x, rand(-0.2, 0.24) + (-0.33 if x > -3 else 0.34), 0)
    a = rand(-2.83, -0.32) if j % 3 else rand(0.2, 2.8)
    r = rand(0.73, 1.33)
    leaf = maple(branch)
    leaf.location = (x + 0.46 * r * cos(a), at[1] + 0.46 * r * sin(a), 0.035 * j)
    leaf.scale = (r, r, r)
    turn(leaf, lambda t: (0.3 * sin(2 * t + j), 0.2 * cos(t + j), a + 0.1 * sin(t + j)))
for i in range(64):
    u = rand(0, 1)
    x = rand(-3.94, 4.15) if i >= 5 else [-0.68, -0.18, 0.36, 1.03, -0.44][i]
    if i < 5:
        obj = maple(None)
        r = rand(0.51, 0.68)
        obj.scale = (r, r, r)
        turn(obj, lambda t: (0.058 * cos(t * 5 + i), 0.053 * sin(3 * t + i), t + i))
        u = [0.46, 0.73, 0.35, 0.92, 0.12][i]
    else:
        r = rand(0.022, 0.058)
        obj = ball("Foam", (0, 0, 0), (r * 0.68, r * 1.76, 0.024), gleam if i % 3 == 0 else foam, n=10)
        obj.rotation_euler.z = -0.5

    def flow(t):
        y = 6.65 - 13.3 * ((u + t / tau) % 1)
        return river(y) + x + 0.16 * sin(t * 2 + i), y, 0.092 if i < 5 else 0.04

    move(obj, flow, frames)

# Flatten some facets where the river has worn down the stones.
for matter in stone:
    data = units.get((matter, 18))
    if data:
        for p in data.vertices:
            x, y, z = p.co
            p.co.x *= 1 + 0.11 * sin(4 * y + x) + 0.07 * cos(z * 7)
            p.co.y *= 1 + 0.1 * sin(3 * x + 4 * z)
            p.co.z = min(0.85, z + 0.086 * sin(3 * x - 2 * y))
