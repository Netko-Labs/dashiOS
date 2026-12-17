"""Sculpt banks of cumulus as a continuous relief. The top-facing skin of a
branching density field carries the value of the light that reaches each fold."""

from math import cos, pi, sin, sqrt, tau
from random import randrange
from random import uniform as rand

import bpy
import numpy as np
from pigment import Plate
from studio import coords, mix, move, oscillate, put, scale


class Billow:
    def __init__(self, forms, step, glint):
        a, b, c, d = zip(*[(x - w * 1.65, y - h * 1.63, x + w * 1.65, y + h * 1.63) for x, y, w, h, _ in forms])
        self.left = min(a) - 12
        self.top = min(b) - 12
        self.step = step
        cols = int((max(c) - self.left + 20) / step)
        rows = int((max(d) - self.top + 20) / step)
        y, x = np.mgrid[:rows, :cols].astype(np.float32)
        self.x = x * step + self.left
        self.y = y * step + self.top
        self.z = np.full_like(x, -400.0)
        self.tone = np.zeros_like(x)
        self.foil = np.zeros_like(x)
        self.cover = np.zeros_like(x)
        self.rng = np.random.default_rng(randrange(0, 70000))
        self.dx = self.fold(x, y)
        self.dy = self.fold(x, y)
        for x, y, w, h, e in forms:
            if h >= 15:
                self.cover = np.maximum(self.cover, 1 - ((self.x - x) / w) ** 2 - ((self.y - y) / h) ** 2)
            self.grow(x, y, 0, w, h, min(84, sqrt(w * h) * 0.73), e, glint, 3)

    def fold(self, x, y):
        # Deflect the density sampling coordinates at several physical scales.
        n = np.zeros_like(x)
        for size, h in [(35, 3.47), (14, 1.671), (6, 1.07), (2, 0.59)]:
            u = x * (self.step / size)
            v = y * (self.step / size)
            ix, iy = u.astype(np.int32), v.astype(np.int32)
            u -= ix
            v -= iy
            u = u * u * (3 - 2 * u)
            v = v * v * (3 - 2 * v)
            q = self.rng.uniform(-0.64, 0.64, (iy[-1, -1] + 2, ix[-1, -1] + 2)).astype(np.float32)
            n += mix(mix(q[iy, ix], q[iy, ix + 1], u), mix(q[iy + 1, ix], q[iy + 1, ix + 1], u), v) * h
        return n

    def grow(self, x, y, z, w, h, d, e, g, level):
        # Macro masses set the shadow. Smaller overturning lobes catch grazing light.
        def span(a, b, origin):
            return slice(max(0, int((a - b - origin - 10) / self.step)), int((a + b - origin + 10) / self.step) + 1)

        box = (span(y, h, self.top), span(x, w, self.left))
        u = (self.x[box] - x + self.dx[box]) / w
        v = (self.y[box] - y + self.dy[box]) / h
        inside = 1 - u * u - v * v
        depth = z + d * np.sqrt(np.maximum(0, inside))
        mask = (inside > 0) & (depth > self.z[box])
        self.z[box][mask] = depth[mask]
        bright = -0.87 * u - 0.51 * v
        corona = np.clip((bright - 0.59) / 0.25, 0, 1)
        self.tone[box][mask] = (e + g * (0.623 * bright + 0.302 * corona))[mask]
        # The curved register of the light block catches the top of a curl, even in shadow.
        skimming = np.clip((bright - 0.201) * 2.65, 0, 1)
        self.foil[box][mask] = (skimming * np.clip(1.255 - inside * 1.974, 0, 1))[mask]
        if level == 0 or min(w, h) < 7:
            return
        n = 19 if level == 3 else 8
        phase = rand(0, tau)
        for j in range(n):
            angle = phase + (j + rand(-0.33, 0.33)) * tau / n
            r = rand(0.58, 0.919) if j % 3 else rand(0.135, 0.436)
            u, v = cos(angle) * r, sin(angle) * r
            s = rand(0.24, 0.46)
            dz = d * sqrt(1 - r * r)
            tone = e + g * (-0.595 * u - 0.53 * v + rand(-0.116, 0.125))
            self.grow(
                x + u * w,
                y + v * h,
                z + dz - s * d * 0.354,
                w * s,
                h * s * rand(0.81, 1.17),
                s * d,
                tone,
                g * 0.692,
                level - 1,
            )

    def mesh(self, name, at, material):
        # Keep the continuous exterior and its value field. Empty cells have no faces.
        valid = self.z > -300
        live = valid[:-1, :-1] & valid[1:, 1:] & valid[1:, :-1] & valid[:-1, 1:]
        index = np.cumsum(valid, dtype=np.int32).reshape(valid.shape) - 1
        quads = np.stack(
            [index[:-1, :-1][live], index[:-1, 1:][live], index[1:, 1:][live], index[1:, :-1][live]], axis=1
        )
        # Relax only edges with one face. This avoids a grid-shaped silhouette at 4K.
        borders = [
            quads[(~np.roll(live, j, i))[live]][:, corners]
            for i, j, corners in [(0, 1, (0, 1)), (1, -1, (1, 2)), (0, -1, (2, 3)), (1, 1, (3, 0))]
        ]
        edges = np.concatenate(borders)
        a, b = np.concatenate([edges, edges[:, ::-1]]).T
        count = np.bincount(a)
        occupied = count > 0
        border = np.where(occupied)[0]

        def contour(v):
            pts = v[valid]
            for _ in range(4):
                mid = np.bincount(a, weights=pts[b])[occupied] / count[occupied]
                pts[border] = 0.29 * pts[border] + 0.71 * mid
            return pts

        x = contour(self.x) - at[0]
        y = contour(self.y) - at[1]
        xyz = np.column_stack((x, y, self.z[valid] * 0.57))
        data = bpy.data.meshes.new(name)
        data.vertices.add(len(xyz))
        data.vertices.foreach_set("co", xyz.ravel())
        data.loops.add(quads.size)
        data.loops.foreach_set("vertex_index", quads.ravel())
        data.polygons.add(len(quads))
        data.polygons.foreach_set("loop_start", np.arange(len(quads), dtype=np.int32) * 4)
        data.update(calc_edges=True)
        self.registers(data, valid)
        return put(name, data, at, m=material)

    def registers(self, data, valid):
        """The colour impression, glancing light and partial overlap ride with the relief."""
        name = data.name
        light = data.attributes.new(name="Bokashi", type="FLOAT", domain="POINT")
        exposure = self.tone.copy()
        # Thin bands of light collect on the sunward lip of the relief.
        for reach, weight in ((1, 0.014), (3, 0.011), (8, 0.014), (17, 0.015)):
            beyond = np.roll(self.z, (reach, reach), (0, 1))
            slope = (self.z - beyond) / (self.step * reach)
            normal = np.tanh((slope - 0.461) * 1.072)
            exposure += weight * (normal + 0.25 * np.maximum(0, normal))
        # The key block keeps a crisp silhouette. Diffuse the colour on the relief
        # so the discretised boundary between two overlapping lobes leaves no steps.
        for i in range(2):
            for axis in (0, 1):
                a, b = np.roll(valid, 1, axis), np.roll(valid, -1, axis)
                left, right = np.roll(exposure, 1, axis), np.roll(exposure, -1, axis)
                exposure = (exposure * 2.6 + left * a + right * b) / (2.6 + a + b)
        if name == "Gate • shade":
            radius = np.hypot((self.x - 1170) / 313, (self.y - 591) / 177)
            exposure = 0.348 * exposure + 0.652 * np.minimum(0.419, 0.015 + radius * 0.329)
        light.data.foreach_set("value", exposure[valid])
        rim = data.attributes.new(name="Sunward edges", type="FLOAT", domain="POINT")
        outline = np.zeros_like(self.z)
        for reach, share in ((1, 0.39), (2, 0.263), (4, 0.194), (7, 0.152)):
            sun = np.roll(self.z, (reach, reach), (0, 1))
            fall = (self.z - sun) / (self.step * reach)
            outline += share * np.clip((fall - 0.936) / 1.32, 0, 1)
        rim.data.foreach_set("value", (outline * 0.649 + self.foil * 0.686)[valid])
        fade = data.attributes.new(name="Dissolve", type="FLOAT", domain="POINT")
        edge = np.clip((self.cover[valid] - 0.094) * 1.94, 0, 1)
        edge = edge * edge * (3 - 2 * edge)
        density = {"Last rays": 0.78, "Overhang": 0.33, "Gate • shade": 0.26, "Sunward rim": 0.33}.get(name, 0)
        if name == "Last rays":
            density *= np.clip(1 - (self.x[valid] - 1525) / 45, 0, 1)
            density *= np.clip((self.y[valid] - 340) / 49, 0, 1)
        elif name == "Gate • shade":
            density *= np.clip(1 - (self.x[valid] - 1361) / 380, 0.5, 1)
            density += np.clip((self.x[valid] - 1490) / 106, 0, 1) * 0.78
        if name == "High curls":
            top = np.where(self.x[valid] > 1180, 200, 353)
            density = 0.64 * np.clip((self.y[valid] - top) / 79, 0, 1)
        elif name == "Apricot shadows":
            density = 0.826 * np.clip((self.y[valid] - 675) / 80, 0, 1)
        elif name == "Folds of the gate":
            density = 0.787 * np.clip((self.y[valid] - 408) / 104, 0, 1)
        if name == "Overhang":
            density *= np.clip((self.y[valid] - 468) / 49, 0, 1)
        if name in {"High curls", "Last rays"}:
            # Keep the outer silhouette crisp against the blue sky.
            density *= np.clip((self.x[valid] - 935) / 73, 0, 1)
        # Keep the foreground opaque until the cabin has cleared the lip.
        if name in {"Sunward rim", "Overhang"}:
            density *= np.clip((1092 - self.x[valid]) / 89, 0, 1)
        coverage = 1 - density * (1 - edge)
        fade.data.foreach_set("value", np.where(coverage > 0.97, 1.15, coverage).astype(np.float32))


