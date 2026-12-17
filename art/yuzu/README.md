# Yuzu

The seven Blender scenes share a camera convention, lighting helpers and an animation clock. Every scene has its own Light and Dark setup. Frame 1 is the pose for both the 4K still and the 1080p movie. The key at the end of the cycle lands one frame after the last rendered frame.

## Rebuild

From the repository root, use Blender 4.5 LTS with Cycles, ImageMagick, FFmpeg with libvpx and Bun. The renderer uses OptiX where available and otherwise runs on the CPU.

```sh
art/yuzu/build tidepool
art/yuzu/build
```

The first command builds Tidepool in both looks. The second builds the whole set. Set `BLENDER` to the Blender executable and `YUZU_OUTPUT` to an absolute output directory to override the defaults. Editable scenes are saved under `target/yuzu/Scenes`. The build installs the lossless WebPs and silent VP9 loops in `packages/shell/wallpapers`, then refreshes the Settings previews. Dashi needs only the installed files.

## Art direction

Use the scene scripts to keep edits reproducible. For a quick proof of a specific pose, the last argument selects the frame.

```sh
blender --background --factory-startup --python-exit-code 1 \
  -P art/yuzu/render.py -- tidepool dark proof "$PWD/target/yuzu" 38
```

Tidepool takes ten seconds to circle the pond. Cloud Ferry and Firefly Station take nine seconds to cross the frame. The other scenes repeat every six seconds. Keep moving objects beyond the camera edges when their paths wrap. Check both looks at full size and in the 16:10 Settings crop.
