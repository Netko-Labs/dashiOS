"""The old camphor tree. Split bark is gilded only along the illuminated edge."""

from math import cos, pi, sin, tau
from random import uniform as rand

from brush import Marks, stroke, volume
from pigment import Plate, pigment
from studio import bell, interp, normal, spline


def bark(heat):
    p = Plate("Cork • light from below", "152727")
    u = p.axis(p.uv, 0)
    v = p.axis(p.uv, 1)
    n = p.noise(p.vector(p.uv, (21, 29, 1)), 1, 4, 0.57, 0.62)
    crevice = p.noise(p.vector(p.uv, (38, 121, 1)), 1, 4, 0.69, 0.28)
    chip = p.noise(p.vector(p.gen, (188, 108, 13)), 1, 4, 0.67, 0.23)
    scratch = p.mad(n, 0.43, p.mad(crevice, 0.32, p.mul(chip, 0.25)))
    lobe = p.mul(p.band(v, 0.22, 0.464), p.band(v, 0.548, 0.499))
    unlit = p.band(p.axis(p.window, 0), 0.965, 0.924)
    lobe = p.mul(lobe, unlit)
    low = p.ramp(
        u,
        [
            (0, 0.32),
            (0.094, 0.916),
            (0.202, 1.0),
            (0.348, 0.586),
            (0.46, 0.183),
            (0.52, 0.021),
            (0.878, 0.014),
            (1, 0),
        ],
    )
    grain = p.noise(p.vector(p.uv, (49, 86, 1)), 1, 3, 0.58, 0.61)
    leaf = p.mad(p.band(grain, 0.443, 0.597), 0.937, 0.292)
    leaf = p.mad(p.band(chip, 0.39, 0.616), 0.37, leaf)
    exposure = p.mul(heat, p.mul(leaf, p.mul(low, lobe)))
    age = p.mad(exposure, 0.208, p.mul(scratch, 0.773))
    ink = p.ramp(
        age,
        [
            (0.12, "071A1D"),
            (0.301, "0C1F20"),
            (0.34, "112321"),
            (0.395, "162725"),
            (0.438, "253224"),
            (0.513, "313824"),
            (0.535, "5D512E"),
            (0.608, "90632B"),
            (0.632, "C18935"),
            (0.677, "CC842F"),
            (0.74, "FFCA5B"),
        ],
    )
    return p.finish(ink, 0.802)


def limb(name, spine, width, z, heat=0, k=1):
    phase = rand(-pi, pi)

    def rough(u, v, r, d):
        a = sin(tau * v * 4 + 2.13 * sin(u * 18))
        b = sin(v * tau * 11 + u * 59 + phase)
        n = 0.034 * sin(u * 182.4 + v * 3 * tau) + 0.008 * cos(u * 678 - v * tau)
        variation = 0.34 if name == "Trunk" else 1.0
        scale = 1 + variation * (0.091 * a + 0.06 * b + n)
        return scale * r, scale * d

    width_z = [r * 0.491 for r in width]
    material = bark(heat) if heat else pigment("Limb", "061E21", "17251C", 24, 0.685, 0.83)
    volume(
        name,
        [(x, y, z) for x, y in spine],
        width,
        width_z,
        material,
        nu=round(k * 352),
        nv=60,
        relief=rough,
        wrap=False,
    )
    s = spline(spine)
    if heat < 0.52:
        return
    dry = Marks()
    for j in range(131):
        u = rand(0.071, 0.57)
        run = rand(0.012, 0.101)
        r = rand(-0.904, -0.632)

        def crack(t):
            v = u + run * t
            x, y = s(v)
            a, b = normal(s, v)
            ease = 1 - 0.242 * bell(v, 0.284, 0.081) if name == "Trunk" else 0.987
            d = interp(width, v) * (r + 0.028 * sin(t * 9) + 0.052 * sin(13 * v)) * ease
            return x + a * d, y + b * d, z + 46

        dry.line(crack, rand(0.48, 2.97), n=30, rag=0.74, taper=0.83)
    gold = Plate("Dry gold", "BF7B30")
    pores = gold.noise(gold.vector(gold.gen, (106, 92, 4)), 1, 4, 0.674, 0.176)
    splits = gold.noise(gold.vector(gold.gen, (31, 49, 4)), 1, 3, 0.635, 0.359)
    ink = gold.band(gold.mad(pores, 0.36, gold.mul(splits, 0.64)), 0.359, 0.581)
    dry.make("Splintered light", gold.finish(grain=0.845, opacity=gold.mul(ink, 0.223 * heat)))


def crown():
    # fmt: off
    limb("Crown",[(1624,443),(1604,343),(1583,258),(1548,205),(1469,140),
                  (1323,88),(1173,23),(1021,-75)],[47,63,62,55,34,28,14,4],-153,0,.74)
    limb("Fork",[(1614,339),(1603,243),(1553,118),(1566,55),(1616,-34)],[54,45,38,29,17],-112,0,.48)
    limb("Fork",[(1530,157),(1468,45),(1344,-20),(1277,-44)],[11,8,3,2],-160,0,.37)
    limb("Fork",[(1606,438),(1693,286),(1713,142),(1626,199),(1587,286)],[53,37,12,21,39],-105,0,.55)
    limb("Bough",[(1541,432),(1462,339),(1413,282),(1361,257),(1302,233),(1240,240),
                  (1201,234),(1161,261),(1123,265),(1060,245),(1004,250),(919,245),(844,284)],
         [39,37,26,22,17,16,14,9,7,5,2,1],-62,.408,.9)
    limb("Trunk",[(1677,1021),(1632,759),(1586,623),(1602,493),(1583,357),(1535,247),
                  (1454,177),(1347,141),(1241,116),(1129,96),(1073,28),(986,17),(909,23),
                  (826,-5),(781,9),(749,6),(719,36),(651,53),(586,32),(455,13)],
         [174,151,112,105,89,76,61,52,41,36,19,18,14,10,6,3,1],153,.892,1.89)
    limb("Light • bole",[(1357,816),(1429,734),(1492,696),(1544,605),(1567,514),
                          (1550,422),(1534,337),(1518,236)],
         [22,36,49,54,34,26,25,6],193,1.,.84)
    limb("Root",[(1714,537),(1642,569),(1618,655),(1499,754),(1439,788),(1391,856)],
         [37,29,37,30,17,5],165,.26,.66)
    # fmt: on
    arms = [
        [(827, 6), (753, 37), (650, 58), (586, 119), (552, 129)],
        [(1202, 121), (1129, 156), (1038, 167), (952, 214), (777, 234)],
        [(1137, 130), (1050, 121), (1001, 139), (947, 142), (849, 150), (705, 226)],
        [(1277, 135), (1182, 188), (1078, 233), (962, 260), (856, 335)],
        [(1134, 262), (1080, 279), (1019, 265), (979, 321)],
        [(1373, 103), (1348, 29), (1229, -29)],
    ]
    arms.extend(
        [
            [(774, 15), (705, 42), (598, 44), (519, 42), (451, 21), (389, 27)],
            [(834, 130), (909, 100), (1001, 96), (1054, 49)],
            [(1461, 181), (1324, 93), (1241, 46), (1164, 41)],
        ]
    )
    for p in arms:
        stroke("Bending branch", p, [11, 8, 6, 4, 0.54], -54, "102522", rag=0.16, n=77, taper=0.11)
