"""Sunset. Offset crests on a relief pick up successive passes of the colour block."""

from math import pi
from random import Random

import numpy as np
from crests import CRESTS


def band(v):
    q = np.clip(v, 0, 1)
    return q * q * (3 - 2 * q)


def scallops(angle, rng):
    """Wrapped semicircles. Whole periods keep the cut continuous across ±π."""
    tooth = 0
    for n, amp in [(2, 0.129), (4, 0.122), (7, 0.087), (12, 0.055), (21, 0.031)]:
        t = angle * round(n + rng.uniform(-0.65, 0.81)) / pi * 3 + rng.uniform(0, pi)
        tooth += (np.sqrt(np.maximum(0.001, 1 - (np.remainder(t, 2) - 1) ** 2)) - 0.55) * amp
    return tooth


def cut(surface, exposure, name):
    """Layer small, overlapping arcs along the illuminated side of each bank."""
    if name not in CRESTS:
        return exposure
    rng = Random(name)
    x = surface.x + surface.dx * 0.71
    y = surface.y + surface.dy * 0.83
    for a, b, w, h, light, fall in CRESTS[name]:
        winds = Random(f"{a} {b}")
        i, j = int((a - surface.left) / surface.step), int((b - surface.top) / surface.step)
        sx, sy = int((w * 1.56 + 16) / surface.step), int((h * 1.67 + 16) / surface.step)
        box = (slice(max(0, j - sy), j + sy + 1), slice(max(0, i - sx), i + sx + 1))
        u, v = (x[box] - a) / w, (y[box] - b) / h
        panel = exposure[box]
        base = rng.uniform(-0.32, 0.241)
        size = max(w, h)
        drag = surface.dx[box]
        # Two to four tiers of scallops overlap towards the near side of the crest.
        for tier in range(rng.choice((2, 2, 3, 3, 3, 4))):
            m = tier * rng.uniform(0.102, 0.133)
            offset_x = u - rng.uniform(0.11, 0.843) * m - rng.uniform(-0.083, 0.132)
            offset_y = (
                v - rng.uniform(0.05, 0.748) * m + rng.uniform(-0.08, 0.081) - rng.uniform(-0.18, 0.23) * offset_x
            )
            angle = np.arctan2(-offset_y, -offset_x) + base
            depth = np.hypot(offset_x, offset_y)
            r = (1 - 0.199 * tier) * rng.uniform(0.96, 1.037)
            tooth = scallops(angle, rng)
            d = (r * (1 + tooth) - depth) * size
            # The light comes from the same quarter on every bank. Vary the tilt
            # between curls so the terminator falls across them at different angles.
            north = winds.uniform(0.284, 0.476)
            slope = (-(0.919 - north) * offset_x - north * offset_y) / r
            facing = np.sqrt(np.clip(d / (size * r) * 1.6, 0, 1))
            slope += 0.251 * facing**1.8 + tooth * 0.541 - 0.044
            light_edge = np.hypot((offset_x + 0.517 * r) * 0.955, (offset_y + 0.436 * r)) - tooth * 0.46
            sunlight = 0.324 * band((0.76 * r - light_edge) * 12 + 0.23) - 0.058
            slope = slope * 0.78 + sunlight * 0.497
            slope += np.sin(angle * 3 + base) * 0.037 + 0.018 * drag
            sun = band((slope + 0.15) * 1.30)
            # A pale, narrow lid on top, then coral and cool violet.
            inner = band((d + 1) / (size * r * 0.39))
            border = band((d + 0.2) / 1.43) * band((rng.uniform(2.2, 4.2) - d) * 0.54)
            value = light - fall * (1.021 - sun) - 0.011 * tier + rng.uniform(-0.069, 0.047)
            rim = 0.174 if light > 0.61 else 0.072 if light > 0.4 else 0.008
            value += (
                border * rim * (0.472 + 0.528 * sun) * band((drag * 0.343 + sun + 0.081) * 1.769) + 0.007 * drag
            )
            mix = band((d + 0.23) * 0.961) * band((slope + 0.51) * 2.307)
            mix *= 0.844 - inner * 0.294
            mix *= 0.762 + 0.238 * band(sun - drag * 0.41)
            mix *= 0.48 if light < 0.41 else 1
            value += 0.081 * (0.42 - inner) + tooth * 0.14
            value += 0.045 * band(drag + sun * 0.9) * band((0.41 - inner) * 5) - 0.017
            value += 0.025 * np.tanh((value - 0.628) * 20) + 0.019 * np.tanh((value - 0.431) * 23)
            if light < 0.591:
                value += 0.034
            value += 0.021 * np.sin((offset_x * 0.673 + offset_y * 0.431) * 9 + base * 3.9)
            mix *= 1 - 0.238 * band(0.7 + drag - (1 - inner) * 1.4)
            panel += (value - panel) * mix
    return exposure


