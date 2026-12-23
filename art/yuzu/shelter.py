"""A timber frame. Rear boards, pegged braces and a bench in the lamp's light."""

from functools import lru_cache
from math import cos, pi, sin, tau
from random import choice
from random import uniform as rand

from brush import Marks, oval, stroke
from glow import aura
from kawara import roof
from pigment import Plate, ink, wash
from studio import flat, grid, mesh, mix


@lru_cache(None)
def lumber(a, b, across=False):
    p = Plate("Cedar • heartwood", a)
    r = (8, 128, 7) if across else (56, 3.3, 6)
    strands = p.noise(p.vector(p.gen, r), 1, 4, 0.64, 0.227)
    knots = p.noise(p.vector(p.gen, (28, 30, 1)), 1.0, 4, 0.67, 0.477)
    bands = p.mad(strands, 0.73, p.mul(knots, 0.27))
    dry = p.ramp(bands, [(0.16, 0), (0.37, 0.12), (0.417, 0.21), (0.57, 0.55), (0.61, 0.84), (0.78, 1)])
    return p.finish(p.blend(dry, a, b), 0.74)


def post(x, y, y1, z, r, lit, warm, cool):
    # Chamfered squared posts. The face turned toward the light catches the gold.
    a = x + 0.1
    b = x + r
    edge = x + r * 0.42
    front = [(a, y, z), (edge, y, z + 6), (b, y, z)]
    vertices = front + [(u, y1, v) for u, _, v in front]
    o = mesh("Cedar upright", vertices, [(0, 1, 4, 3), (1, 2, 5, 4)], lumber(*lit), shade=False)
    o.data.materials.append(lumber(*cool))
    o.data.polygons[1].material_index = 1
    stroke(
        "Lamplight",
        [(edge, y), (edge + 0.36, (y + y1) / 2), (edge, y1)],
        1.04,
        z + 7,
        warm,
        taper=0.1,
        n=52,
        rag=0.33,
    )
    stroke("Jamb", [(b, y), (b, y1)], 1.28, z + 1, "251E17", taper=0.08, n=44, rag=0.24)


def timber(name, path, z, face, edge=None, width=0.9):
    m = lumber(*face, True) if isinstance(face, tuple) else ink(face) if isinstance(face, str) else face
    flat(name, path, z, m)
    if edge:
        lines = Marks()
        for a, b in zip(path, path[1:] + path[:1]):
            lines.line([a, b], width, z + 0.77, taper=0.07, rag=0.226)
        lines.make("Joint", edge)


def board_wall():
    a, b = 1282, 1502
    z = -241
    timber("Back wall", [(1264, 528), (1503, 501), (1552, 526), (1554, 724), (1268, 729)], z - 8, "1E2318")
    warm = ["AD7132", "B77C38", "CA8A40", "B2783A", "AE702C", "BD8549"]
    shadow = ["302B1A", "2C2C1F", "4C391F", "353421"]
    for i in range(13):
        u = i / 13
        x = mix(a, b, u)
        y = 554 - 22 * u
        w = (b - a) / 13 - 0.44
        lit = choice(warm) if i < 9 else "805431"
        p = Plate("Wall board", lit)
        fade = p.wash(
            [(0, "54422C"), (0.266, choice(shadow)), (0.37, "534124"), (0.72, lit), (0.762, lit), (1, "292615")],
            1,
            (1.33, 0.09, 1),
            12,
            0.154,
        )
        n = p.noise(p.vector(p.gen, (9.3, 2.1, 1)), 1, 4, 0.68, 0.38)
        face = p.blend(p.band(n, 0.45, 0.75), fade, "352E1D")
        timber("Siding", [(x, y), (x + w, y - 2), (x + w, 717), (x, 717)], z, p.finish(face, 0.63), "302313", 0.65)
    marks = Marks()
    for i in range(162):
        x = rand(a, b)
        y = rand(557, 687)
        marks.line([(x, y), (x + rand(-1, 1), y + 11), (x, y + rand(17, 30))], rand(0.26, 1), z + 1.59, rag=0.4)
    marks.make("Splinters", "6D4F27")
    for i in range(4):
        x = 1493 + i * 14
        timber(
            "Return",
            [(x, 521 + i * 4), (x + 13, 525 + i * 4), (x + 13, 724), (x, 724)],
            z + 3,
            lumber("1C281C", "3D331F"),
            "15211A",
        )
    timber(
        "Return rail", [(1492, 605), (1553, 614), (1553, 627), (1492, 616)], z + 6, ("312C20", "705429"), "191F18"
    )
    timber("Sill", [(1274, 706), (1511, 701), (1519, 719), (1274, 721)], z + 3, ("2D281B", "6B5227"), "211E13")
    timber("Girt", [(1276, 614), (1500, 604), (1497, 615), (1276, 622)], z + 4, ("342D21", "886532"), "272516")
    timber(
        "Wall plate", [(1244, 544), (1494, 515), (1532, 532), (1274, 567)], z + 5, ("623F20", "C98539"), "4A2F19"
    )
    for x, y in [(1319, 553), (1383, 550), (1455, 538)]:
        post(x, y, 677, z + 8, 9, ("5C4324", "9D753E"), "A0743B", ("3F3323", "624728"))
    post(1480, 504, 724, -200, 14, ("866335", "C28C47"), "B07D42", ("38321E", "675026"))
    post(1271, 528, 721, -182, 14, ("B57733", "F8AA53"), "EDAB49", ("654219", "BD7C35"))


