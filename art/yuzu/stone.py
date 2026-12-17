"""Splintered shale with a seamed crown and a wet, dark face."""

import itertools
from math import hypot
from random import uniform as rand

from brush import Marks, stroke
from pigment import Plate
from studio import mesh, mix


def shale():
    p = Plate("Shale • overprint", "19323F")
    broad = p.noise(p.vector(p.gen, (5, 6, 4)), 1, 3, 0.48, 0.38)
    vein = p.noise(p.vector(p.gen, (14, 14, 5)), 1, 5, 0.69, 0.29)
    dry = p.noise(p.vector(p.gen, (73, 45, 8)), 1, 3, 0.66, 0.55)
    tone = p.mad(broad, 0.38, p.mad(vein, 0.45, p.mul(dry, 0.17)))
    ink = p.ramp(
        tone,
        [
            (0.20, "081F2E"),
            (0.416, "152A37"),
            (0.435, "193141"),
            (0.561, "1A3041"),
            (0.585, "263C47"),
            (0.665, "2E4046"),
            (0.68, "566063"),
            (0.72, "746F63"),
        ],
    )
    salt = p.mad(dry, 0.54, p.mul(vein, 0.46))
    dots = p.ramp(salt, [(0.54, 0), (0.631, 0), (0.663, 0.26), (0.70, 0.79)])
    return p.finish(p.blend(dots, ink, "C2A98E"), 0.823)


def edge(points, step=4, rag=1):
    out = []
    for (a, b), (c, d) in itertools.pairwise(points):
        count = max(1, round(hypot(d - b, c - a) / step))
        for i in range(count):
            out.append((mix(a, c, i / count) + rand(-rag, rag), mix(b, d, i / count) + rand(-rag, rag)))
    return out + [points[-1]]


def rock(outline, z, facets, splits):
    pts = edge(outline + outline[:1], 5, 1.27)[:-1]
    x = sum(x for x, y in outline) / len(outline)
    y = sum(y for x, y in outline) / len(outline)
    # Three rings meet in the heart of the stone, leaving a vertical wall
    # below its crest for the water to break against.
    n = len(pts)
    wall = [(a, b, z - 29) for a, b in pts] + [(a, b, z + rand(1, 6)) for a, b in pts]
    wall.extend((mix(a, x, 0.32), mix(b, y, 0.32), z + rand(9, 13)) for a, b in pts)
    faces = [(i + k, (i + 1) % n + k, (i + 1) % n + k + n, i + n + k) for i in range(n) for k in (0, n)]
    faces.append(tuple(range(n * 2, n * 3)))
    mesh("Slate ledge", wall, faces, shale(), shade=False)
    stroke("Cut edge", pts, 1.82, z + 14, "102732", n=n + 1, rag=0.46, taper=0.05)
    light = Marks()
    for i, facet in enumerate(facets):
        patch = edge(facet + facet[:1], 4, 2.04)[:-1]
        light.patch(patch, z + 15 + i * 0.21)
    p = Plate("Slate • dry edge", "586466")
    w = p.noise(p.vector(p.gen, (19, 7, 1)), 1.0, 4, 0.68, 0.28)
    dry = p.noise(p.vector(p.gen, (83, 48, 2)), 1.0, 3, 0.73)
    face = p.ramp(
        p.mad(w, 0.62, p.mul(dry, 0.38)),
        [(0.24, "213741"), (0.378, "374C54"), (0.408, "52626A"), (0.62, "616B67"), (0.732, "847D6F")],
    )
    light.make("Crown", p.finish(face, 0.79))
    seam = Marks()
    lining = Marks()
    for i, crack in enumerate(splits):
        seam.line(edge(crack, 3, 1.8), rand(2.4, 5.8), z + 20, rag=0.68)
        lining.line(
            edge([(x + rand(0.5, 2), y + rand(0.6, 1.85)) for x, y in crack], 2, 0.84),
            rand(0.6, 1.4),
            z + 20.5,
            rag=0.48,
        )
    seam.make("Fault", "0F2636")
    lining.make("Fleck of quartz", "887D6A")
