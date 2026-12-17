"""Blender 4.5 LTS. Build an editable Yuzu scene, a proof, a print or a frame sequence."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
from studio import folder, frames, mode, options, scene, title, view

root = Path(folder).resolve()
if mode not in ("proof", "master", "animation", "scene"):
    raise ValueError("Expected scene, proof/master/animation/scene and output directory")
for directory in ("proof", "Scenes", "Masters", "raw"):
    (root / directory).mkdir(parents=True, exist_ok=True)

r = scene.render
r.engine = "CYCLES"
c = scene.cycles
p = bpy.context.preferences.addons["cycles"].preferences
try:
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    if any(d.use for d in p.devices):
        c.device = "GPU"
except TypeError:
    pass
r.use_persistent_data = True
r.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"
r.image_settings.compression = 3
r.dither_intensity = 0.5
c.max_bounces = 0
c.use_auto_tile = False
c.transparent_max_bounces = 12
c.use_denoising = False
c.use_adaptive_sampling = False
c.use_animated_seed = False
c.preview_samples = 8
c.samples = 16
c.filter_width = 1.25
bpy.context.preferences.filepaths.save_version = 0
__import__(title.replace("-", "_"))
view()
r.resolution_x, r.resolution_y = 3840, 2160
print(
    "Geometry:",
    len(scene.objects),
    "objects",
    sum(len(m.vertices) for m in bpy.data.meshes),
    "vertices",
    c.device,
    flush=True,
)
if mode == "proof":
    r.resolution_x = int(options[1]) if len(options) > 1 else 1672
    r.resolution_y = round(r.resolution_x * 9 / 16)
    c.samples = int(options[2]) if len(options) > 2 else 12
    for sample in options[0].split(",") if options else ["1"]:
        scene.frame_set(int(sample))
        r.filepath = str(root / "proof" / f"{title}-{sample}.png")
        bpy.ops.render.render(write_still=True)
elif mode in ("master", "scene"):
    r.filepath = "//" + title + "-"
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "Scenes" / f"{title}.blend"), compress=True)
    if mode == "master":
        r.filepath = str(root / "Masters" / f"{title}.png")
        bpy.ops.render.render(write_still=True)
else:
    c.samples = int(options[0]) if options else 10
    scene.frame_start = int(options[1]) if len(options) > 1 else 1
    scene.frame_end = int(options[2]) if len(options) > 2 else frames
    r.resolution_x = int(options[3]) if len(options) > 3 else 3840
    r.resolution_y = round(r.resolution_x * 9 / 16)
    r.image_settings.file_format = "BMP"
    r.filepath = str(root / "raw" / title / "frame-")
    bpy.ops.render.render(animation=True)
