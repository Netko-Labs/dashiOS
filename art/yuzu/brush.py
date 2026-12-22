"""Tapered brush marks on a sculpted surface. One mesh per ink and moving part."""

from functools import lru_cache
from math import cos, pi, sin, tau
from random import uniform as rand

from pigment import ink
from studio import grid, interp, mesh, normal, spline


class Marks:
    def __init__(self):
        self.v = []
        self.f = []
        self.uv = []

    def make(self, name, m, parent=None, at=(0, 0, 0)):
        if not self.f:
            return None
        if isinstance(m, (str, tuple)):
            m = ink(m)
        return mesh(name, self.v, self.f, m, at, parent, self.uv)

    def strip(self, n, fn):
        start = len(self.v)
        for i in range(n + 1):
            u = i / n
            for j in [0, 1]:
                self.v.append(fn(u, j))
                self.uv.append((u, j))
            if i:
                q = start + 2 * i
                self.f.append((q - 2, q, q + 1, q - 1))

    def line(self, p, width, z=0, n=None, taper=0.65, rag=0.1):
        """A pressure stroke. The path can supply its own depth per point."""
        n = n or 6 * (len(p) - 1)
        path = p if callable(p) else spline(p)
        profile = width if isinstance(width, (float, int)) else None
        start = len(self.v)
        for i in range(n + 1):
            t = i / n
            a = path(t)
            x, y = a[:2]
            h = a[2] if len(a) > 2 else z
            dx, dy = normal(path, t)
            w = profile if profile is not None else interp(width, t)
            if taper:
                w *= max(0.005, sin(pi * t)) ** taper
            offset = w * rand(-rag, rag) * 0.4 if rag else 0
            w *= 0.5 * (1 + rand(-rag, rag)) if rag else 0.5
            for j, r in enumerate((offset - w, offset + w)):
                self.v.append((x + dx * r, y + dy * r, h))
                self.uv.append((t, j))
            if i:
                q = start + 2 * i
                self.f.append((q - 2, q, q + 1, q - 1))

    def dot(self, x, y, z, r, h=None, angle=0, n=8, rough=0.13):
        start = len(self.v)
        a, b = cos(angle), sin(angle)
        for i, (u, v) in enumerate(circle(n)):
            e = 1 + rand(-rough, rough)
            dx, dy = r * u * e, (h if h is not None else r) * v * e
            self.v.append((x + dx * a - dy * b, y + dx * b + dy * a, z))
            self.uv.append((0.5 + 0.5 * u, 0.5 + 0.5 * v))
        self.f.append(tuple(range(start, start + n)))

    def patch(self, points, z):
        k = len(self.v)
        self.v.extend([(*p, z) if len(p) == 2 else p for p in points])
        self.f.append(tuple(range(k, len(self.v))))
        self.uv.extend([(0.0, 0.0)] * len(points))


@lru_cache(None)
def circle(n):
    return [(cos(tau * i / n), sin(tau * i / n)) for i in range(n)]


def stroke(name, points, w, z, m, parent=None, n=None, taper=0.65, rag=0.1):
    s = Marks()
    s.line(points, w, z, n, taper, rag)
    return s.make(name, m, parent)


def oval(name, x, y, z, r, h, m, parent=None, angle=0, n=48, rough=0):
    a = Marks()
    a.dot(x, y, z, r, h, angle, n, rough)
    return a.make(name, m, parent)


def volume(name, path, span, depth, m, parent=None, nu=100, nv=48, relief=None, wrap=True):
    """Loft an organic volume along a spline. Coordinates describe the spine and each cross section."""
    path = spline(path)

    def cross(u, v):
        x, y, z = path(u)
        a, b = normal(path, u)
        r = cos(tau * v) * max(0.06, span(u) if callable(span) else interp(span, u))
        d = sin(tau * v) * max(0.06, depth(u) if callable(depth) else interp(depth, u))
        if relief:
            r, d = relief(u, v, r, d)
        return (x + r * a, y + r * b, z + d)

    return grid(name, nu, nv, cross, m, parent=parent, wrap=wrap)
