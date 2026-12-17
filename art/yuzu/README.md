# Yuzu

Seven prints for Dashi. Each print has one palette in every desktop appearance.
The first pose of each loop matches its still. The camera stays fixed and the
left side stays quiet for desktop icons.
All the geometry, materials and animation live here. Each exported Blender file
works on its own, with no linked images, third-party add-ons or Python drivers.

| Print | Seconds | Movement |
| --- | ---: | --- |
| Tidepool | 40 | Two longfin koi flex from head to tail. Rain rings widen between them. |
| Cloud Ferry | 36 | A red gondola follows a sagging cable and passes behind a cloud arch. |
| Orchard | 24 | A Japanese white-eye blinks and listens as the three yuzu sway. |
| Starfisher | 30 | A humpback lifts its flukes above violet clouds, carrying a gold crescent. |
| Maple Current | 24 | Red maple leaves turn in eddies beside a rush of white water. |
| Firefly Station | 30 | Fireflies drift past a shelter under an old camphor tree. |
| Saffron Bath | 24 | A capybara breathes in a hot spring. Steam rises and the surface rings spread. |

## Render

Use Blender 4.5 LTS with Cycles, Bash, ImageMagick 7 and FFmpeg with ffprobe
and libvpx. The portable MP4 export also uses libx264. Installing in the
checkout requires Bun. The renderer uses OptiX when available and falls back
to CPU. Allow about 30 GB of temporary space for Tidepool, the longest print.
A full build works through one sequence at a time.

Run these commands from the repository root. Omit the scene names for all seven.
Set `BLENDER` to the executable and `YUZU_OUTPUT` to an absolute directory to
override the defaults of `blender` and `target/yuzu`.

```sh
# A single pose, or several comma-separated poses, at 1672 px with 12 samples.
blender -b --factory-startup --python-exit-code 1 \
  -P art/yuzu/render.py -- tidepool proof "$PWD/target/yuzu" 1,300,600,900,1201

# Save the editable 4K scene without rendering any frames.
blender -b --factory-startup --python-exit-code 1 \
  -P art/yuzu/render.py -- orchard scene "$PWD/target/yuzu"

# Render the print and loop without installing them.
art/yuzu/build --render tidepool

# Do the same and also export 1080p and 4K MP4s.
art/yuzu/build --export orchard

# Install staged prints and loops and refresh Settings, or render and install in one go.
art/yuzu/build --install tidepool orchard
art/yuzu/build cloud-ferry

# Reopen saved scenes in Blender to measure the join and check the camera.
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P art/yuzu/verify.py -- "$PWD/target/yuzu/Scenes" tidepool

# Verify the pairs installed in Dashi.
art/yuzu/build --check
```

The output directory has `Scenes` (Blender), `Masters` (4K PNG), `Static`
(lossless 4K WebP), and `WebM` (silent 1080p VP9). `--export` adds `Live`
and `Live-4K` (H.264). All movies use the same 4K frames and carry Rec. 709
colour information. Two prints use higher VP9 quality settings. In Firefly
Station this keeps the smallest points of light visible. In Saffron Bath it
keeps the faint steam moving even when it travels less than a pixel per frame.
Dashi ships one print, loop and Settings preview per scene. For Maple Current
these are `maple-current.webp`, `maple-current.webm` and
`maple-current.still.webp`.

The portable exports use one H.264 keyframe per loop. Encoding the same
paper as a new keyframe every few seconds can make the fibres shimmer.
The last 32 frames gradually bring the fine detail back to the quality
of frame one. This affects compression only. The animation keeps its
original timing and never repeats the closing pose.

## Work on a print

Use the named collections in the Outliner to isolate a subject. Solid view
uses the main colour of each ink for quick posing. For the printed appearance,
use Rendered view in the camera or F12. Keep changes in the scene scripts
when rebuilding the collection. A fresh build replaces the exported files.

- `studio.py` sets up an orthographic camera. The reference sheet is 1672 units
  wide, with y down and positive z toward the camera. The root applies this
  conversion once. A scene such as `tidepool.py` sets the composition.
- `brush.py` shapes pressure strokes, closed contours and lofted volumes. A
  fin, its rays and its markings share a deformation. The paper stays still.
- `pigment.py` separates the drawing, colour impressions and paper grain.
  Keep small highlights subdued on the three night prints. The colour
  transform is Standard.
- `timing` supplies loop lengths at 30 fps. `key` samples the motion uniformly
  with linear interpolation. `oscillate` uses two shape keys to carry a wave
  across the mesh. Close every track at frame N + 1 and render frames 1 to N.
  For a hidden return, such as the gondola, check both sides of the occlusion.

When reviewing, compare the first and closing poses, play across the join,
and inspect the 16:9 desktop and 16:10 Settings crop. Check the silhouettes
and text contrast with the desktop in both Light and Dark Mode. Switching
appearance should leave the print and playback position unchanged. The build
checks the track endpoints, frame count and video format, then compares the
first decoded frame with the print.

Run `verify.py` on the directory of exported Blender files to check the camera,
timing and projected mesh positions. Omit the print name to check all seven.
It samples four poses and the frames around the join, checks that the guard
pose matches the first frame, and compares the speed across the join with its
neighbours. A change above 5% catches the pause that eased end keys can cause.

In Saffron Bath the ear tufts and strips of reflected colour have a fixed
stacking order. Move these marks in the plane of the paper. Two inks sharing
a depth can trade places for a single frame as the ear tilts or the waves
come to rest. The verifier checks the strips and their shape keys. Watch
the decoded clip at full size too. Step through the ear between 13 and 17
seconds and check the gold reflection across the join. A flash that small
can disappear in a whole-frame average.

Cloud Ferry uses overlapping reliefs for the banks of cumulus. `vapour.py`
sculpts the surface and `crests.py` places individual curls. In `cumulus.py`,
the first colour pass unifies the banks. A second pass catches their curled
edges in the light. Leave space between the near and far clouds for the cable
car. The verifier checks the depth of the banks at the hidden return and as
the car comes out of the arch.

## Print references

The landscape scenes take their direction from
[shin-hanga's use of light and colour](https://asia.si.edu/whats-on/exhibitions/dream-worlds/).
For the bird, koi and citrus, the drawing carries most of the form. The
[separate key and colour blocks](https://education.asianart.org/resources/the-ukiyo-e-woodblock-printing-process/)
informed the stroke meshes and ink layers.
[Bokashi gradation](https://risdmuseum.org/exhibitions-events/exhibitions/process-and-function?page=1)
guided the cloud banks and pools of light. The broken patches in the leaves
and peel borrow from the way wet pigments meet in
[Rinpa painting](https://www.metmuseum.org/perspectives/japan-rinpa-school-screens).
