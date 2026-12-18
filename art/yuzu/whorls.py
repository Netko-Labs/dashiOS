"""Whorls of broken pigment in the still water at the left of Maple Current."""

from math import cos, sin, tau
from random import uniform as rand

from brush import Marks
from pigment import Plate
from studio import normal, spline


def curl(a, x, y, r, q, theta, z, thick):
    c, s = cos(theta), sin(theta)
    start = rand(0, tau)
    count = rand(1.07, 2.31)
    stretch = rand(0.56, 1)

    def ring(t):
        w = r * (0.59 + 0.41 * t)
        b = 2.7 * t + start
        u = start + count * tau * t
        dx = (cos(u) + 0.09 * sin(b * 2)) * w
        dy = (sin(u) + 0.11 * cos(3 * b)) * q * w
        return x + dx * c - dy * s, y + dx * s + dy * c, z

    a.line(ring, [0.3, 0.5, thick * 0.61, thick * stretch, 0.41], n=129, rag=0.35, taper=0.75)


def shallows():
    # fmt: off
    upper=[[(224,-31),(337,36),(376,83),(463,113),(563,156),(708,205),(881,211)],
           [(613,-53),(596,22),(647,53),(652,77),(761,99),(810,140),(986,186)],
           [(617,-40),(638,26),(722,64),(810,101),(985,134),(1091,122)]]
    lower=[[(916,364),(765,464),(554,511),(361,593),(392,701),(310,743),(64,780),(-72,868)],
           [(807,435),(801,478),(707,509),(658,539),(474,579),(453,674),(337,722),(21,780)],
           [(896,513),(746,563),(623,595),(533,673),(408,732),(198,767),(100,932),(46,1027)]]
    deep=[[(790,662),(721,695),(683,759),(522,795),(379,810),(318,881),(286,928),(192,977)],
          [(626,751),(402,798),(339,853),(299,899),(219,915),(132,1009)],
          [(490,816),(428,851),(418,909),(377,960)]]
    # fmt: on
    for i, (paths, z, dye) in enumerate([(upper, -349, "547261"), (lower, -303, "527B67"), (deep, -185, "8CBB96")]):
        a = Marks()
        for path in paths:
            mid = spline(path)
            for j in range(27):
                b = rand(0, 0.74)
                d = rand(0.1, 0.4)
                r = rand(-29, 32)

                def flow(t):
                    u = b + t * d
                    x, y = mid(u)
                    dx, dy = normal(mid, u)
                    f = r * (1 + 0.17 * sin(12 * u + 0.6 * r)) + 0.62 * sin(80 * u) + 0.33 * cos(350 * u)
                    return x + dx * f, y + dy * f, z

                w = rand(0.42, 2.28) if j % 6 else rand(3.6, 8.7)
                a.line(flow, min(w, d * 28), n=80, rag=0.167, taper=0.96)
        p = Plate("Thin wash", dye)
        n = p.noise(p.vector(p.gen, (34, 21, 5)), 1, 3, 0.64, 0.38)
        a.make("Broken ribbons", p.finish(grain=0.8, opacity=p.mul(n, 0.226 if i != 2 else 0.35)))
    ghosts = Marks()
    for x, y, r in [
        (567, 871, 57),
        (668, 619, 64),
        (828, 782, 49),
        (842, 562, 39),
        (701, 880, 65),
        (1233, 629, 36),
        (960, 619, 47),
    ]:
        for j in range(4):
            curl(ghosts, x, y, r * rand(0.45, 1.11), rand(0.37, 0.52), rand(-0.42, 0.06), 1, rand(0.94, 2.05))
    ghosts.make("Sunken gold", Plate("Thin mica", "E4D4A2").finish(grain=0.72, opacity=0.207))