def cumulus(name, stops, grain=0.25):
    p = Plate(name, stops[0][1])
    n = p.node("Attribute", attribute_name="Bokashi").outputs["Fac"]
    dry = p.noise(p.vector(p.gen, (200, 81, 4)), 1.0, 4, 0.72, 0.23)
    # Broken ridges in the high lights. The tooth of the paper shows through the ink.
    rough = p.noise(p.vector(p.gen, (461, 291, 18)), 1, 3, 0.68, 0.19)
    bite = p.mad(p.plus(rough, -0.5), 0.418, dry)
    value = p.mad(p.plus(bite, -0.5), 0.067, n)
    rim = p.node("Attribute", attribute_name="Sunward edges").outputs["Fac"]
    light = p.band(p.mad(p.plus(bite, -0.5), 0.56, rim), 0.418, 0.691)
    contrast = p.mul(light, p.mad(p.band(n, 0.293, 0.712), 0.193, 0.017))
    pigment = p.ramp(p.plus(value, contrast), stops)
    cover = p.node("Attribute", attribute_name="Dissolve").outputs["Fac"]
    return p.finish(pigment, grain, p.band(p.mad(p.plus(bite, -0.5), 0.361, cover), 0.143, 0.866))


def bank(name, forms, z, m, glint=0.22, step=1.54, travel=(3, 2, 1)):
    x, y = forms[0][:2]
    cloud = Billow(forms, step, glint).mesh(name, (x, y, z), m)
    a, b, f = travel
    phase = rand(-pi, pi)
    # The low banks roll slowly. Height and width vary in opposition.
    move(cloud, lambda t: (x + a * sin(t * f + phase), y + b * sin(t + phase * 2), z), 180)
    scale(
        cloud,
        lambda t: (
            1 - min(0.004, 0.00094 * a) * cos(t + phase),
            1 + min(0.023, 0.007 * b) * sin(t + phase),
            1 + 0.05 * sin(2 * t),
        ),
        180,
    )
    if a > 2:
        # Wind arrives first at the high left lip. Delay the denser centre.
        xyz = coords(cloud)
        u, v, d = xyz.T
        weight = np.clip(1 - d / 97, 0.22, 1)
        phase = 0.021 * u + 0.009 * v + 0.038 * d
        disp = np.column_stack((0.59 * np.cos(0.016 * v), -1.08 + 0.3 * np.sin(0.02 * u), np.sin(0.038 * v)))
        oscillate(cloud, "Lift", disp * (weight * 0.39 * a)[:, None], phase, 2)
    return cloud