def platform():
    timber(
        "Base",
        [(1098, 749), (1267, 711), (1520, 711), (1518, 781)],
        -155,
        wash(
            "Threshold",
            [(0, "916532"), (0.245, "E2A750"), (0.401, "FCC766"), (0.588, "AA7539"), (1, "394023")],
            jitter=0.13,
        ),
    )
    timber(
        "Shadow under the bench",
        [(1287, 722), (1318, 710), (1443, 707), (1458, 718), (1418, 730), (1339, 727)],
        -152,
        "7C5629",
    )
    for x in (1298, 1404):
        post(x + 14, 685, 721, -142, 12, ("524321", "947137"), "7B5D31", ("212719", "64451C"))
        post(x, 686, 726, -99, 12, ("D5923F", "FFD571"), "FFCC77", ("86551E", "BD7C35"))
        timber("Dovetail", [(x - 2, 688), (x + 14, 688), (x + 12, 699), (x + 2, 699)], -94, ("8C5828", "D28A41"))
    timber("Bench seat", [(1283, 682), (1308, 676), (1443, 677), (1427, 683)], -85, "FFD47C", "985B21")
    timber("Seat rail", [(1283, 682), (1428, 683), (1428, 693), (1283, 690)], -83, ("D58940", "FFB851"), "935D23")
    stroke("Seat arris", [(1284, 682), (1427, 683)], 1.06, -81, "FFDD87", taper=0.14)
    for x in (1297, 1414):
        oval("Peg", x, 687, -81, 1, 1.2, "955721")
    for i in range(7):
        x = 1207 + 9.8 * i
        flat(
            "Lower board",
            [(x, 637), (x + 9.4, 637), (x + 9.4, 718 - i * 2), (x, 720 - i * 2)],
            -49,
            lumber("92582A", "EDA345"),
        )
    for y, dy in [(635, 7), (719, -12)]:
        timber(
            "Handrail",
            [(1200, y), (1276, y + dy), (1276, y + dy + 9), (1200, y + 10)],
            -43,
            ("6F4927", "E79740"),
            "492E1B",
        )
    post(1193, 519, 729, 1, 18, ("3C2819", "985E27"), "F2A94B", ("90632F", "F3A645"))
    post(1431, 487, 729, 4, 20, ("966632", "C2823F"), "C98A40", ("172A24", "484029"))
    timber("Footing", [(1191, 713), (1210, 714), (1211, 730), (1191, 730)], 13, ("7E552B", "B47731"), "6D4B26")


