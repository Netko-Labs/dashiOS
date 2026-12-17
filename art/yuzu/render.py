"""Blender 4.5 LTS. Build a scene and render a proof, master or animation."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from studio import args, bpy, consolidate, folder, look, mode, scene, title

if mode not in ("proof", "master", "animation") or look not in ("light", "dark"):
    raise ValueError("Expected scene, light or dark, proof/master/animation and output directory")
root = Path(folder).resolve()
for directory in ("proof", "Scenes", "Masters", "raw"):
    (root / directory).mkdir(parents=True, exist_ok=True)
name = f"{title}-{look}"
scene.render.engine = "CYCLES"
c = scene.cycles
p = bpy.context.preferences.addons["cycles"].preferences
try:
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    if any(d.use for d in p.devices):
        c.device = "GPU"
        c.denoiser = "OPTIX"
except TypeError:
    pass
scene.render.use_persistent_data = True
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.compression = 2
c.max_bounces = 3
c.diffuse_bounces = 1
c.glossy_bounces = 2
c.use_denoising = True
c.use_adaptive_sampling = False
c.use_animated_seed = False
c.samples = 8
c.preview_samples = 24
bpy.context.preferences.filepaths.save_version = 0
__import__(title.replace("-", "_"))
consolidate()
scene.frame_set(1)
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
if mode == "proof":
    scene.render.resolution_x, scene.render.resolution_y = 1024, 576
    scene.frame_set(int(args[4]) if len(args) > 4 else 1)
    scene.render.filepath = str(root / "proof" / f"{name}.png")
    bpy.ops.render.render(write_still=True)
elif mode == "master":
    c.samples = 40
    scene.render.resolution_x, scene.render.resolution_y = 3840, 2160
    scene.render.filepath = "//" + name + ".png"
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "Scenes" / f"{name}.blend"), compress=True)
    scene.render.filepath = str(root / "Masters" / f"{name}.png")
    bpy.ops.render.render(write_still=True)
else:
    c.samples = int(args[4]) if len(args) > 4 else 6
    scene.render.image_settings.file_format = "FFMPEG"
    ff = scene.render.ffmpeg
    ff.format = "MKV"
    ff.codec = "H264"
    ff.constant_rate_factor = "PERC_LOSSLESS"
    ff.ffmpeg_preset = "REALTIME"
    scene.render.filepath = str(root / "raw" / (name + "-" + mode))
    scene.render.use_overwrite = True
    bpy.ops.render.render(animation=True)