def sunset():
    sun = cumulus(
        "Sun on water vapour",
        [
            (0, "6D589A"),
            (0.21, "9377AE"),
            (0.38, "B88BB5"),
            (0.462, "D793AA"),
            (0.519, "EBA3A9"),
            (0.586, "FBA092"),
            (0.619, "FFB595"),
            (0.698, "FFC999"),
            (0.738, "FFCA9B"),
            (0.759, "FFD5AF"),
            (0.847, "FFE5BC"),
            (0.89, "FFF0CB"),
            (0.986, "FFF6DB"),
        ],
        0.191,
    )
    border = cumulus(
        "Stratum • mauve",
        [
            (0, "725F9F"),
            (0.12, "8770AC"),
            (0.258, "A17BAE"),
            (0.325, "BB83AD"),
            (0.368, "E48FA4"),
            (0.435, "FCA194"),
            (0.515, "FFAE89"),
            (0.64, "FFC89A"),
            (0.82, "FFE2B5"),
            (0.95, "FFF4D2"),
        ],
        0.20,
    )
    blue = cumulus(
        "Hollow • cool reflected light",
        [
            (0, "54428B"),
            (0.08, "64599C"),
            (0.178, "8274B3"),
            (0.27, "9076AE"),
            (0.392, "AE80AD"),
            (0.48, "D58BA6"),
            (0.59, "FFA084"),
            (0.692, "F8AA94"),
            (0.84, "FFDBAC"),
        ],
        0.241,
    )
    return sun, border, blue
