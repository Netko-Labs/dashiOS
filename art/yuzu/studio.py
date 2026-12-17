"""Geometry and timing for an orthographic print, in the original 1672-unit measure."""

import sys
from math import cos, exp, hypot, sin, tau
from pathlib import Path
from random import seed

import bpy
import numpy as np

seed(361)
scene = bpy.context.scene
args = sys.argv[sys.argv.index("--") + 1 :]
title, look, mode, folder = args[:4]
night = look == "dark"
# The encoder checks the stream against this same list before installation.
timing = Path(__file__).with_name("timing").read_text().splitlines()
lengths = dict(line.split() for line in timing)
fps = 30
frames = int(lengths[title]) * fps
W = 1672
H = W * 9 / 16
scene.frame_start = 1
scene.frame_end = frames
scene.render.fps = fps
scene.name = "Yuzu · " + title.replace("-", " ").title() + " · " + look.title()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene.world.color = (0, 0, 0)


def layer(name):
    """Keep a subject and all the strokes attached to it together in the Outliner."""
    global collection
    collection = bpy.data.collections.new(name)
    scene.collection.children.link(collection)


# Only the empty default collection remains after a factory startup.
for default in list(scene.collection.children):
    if not default.objects and not default.children:
        bpy.data.collections.remove(default)
layer("00 • Camera and registration")
scene.timeline_markers.new("Opening print", frame=1)

# The press is drawn with y down. Scale the print to metres once, at the root.
press = bpy.data.objects.new("Yuzu", None)
collection.objects.link(press)
press.scale = (0.01, -0.01, 0.01)
press.empty_display_size = 1
lens = bpy.data.cameras.new("Print • orthographic")
camera = bpy.data.objects.new("Camera", lens)
collection.objects.link(camera)
camera.location = (W / 200, -H / 200, 40)
lens.type = "ORTHO"
lens.ortho_scale = W / 100
lens.passepartout_alpha = 1
scene.camera = camera


def put(name, data, at=(0, 0, 0), parent=None, m=None):
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.parent = parent or press
    obj.location = at
    if m is not None:
        data.materials.append(m)
    return obj


def group(name, at=(0, 0, 0), parent=None):
    obj = put(name, None, at, parent)
    obj.empty_display_size = 10
    return obj


def mesh(name, vertices, faces, m, at=(0, 0, 0), parent=None, uv=None, shade=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    if shade:
        data.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    if uv is not None:
        uv_layer = data.uv_layers.new(name="Brush direction")
        indices = np.empty(len(data.loops), dtype=np.int32)
        data.loops.foreach_get("vertex_index", indices)
        uv_layer.data.foreach_set("uv", np.asarray(uv, dtype=np.float32)[indices].ravel())
    return put(name, data, at, parent, m)


def grid(name, nu, nv, fn, m, at=(0, 0, 0), parent=None, wrap=False, shade=True):
    n = nv + 1 - int(wrap)
    uv = [(i / nu, j / nv) for i in range(nu + 1) for j in range(n)]
    vertices = [fn(*p) for p in uv]
    quads = [
        (i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n)
        for i in range(nu)
        for j in range(nv)
    ]
    return mesh(name, vertices, quads, m, at, parent, uv, shade)


def flat(name, outline, z, m, parent=None):
    return mesh(name, [(*p, z) for p in outline], [tuple(range(len(outline)))], m, parent=parent)


def paper(m):
    return flat("Ground", [(-8, -8), (W + 8, -8), (W + 8, H + 8), (-8, H + 8)], -600, m)


def clamp(t, lo=0, hi=1):
    return max(lo, min(t, hi))


def mix(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def bell(x, center, r):
    return exp(-(((x - center) / r) ** 2))


def interp(seq, t):
    """Cubic interpolation through an artist's control points, with linear end tangents."""
    x = clamp(t) * (len(seq) - 1)
    i = min(int(x), len(seq) - 2)
    f = x - i
    b = seq[i]
    c = seq[i + 1]
    a = seq[i - 1] if i else 2 * b - c
    d = seq[i + 2] if i + 2 < len(seq) else 2 * c - b
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def spline(points):
    columns = tuple(zip(*points))
    return lambda t: tuple(interp(seq, t) for seq in columns)


def normal(fn, t):
    p, q = fn(t - 0.0002), fn(t + 0.0002)
    x, y = q[0] - p[0], q[1] - p[1]
    h = hypot(x, y) or 1
    return -y / h, x / h


def key(obj, prop, fn, count=None, *, period=None):
    """Uniform samples with the exact analytic key just beyond the loop. No end easing."""
    count = count or frames
    owner = obj.id_data
    # Insert once to bind Blender's action slot, then bulk-fill its curves.
    obj.keyframe_insert(data_path=prop, frame=1)
    data = owner.animation_data
    values = np.stack([fn(tau * i / count) for i in range(count + 1)]).reshape(count + 1, -1)
    delta = values[-1] - values[0]
    if period:
        delta -= period * np.rint(delta / period)
    if not np.isfinite(values).all() or np.max(np.abs(delta)) > 1e-5:
        raise ValueError(f"{owner.name}: {obj.path_from_id(prop)} does not close after {frames} frames")
    times = np.linspace(1, frames + 1, count + 1, dtype=np.float32)
    for index, curve in enumerate(values.T):
        curves = data.action.layers[0].strips[0].channelbag(data.action_slot).fcurves
        track = curves.find(obj.path_from_id(prop), index=index)
        points = track.keyframe_points
        points.clear()
        points.add(count + 1)
        points.foreach_set("co", np.column_stack((times, curve)).astype(np.float32).ravel())
        for keyframe in points:
            keyframe.interpolation = "LINEAR"
        track.update()
    setattr(obj, prop, fn(0))


def move(o, fn, count=None):
    key(o, "location", fn, count)


def turn(o, fn, count=None):
    key(o, "rotation_euler", fn, count, period=tau)


def scale(o, fn, count=None):
    key(o, "scale", fn, count)


def coords(obj):
    arr = np.empty(len(obj.data.vertices) * 3, dtype=np.float32)
    obj.data.vertices.foreach_get("co", arr)
    return arr.reshape(-1, 3)


def flex(obj, name, offset, fn, count=240):
    """An editable deformation on the original mesh, driven over one cycle."""
    if not obj.data.shape_keys:
        obj.shape_key_add(name="Rest")
    k = obj.shape_key_add(name=name, from_mix=False)
    k.slider_min = -2
    k.slider_max = 2
    pos = coords(obj)
    pos += offset
    k.data.foreach_set("co", pos.ravel())
    key(k, "value", fn, count)
    return k


def oscillate(obj, name, displacement, phase, cycles):
    # Resolve the travelling part of a wave into two keys in quadrature.
    a = np.asarray(phase).reshape(-1, 1)
    flex(obj, name + " • rise", displacement * np.cos(a), lambda t: sin(cycles * t))
    flex(obj, name + " • fall", displacement * np.sin(a), lambda t: cos(cycles * t) - 1)


def view():
    """Open the exported scene on the composition with the rig overlays out of the way."""
    scene.frame_set(1)
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        v = area.spaces.active
        v.region_3d.view_perspective = "CAMERA"
        v.region_3d.view_camera_zoom = 16
        v.overlay.show_overlays = False
        v.shading.type = "SOLID"
        v.shading.color_type = "MATERIAL"
        v.shading.light = "FLAT"
        v.shading.show_specular_highlight = False
