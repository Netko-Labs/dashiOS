"""A small scene kit in metres. Run in Blender 4.5 with render.py."""

from math import pi, sin, cos, sqrt, exp, atan2, radians, tau
from mathutils import Vector
from random import uniform as rand, choice, seed
import sys
import bpy

seed(361)
scene = bpy.context.scene
args = sys.argv[sys.argv.index("--") + 1 :]
title, look, mode, folder = args[:4]
night = look == "dark"
frames = {"tidepool": 240, "cloud-ferry": 216, "firefly-station": 216}.get(title, 144)
scene.frame_start = 1
scene.frame_end = frames
scene.render.fps = 24
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def tone(light, dark):
    return dark if night else light


def rgb(value):
    return tuple((int(value[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4))


def node(m, kind, x=-220, y=0):
    a = m.node_tree.nodes.new("ShaderNode" + kind)
    a.location = (x, y)
    return a


def wire(m, output, socket):
    m.node_tree.links.new(output, socket)


def surface(m):
    return m.node_tree.nodes.get("Principled BSDF").inputs


def ramp(m, val, stops, x=-320, y=230):
    a = node(m, "ValToRGB", x, y)
    r = a.color_ramp
    r.elements.remove(r.elements[1])
    for i, (pos, c) in enumerate(stops):
        e = r.elements.new(pos) if i else r.elements[0]
        e.position = pos
        e.color = (*rgb(c), 1)
    wire(m, val, a.inputs[0])
    return a.outputs[0]


def mat(name, c, rough=0.46, metal=0, glow=0, coat=0, grain=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*rgb(c), 1)
    p = surface(m)
    p["Base Color"].default_value = m.diffuse_color
    p["Roughness"].default_value = rough
    p["Metallic"].default_value = metal
    p["Coat Weight"].default_value = coat
    if glow:
        p["Emission Color"].default_value = m.diffuse_color
        p["Emission Strength"].default_value = glow
        m.cycles.emission_sampling = "NONE"
    if grain:
        noise = node(m, "TexNoise", -570, -300)
        noise.inputs["Scale"].default_value = grain
        noise.inputs["Detail"].default_value = 2
        bump = node(m, "Bump", -250, -300)
        bump.inputs["Strength"].default_value = 0.28
        bump.inputs["Distance"].default_value = 0.019
        wire(m, noise.outputs[0], bump.inputs["Height"])
        wire(m, bump.outputs[0], p["Normal"])
    return m


def gradient(name, stops, axis=2, lit=True, glow=0, rough=0.5):
    m = mat(name, "ffffff" if lit else "000000", rough, glow=glow)
    a = node(m, "TexCoord", -880, 180)
    b = node(m, "SeparateXYZ", -650, 180)
    wire(m, a.outputs["Generated"], b.inputs[0])
    result = ramp(m, b.outputs[axis], stops)
    if lit:
        wire(m, result, surface(m)["Base Color"])
    if glow:
        wire(m, result, surface(m)["Emission Color"])
    return m


def put(o, at, m=None, parent=None, rot=None):
    scene.collection.objects.link(o)
    o.location = at
    if rot:
        o.rotation_euler = rot
    if m:
        o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def group(name, at=(0, 0, 0), parent=None):
    o = put(bpy.data.objects.new(name, None), at, parent=parent)
    o.empty_display_size = 0.25
    return o


def mesh(name, verts, faces, m, at=(0, 0, 0), parent=None, rot=None, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.update()
    if smooth:
        d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    return put(bpy.data.objects.new(name, d), at, m, parent, rot)


def grid(name, m, nu, nv, fn, at=(0, 0, 0), parent=None, rot=None, wrap=False):
    verts = [fn(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1 - wrap)]
    n = nv + 1 - wrap
    faces = [
        (i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n)
        for i in range(nu)
        for j in range(nv)
    ]
    return mesh(name, verts, faces, m, at, parent, rot)


def round_edges(o, width):
    if width:
        mod = o.modifiers.new("Soft edge", "BEVEL")
        mod.width = width
        mod.segments = 4
        mod.harden_normals = True
        o.modifiers.new("Normals", "WEIGHTED_NORMAL")
    return o


def box(name, at, sz, m, b=0.04, parent=None, rot=None):
    x, y, z = [w / 2 for w in sz]
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return round_edges(mesh(name, v, faces, m, at, parent, rot, False), b)


units = {}


def ball(name, at, sz, m, parent=None, rot=None, n=24):
    k = (m, n)
    if k not in units:

        def sphere(u, v):
            t = pi * (u - 0.5)
            return cos(t) * cos(v * tau), cos(t) * sin(v * tau), -sin(t)

        o = grid(name, m, n // 2, n, sphere, at, parent, rot, True)
        units[k] = o.data
    else:
        o = put(bpy.data.objects.new(name, units[k]), at, parent=parent, rot=rot)
    o.scale = (sz, sz, sz) if isinstance(sz, (float, int)) else sz
    return o


def curve(name, pts, width, m, parent=None, loop=False, weights=None):
    d = bpy.data.curves.new(name, "CURVE")
    d.dimensions = "3D"
    d.bevel_depth = width
    d.bevel_resolution = 2
    d.use_fill_caps = True
    line = d.splines.new("POLY")
    line.points.add(len(pts) - 1)
    for i, (p, a) in enumerate(zip(line.points, pts)):
        p.co = (*a, 1)
        if weights:
            p.radius = weights[i]
    line.use_cyclic_u = loop
    return put(bpy.data.objects.new(name, d), (0, 0, 0), m, parent)


def rod(name, a, b, r, m, parent=None):
    return curve(name, [a, b], r, m, parent)


def disc(name, at, r, h, m, parent=None, rot=None, b=0.015, n=48):
    v = [(r * cos(i * tau / n), r * sin(i * tau / n), z) for z in (-h / 2, h / 2) for i in range(n)]
    f = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    f.extend((j, (j + 1) % n, n + (j + 1) % n, j + n) for j in range(n))
    return round_edges(mesh(name, v, f, m, at, parent, rot), b)


def animate(o, prop, func, count=48):
    for i in range(count + 1):
        setattr(o, prop, func(tau * i / count))
        o.keyframe_insert(data_path=prop, frame=1 + frames * i / count)


def move(o, func, count=48):
    animate(o, "location", func, count)


def turn(o, func, count=48):
    animate(o, "rotation_euler", func, count)


def aim(o, to):
    o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()


def camera(at, to, span=16, focus=None, blur=0):
    d = bpy.data.cameras.new("Portrait lens")
    o = put(bpy.data.objects.new("Camera", d), at)
    aim(o, to)
    scene.camera = o
    d.type = "ORTHO"
    d.ortho_scale = span
    if blur:
        d.dof.use_dof = True
        d.dof.focus_distance = (Vector(at) - Vector(focus or to)).length
        d.dof.aperture_fstop = blur
        d.dof.aperture_blades = 8
    return o


def light(name, at, c, power, size, to=None):
    d = bpy.data.lights.new(name, "AREA" if to is not None else "POINT")
    d.color = rgb(c)
    d.energy = power
    if to is not None:
        d.shape = "DISK"
        d.size = size
    else:
        d.shadow_soft_size = size
    o = put(bpy.data.objects.new(name, d), at)
    if to is not None:
        aim(o, to)
    return o


def ambient(c, strength):
    w = bpy.data.worlds.new("Skylight")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*rgb(c), 1)
    bg.inputs[1].default_value = strength


def softbox(target=(2, 0, 1)):
    ambient(tone("c3dfff", "8593d7"), tone(0.47, 0.24))
    light("Paper lantern", (-3, -4, 10), tone("ffe2ae", "a7cfff"), tone(1500, 550), 5, target)
    light("Sunset rim", (5, 4, 6), tone("ffbd62", "ff9852"), tone(1800, 700), 3, target)


def consolidate():
    """Keep animated pivots, batch their rigid detail meshes for the render."""
    from collections import defaultdict

    bpy.context.view_layer.update()
    batches = defaultdict(list)
    deps = bpy.context.evaluated_depsgraph_get()
    for o in list(scene.objects):
        if o.type not in ("CURVE", "MESH") or not o.parent or o.animation_data:
            continue
        if o.data.users > 1 or getattr(o.data, "shape_keys", None):
            continue
        if o.type == "MESH" and (o.modifiers or o.name.startswith("Curved body")):
            continue
        batches[o.parent, o.active_material].append(o)
    for (parent, m), obs in batches.items():
        if len(obs) < 3:
            continue
        vs, fs = [], []
        for o in obs:
            ev = o.evaluated_get(deps)
            data = ev.to_mesh()
            matrix = o.matrix_local
            n = len(vs)
            vs.extend(matrix @ v.co for v in data.vertices)
            fs.extend(tuple(n + i for i in f.vertices) for f in data.polygons)
            ev.to_mesh_clear()
        mesh(obs[0].name, vs, fs, m, parent=parent)
        for o in obs:
            bpy.data.objects.remove(o, do_unlink=True)