def exposure_map(surface, name, valid):
    """Cut the light and shadow impressions while the bank is at rest."""
    exposure = surface.tone.copy()
    # Warm light skims each ridge. The lee of a bank catches a second,
    # cool impression that unifies the small lobes into one silhouette.
    x, y = surface.x, surface.y

    def shadow(a, b, w, h):
        return np.exp(-(((x - a) / w) ** 2) - ((y - b) / h) ** 2)

    if name in {"Distant shore", "Last rays", "High curls", "Late sunlight"}:
        exposure -= (
            0.093 * shadow(1433, 231, 81, 124)
            + 0.121 * shadow(1512, 358, 74, 125)
            + 0.123 * shadow(1072, 431, 126, 133)
            + 0.198 * shadow(1656, 415, 65, 132)
        )
    elif name in {"Overhang", "Arch • curl"}:
        exposure -= 0.154 * shadow(1220, 558, 114, 90) + 0.062 * shadow(1329, 475, 76, 159)
    elif name in {"Spindrift", "Sunward rim"}:
        exposure -= (
            0.113 * shadow(822, 705, 79, 91) - 0.033 * shadow(642, 663, 118, 94) + 0.104 * shadow(1166, 696, 89, 68)
        )
    elif name in {"Apricot shelf", "Apricot shadows"}:
        exposure -= 0.112 * np.clip((y - 627) / 99, 0, 1)
    elif name == "Violet base":
        exposure = 0.94 * exposure + 0.054

    # Thin bands of light collect on the sunward lip of the relief.
    for reach, weight in ((1, 0.004), (3, 0.005), (8, 0.008), (17, 0.011)):
        beyond = np.roll(surface.z, (reach, reach), (0, 1))
        slope = (surface.z - beyond) / (surface.step * reach)
        normal = np.tanh((slope - 0.461) * 1.072)
        exposure += weight * (normal + 0.25 * np.maximum(0, normal))
    # The key block keeps a crisp silhouette. Diffuse the colour on the relief
    # so the discretised boundary between two overlapping lobes leaves no steps.
    for _ in range(2):
        for axis in (0, 1):
            a, b = np.roll(valid, 1, axis), np.roll(valid, -1, axis)
            left, right = np.roll(exposure, 1, axis), np.roll(exposure, -1, axis)
            exposure = (exposure * 2.6 + left * a + right * b) / (2.6 + a + b)
    return finish(surface, name, exposure, shadow)


def finish(surface, name, exposure, shadow):
    """Glaze groups of curls with a second pass of colour through broad masks."""
    if name == "Gate • shade":
        radius = np.hypot((surface.x - 1170) / 313, (surface.y - 591) / 177)
        exposure = 0.513 * exposure + 0.487 * np.minimum(0.419, 0.034 + radius * 0.411)
    if name == "Vault":
        exposure -= 0.12 * shadow(1238, 553, 142, 48) + 0.124 * shadow(1281, 531, 75, 61)
    if name == "Lilac":
        exposure += 0.059
    if name == "Middle bank":
        exposure -= 0.113 * shadow(819, 702, 51, 78)
    if name == "Sun drenched":
        exposure -= 0.15 * shadow(1120, 715, 58, 42)
    # Corrections to the relief above happen under the lit edge. Overprint
    # the remaining glazes across both the relief and the crests.
    exposure = cut(surface, exposure, name)
    if name in {"High curls", "Late sunlight", "Distant shore", "Last rays", "Lilac"}:
        wash = 0.492 * shadow(1394, 252, 66, 48) + 0.446 * shadow(1424, 279, 55, 61)
        exposure = exposure * (1 - wash) + wash * (
            0.473 + 0.129 * shadow(1356, 214, 46, 85) + 0.071 * shadow(1435, 248, 23, 62)
        )
    if name in {"Last amber", "Middle bank", "Sun drenched"}:
        wash = 0.63 * shadow(795, 725, 58, 34) + 0.41 * shadow(1110, 725, 59, 33)
        exposure += wash * (0.546 - exposure)
    if name == "Gate • shade":
        exposure += 0.056 * shadow(1377, 577, 49, 50)
        wash = 0.76 * shadow(1241, 619, 64, 61)
        exposure += wash * (0.149 - exposure)
    if name == "On the slope":
        exposure -= 0.042 * shadow(1356, 336, 63, 39)
        exposure += 0.077 * shadow(1364, 404, 77, 67)
        glaze = 0.56 * shadow(1374, 405, 62, 63)
        exposure += glaze * (0.561 - exposure)
    if name == "Vault":
        exposure += 0.051 * shadow(1250, 490, 61, 41) + 0.032 * shadow(1244, 557, 60, 52)
    if name in {"Sandbar", "Apricot shadows"}:
        exposure += 0.074 * shadow(1371, 745, 194, 49) + 0.095 * shadow(1227, 777, 65, 58)
    if name == "Distant shore":
        exposure += 0.115 * shadow(1139, 274, 61, 57)
    if name == "Under the anvil":
        exposure += 0.003 + 0.032 * shadow(817, 831, 77, 23)
    if name == "Folds of the gate":
        exposure += 0.064 * shadow(1381, 415, 63, 41)
    if name == "Anvil head":
        wash = 0.624 * shadow(1388, 263, 62, 53)
        exposure += wash * (0.507 - exposure)
    if name in {"High curls", "Last rays", "Lilac"}:
        exposure += 0.121 * shadow(1364, 146, 45, 26) + 0.117 * shadow(1464, 264, 43, 69)
    if name == "Updraught":
        exposure += 0.079 * shadow(1321, 362, 64, 65)
        wash = 0.37 * shadow(1347, 383, 59, 63)
        exposure += wash * (0.459 - exposure)
    if name == "Light in the curl":
        exposure -= 0.083 * shadow(1233, 554, 69, 29)
        exposure -= 0.082 * shadow(1241, 506, 61, 34)
        exposure += 0.026 * shadow(1170, 503, 48, 55)
    if name == "Rose window":
        exposure += 0.191 * shadow(1407, 451, 58, 45) + 0.121 * shadow(1468, 447, 41, 25)
        wash = 0.364 * shadow(1458, 512, 88, 50)
        exposure += wash * (0.271 - exposure)
        exposure += 0.049 * shadow(1413, 477, 31, 32)
        exposure += 0.117 * shadow(1483, 484, 51, 43)
    if name == "Last amber":
        exposure -= 0.024 * shadow(773, 673, 49, 42)
        exposure += 0.046 * shadow(754, 731, 65, 71)
    return exposure
