"""Check the exported Blender scenes without rendering or running embedded scripts."""

import sys
from pathlib import Path

import bpy
import numpy as np

# Report displacements in desktop pixels. Keep the same frame of reference as the player.
WIDTH, HEIGHT = 1920, 1080
CENTRE = np.array([WIDTH, HEIGHT]) * 0.5


def pose(scene, objects, frame):
    """Sample the evaluated surface, including shape keys and the entire parent chain."""
    scene.frame_set(frame)
    graph = bpy.context.evaluated_depsgraph_get()
    camera = scene.camera.evaluated_get(graph)
    view = camera.matrix_world.inverted()
    scale = WIDTH / camera.data.ortho_scale
    samples = []
    for obj in objects:
        mesh = obj.evaluated_get(graph)
        vertices = mesh.data.vertices
        coords = np.empty(3 * len(vertices), dtype=np.float32)
        vertices.foreach_get("co", coords)
        points = coords.reshape(-1, 3)[:: max(1, len(vertices) // 96)]
        transform = np.array(view @ mesh.matrix_world)
        samples.append((points @ transform[:2, :3].T + transform[:2, 3]) * scale + CENTRE)
    result = np.vstack(samples)
    if not np.isfinite(result).all():
        raise ValueError(f"{scene.name} has non-finite geometry at frame {frame}")
    return result


def seam(poses, name):
    """Compare the last step with the two steps either side. Ignore stationary paper."""
    opening = poses[4]
    if np.max(np.abs(opening - poses[-1])) > 0.01:
        raise ValueError(f"{name} does not return to its first pose at N + 1")
    in_frame = np.all(np.abs(opening - CENTRE) < CENTRE, axis=1)
    lengths = np.linalg.norm(np.diff(poses[:9], axis=0), axis=2)
    moving = in_frame & (np.median(lengths, axis=0) > 0.015)
    if not moving.any():
        raise ValueError(f"{name} has no moving geometry at the join")
    speeds = np.sqrt(np.mean(lengths[:, moving] ** 2, axis=1))
    reference = np.mean(speeds[[1, 2, 4, 5]])
    ratio = speeds[3] / reference
    if not 0.95 <= ratio <= 1.05:
        raise ValueError(f"{name} crosses the join at {ratio:.1%} of neighbouring speed")
    return ratio


def check_ink_order(objects):
    """Tufts and reflections must stay in separate planes, even at a wave's rest pose."""
    layers = {}
    for obj in objects:
        if obj.name.startswith("Tufts") and obj.parent and obj.parent.name.startswith("Ear •"):
            group = obj.parent.name
        elif obj.name in {"Reflected fur", "Reflected yuzu"}:
            group = "Reflections"
        else:
            continue
        data = obj.data
        depth = np.asarray([v.co.z for v in data.vertices])
        # Each brush stroke is a strip of quads. Its first vertex pair
        # contributes no face, so count the strips without relying on their UVs.
        count = len(data.vertices) // 2 - len(data.polygons)
        planes = np.unique(depth)
        if len(planes) != count or any(np.ptp(depth[list(face.vertices)]) for face in data.polygons):
            raise ValueError(f"Overlapping or tilted strokes in {obj.name}")
        if data.shape_keys:
            for key in data.shape_keys.key_blocks:
                if not np.array_equal(depth, [v.co.z for v in key.data]):
                    raise ValueError(f"{key.name} changes the ink order in {obj.name}")
        layers.setdefault(group, []).extend(planes)
    if set(layers) != {"Ear • near", "Ear • far", "Reflections"}:
        raise ValueError("Missing Saffron Bath ink layers")
    for group, planes in layers.items():
        if np.min(np.diff(sorted(planes))) < 0.001:
            raise ValueError(f"Coplanar ink in {group}")


def check_clouds(scene, objects):
    """Check the full extent of every bank, including the folds hidden behind other banks."""
    graph = bpy.context.evaluated_depsgraph_get()
    layers, cable = [], []
    for obj in objects:
        bank = obj.data.attributes.get("Sunward edges")
        if bank is None and not obj.users_collection[0].name.startswith("04 • Gondola"):
            continue
        mesh = obj.evaluated_get(graph)
        matrix = np.array(mesh.matrix_world)
        heights = np.array(mesh.bound_box) @ matrix[2, :3] + matrix[2, 3]
        if bank is None:
            cable.extend(heights)
        else:
            layers.append((heights.min(), heights.max(), obj.name))
    if not layers or not cable:
        raise ValueError("Missing Cloud Ferry banks or cable")
    layers.append((min(cable), max(cable), "Gondola and cable"))
    layers.sort()
    for (_, top, far), (base, _, near) in zip(layers, layers[1:]):
        if top >= base:
            raise ValueError(f"{far} crosses into {near} at frame {scene.frame_current}")


def inspect(file, length):
    bpy.ops.wm.open_mainfile(filepath=str(file.resolve()), use_scripts=False)
    scene = bpy.context.scene
    r = scene.render
    if (scene.frame_start, scene.frame_end, scene.frame_step, r.fps, r.fps_base) != (1, length, 1, 30, 1):
        raise ValueError(f"Unexpected timing in {file}")
    if (r.resolution_x, r.resolution_y, r.resolution_percentage) != (3840, 2160, 100):
        raise ValueError(f"Expected the 4K master in {file}")
    if scene.camera.data.type != "ORTHO" or scene.view_settings.view_transform != "Standard":
        raise ValueError(f"Check the print camera and colour transform in {file}")
    if bpy.data.libraries or any(image.filepath and not image.packed_file for image in bpy.data.images):
        raise ValueError(f"External reference in {file}")
    meshes = sorted(
        (o for o in scene.objects if o.type == "MESH" and not o.hide_render and o.data.vertices),
        key=lambda obj: obj.name,
    )
    if file.stem.startswith("saffron-bath-"):
        check_ink_order(meshes)
    if file.stem.startswith("cloud-ferry-"):
        # Include the hidden return and both sides of the emergence.
        for frame in (1, 270, 540, 780, 930, 980, 1011, length):
            scene.frame_set(frame)
            check_clouds(scene, meshes)
    # The printed still is frame 1. Frame N+1 is a guard key and never plays.
    frames = [*range(length - 3, length + 1), *range(1, 6), length // 4, length // 2, 3 * length // 4, length + 1]
    poses = np.stack([pose(scene, meshes, i) for i in frames])
    ratio = seam(poses, file.stem)
    print(f"{file.stem} · {len(meshes)} meshes · speed across join {ratio:.1%}", flush=True)
    return poses


def verify():
    directory, *names = sys.argv[sys.argv.index("--") + 1 :]
    lengths = dict(line.split() for line in Path(__file__).with_name("timing").read_text().splitlines())
    for name in names or lengths:
        frames = int(lengths[name]) * 30
        light, dark = (inspect(Path(directory, f"{name}-{look}.blend"), frames) for look in ("light", "dark"))
        if light.shape != dark.shape or not np.allclose(light, dark, rtol=0, atol=0.01):
            raise ValueError(f"Light and Dark are out of register in {name}")


verify()