def eaves():
    timber(
        "Rafter shadow",
        [(1143, 526), (1427, 491), (1502, 435), (1576, 537), (1513, 552), (1277, 554)],
        -264,
        ("121F1C", "553D21"),
    )
    for i in range(10):
        x = 1147 + i * 32
        y = 522 - i * 3.5
        timber(
            "Rafter",
            [(x, y), (x + 11, y - 2), (x + 69, y + 34), (x + 55, y + 33)],
            -243,
            ("422F1A", "9D6528"),
            "302618",
        )
        stroke("Gilt edge", [(x + 0.5, y + 1), (x + 56, y + 35)], 2, -240, "C4833A", taper=0.1)
    timber(
        "Gable",
        [(1412, 502), (1498, 430), (1570, 523), (1565, 534), (1498, 456), (1426, 512)],
        -82,
        ("132321", "383221"),
        "0E211F",
    )
    for i in range(8):
        x = 1442 + 7.8 * i
        y = 501 - 5.3 * i
        timber(
            "Ridge boarding",
            [(x, y), (x + 7.8, y - 5.4), (x + 7.8, 512 + i * 3), (x, 510 + i * 3)],
            -56,
            ("122323", "423D23"),
        )
    for i in range(6):
        x = 1446 + i * 9
        timber(
            "Gable board",
            [(x, 502 - 7.5 * i), (x + 8.7, 495 - 7.5 * i), (x + 8.7, 505 + i * 1.88), (x, 504 + i * 1.88)],
            -46,
            lumber("17221B", "333424"),
            "18221D",
            0.58,
        )
    timber("Gable strut", [(1492, 449), (1502, 454), (1502, 515), (1492, 507)], -38, lumber("102120", "27291C"))
    timber("Knee brace", [(1204, 568), (1239, 525), (1246, 525), (1205, 578)], 12, "BF8037", "623A1B")
    timber("Knee brace", [(1395, 512), (1404, 510), (1432, 539), (1432, 549)], 11, "453320", "191F19")
    timber("Lintel", [(1167, 522), (1461, 487), (1452, 508), (1167, 542)], 15, ("182019", "5A4022"), "162020")
    stroke("Threshold glow", [(1166, 541), (1255, 531), (1392, 515), (1441, 510)], 2, 17, "EE9F43", taper=0.22)
    for i in range(9):
        x, y = 1175 + i * 31, 531 - i * 3.53
        timber(
            "Rafter ends", [(x, y), (x + 7, y - 1), (x + 7, y + 6), (x, y + 7)], 19, ("503317", "98632B"), "39291A"
        )


def lantern():
    oval("Falloff", 1291, 561, -61, 130, 110, aura("ED9926", 0.223), n=96)
    stroke("Chain", [(1293, 529), (1293, 546)], 2.0, 32, "4C3014", taper=0)
    lamp = wash(
        "Oiled paper",
        [(0, "EA8625"), (0.18, "FFCB57"), (0.52, "FFF4AD"), (0.83, "FFCB68"), (1, "EF9629")],
        axis=0,
        jitter=0.05,
    )

    def rib(u, v):
        a = 2 * pi * v
        r = 13.3 + 0.58 * sin(tau * u * 5)
        return (1293 + cos(a) * r, 545 + u * 33, 48 + sin(a) * r)

    grid("Lantern", 42, 36, rib, lamp, wrap=True)
    for i in range(6):
        y = 545 + 6.6 * i
        stroke("Silk ribs", [(1280, y + 1), (1294, y - 1), (1306, y + 0.5)], 0.81, 64, "C2762C", taper=0.06)
    for x in (1279, 1285, 1295, 1303, 1306):
        stroke("Slats", [(x, 544), (x, 578)], 1.14, 66, "AF6121", taper=0.07)
    for y in (543, 579):
        oval("Lamp rim", 1293, y, 67, 15, 2.16, "783E15")
        oval("Rim light", 1293, y + 1, 68, 13.5, 0.93, "FFAD39")
    oval("Amber", 1293, 561, 72, 84, 82, aura("FFAC35", 0.316), n=96)
    oval("Lamp glow", 1293, 561, 73, 47, 46, aura("FFDC66", 0.409), n=96)


def shelter():
    board_wall()
    platform()
    eaves()
    roof()
    lantern()
