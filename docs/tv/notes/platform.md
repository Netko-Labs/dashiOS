# Dashi TV on the 2023 Mac mini M2 Pro · 17 December 2026

**Assumed (recommendation).** Ship an RPM overlay for Aurora Fedora Remix 45. Start with SDR, stereo PCM,
local files and Jellyfin. Aim for 4K60 with 1080p60 recovery. Keep the mini awake with the display off.
**Built-in CEC is blocked on this driver and firmware.** A remote-only product needs a tested alternative for TV power
and volume. Keep the TV's own apps for protected UHD.

**Observed.** Read-only probes on J474s/T6020, Dashi `9986b09e`, no running desktop, no TV or paired remote.
`/etc/os-release:1–5`, `uname -r` → 7.3.0-58.fc45.aurora.aarch64, `getconf PAGESIZE` → 16384.
No playback, modeset, suspend, build, package install or host session test. Below, **O** means observed
in code or a named probe, **S** means sourced, **A** means assumed or proposed, including test gates.
Paths starting `udev/` mean `crates/dashi-comp/src/backend/udev/`, specs live in `spin/rpm/`.
**O** `rpm -q --changelog kernel-aurora-core-$(uname -r)` pins 5c54ae5ad223. **S** Driver links use that
revision. Apple DRM and Bluetooth files are MIT OR GPL-2.0-only, AVD is GPL-2.0. Facts only.

## Picture and cadence

- **O** `/sys/class/drm/card*/device/driver` and `/dev/dri/by-path` split GPU (aurora, card0/renderD128)
  from display (apple-drm, card1). All five connectors disconnected. HDMI-A-1 EDID and modes are empty.
  Earlier this boot, `journalctl -k -b -o short-monotonic` shows 1920×1080 at nominal 144 Hz at +2.87 s,
  8-bit SDR, VRR off. At 14:30:04 UTC on Dec 12 a late plug restored 29 modes, valid by 14:30:05,
  disconnect at :47 reached DCP at :52. This was a prior sink, no evidence of Dashi drawing on it.
- **O** Decoded the retained `/sys/kernel/debug/dri/1/HDMI-A-1/TimingElements` in memory. Of 46 entries,
  17 were virtual, including *all* 3840×2160 entries (23.976/24/25/29.97/30/50/59.94/60).
  Nonvirtual 1080p included 50/59.94/60/119.88/120/143.998. **S** [The parser skips virtual modes](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/parser.c#L1217-L1239).
  [Apple rates this port up to 4K240](https://support.apple.com/en-asia/149072).
  [Aurora's J474s matrix](https://github.com/aurora-silicon/hardware-validation/blob/main/Boards/j474s.md)
  has no pass for HDMI, high refresh, sound, CEC or AVD. **A** Qualify 4K60 first. Treat 4K120 and VRR as experiments.
- **O** Read-only libdrm queries on card1, connector 74 expose Colorspace, HDR_OUTPUT_METADATA, Broadcast RGB,
  color format, max bpc 12, scaling mode, Content Protection and vrr_capable (0 disconnected). No underscan
  or margin control. Debugfs `HDMI-A-1/color_state:3–14` retains 8-bit RGB full-range sRGB SDR.
  **S** [appledrm](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/apple_drv.c#L2266-L2343)
  exposes BT.2020 and an 8–12 bpc request. Neither the maximum nor the presence of metadata proves a link mode.
- **O** Mesa Aurora 26.3 (`rpm -q mesa-aurora-{dri,vulkan}-drivers`), Asahi Vulkan ICD advertises 1.4.363
  (`/usr/share/vulkan/icd.d/asahi_icd.aarch64.json:1–6`). GBM/EGL 1.5 import queries below.
  Dashi prefers 10-bit RGB buffers then 8-bit (`udev/state.rs:79–85`, `renderer.rs:39–45`).
  No HDR metadata, PQ, wide-gamut surface management or overscan path found in `crates/dashi-comp/src`.
  **A** Tone-map HDR to SDR in the player or server. HDR10 needs colour-tagged surfaces, correct SDR UI
  blending, output colour/metadata commits and sink verification. Use TV 1:1 or Just Scan and adjustable
  shell safe insets for cropped controls. Preserve the video frame.
- **O** `udev/start.rs:121–159`, `screens.rs:9–65,94–125` rescan on uevents, choose preferred/first,
  skip a connector without modes and announce changes. `edid.rs:14–56` reads identity only. The module
  parameter `unstable_edid` is Y. **A** Keep the session alive with zero outputs. Retry boundedly on empty
  modes or changed EDID without disconnect. Validate CTA/checksums off-loop. Rebind audio, preserve focus,
  and only replay saved modes still offered. Test TV off at boot, AVR switching, HPD bounce and absent serial.
- **O** Important boot risk. `session/dashi-session:211–219`, `packages/shell/src/gpu/gpu.ts:45–66`
  choose card1 with HDMI connected, usually card0 otherwise. `udev/start.rs:15–38,134–145` uses that
  selection to look up the renderer. `devices.rs:29–39,56–112` opens DRM before EGL and can borrow a
  primary allocator. **A** Verify render-only AGX and display-only DCP separately, including cold start with
  no TV. If lookup fails, resolve the EGL render node independently of the KMS node. Avoid hard-coded card IDs.
- **O** `docs/compositor-ipc.md:128–139`, `crates/dashi-comp/src/outputs/config.rs:98–106`,
  `udev/controls.rs:24–55` accept exact advertised millihertz through `outputs-config`.
  `udev/vrr.rs:30–45` follows off/on/fullscreen when supported. Shell `packages/shell/src/display-config/monitors.ts:215–235`
  chooses fastest native by default (D552). `plan.ts:49–50,78` treats rates within 600 mHz as equal.
  **A** Add temporary shell policy through the typed client. Match long fullscreen material at exact 23.976/24,
  25→50, 29.97→59.94, 30→60, 50→50, or exact offered rate/integer multiple. Keep fractional pairs distinct.
  Default to fixed 60/59.94, VRR off. Revert on failure, timeout, exit or player death. Skip switches for previews.

## Playback

**O** `sudo -n v4l2-ctl -d /dev/video14 --all --list-formats-out-ext --list-formats-ext --list-ctrls-menus`
on avd, platform 287080000.avd, paired with /dev/media0. Streaming stateless multiplanar M2M.
Default capture 64×64 NV12 only. These are API bounds per dimension, **not measured frame rates or playable maxima**.

| O · coded format | O · controls | O · advertised range |
|---|---|---|
| S264 H.264 slices | Constrained Baseline, Main, High, High 10, High 422, Intra variants. Level through 5.1 | 1×1–4096×4096 |
| S265 HEVC slices | Main, Main Still Picture, Main 10. Through 5.1. Frame-based, no start code | 1×1–16384×16384 |
| VP9F VP9 frames | Profiles 0 and 2 | 1×1–4096×4096 |
| AV1 | No input format or controls | None |

- **S** [AVD format tables and capture enumeration](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/media/platform/apple/avd/avd-v4l2.c#L332-L481)
  (also lines 974–991) select by stream. NV12/P010 for 8/10-bit 4:2:0 on all three.
  [VP9 checks 8 or 10 bits](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/media/platform/apple/avd/avd-vp9.c#L935-L949).
  **A** Start with progressive 4:2:0. Test Main10 and Profile 2, seek, subtitles and long playback separately.
  Use software or server transcode for AV1, interlace and failures. No 8K/16K or 4K60 decode promise.
- **O** Installed `avd-fw`, `libva-v4l2-request-avd` 1.3.r11 (asahi and aurora aliases), FFmpeg 9.0.2
  libraries. `avcodec_get_hw_config` on `/usr/lib64/ffmpeg/libavcodec.so.63` reports VA-API for all three,
  no dedicated V4L2 Request configuration. Stateful v4l2m2m names alone prove nothing here.
  `/usr/share/doc/libva-v4l2-request-avd/SUPPORT.md:10–31,98–100,119–148` marks even M1 experimental,
  cites HEVC wrong output/concurrency and Vulkan plane-offset trouble. No M2 Pro qualification.
- **O** Only GStreamer core/base installed. `crates/dashi-comp/src/wallpaper/video.rs:91–102` is wallpaper playback.
  `../mirin/crates/mirin-metal/src/embed/linux.rs:332–347,401–406` advertises ARGB/ABGR8888 modifiers and
  paints DMA-BUF or software frames. `embed/protocol.rs:1–25` passes file descriptors over a socket.
- **A/S** Choose a separate unprivileged system GStreamer producer feeding Metal Embed. It keeps captions and
  controls in Metal. Probe [v4l2slh264dec, v4l2slh265dec, v4l2slvp9dec](https://gstreamer.freedesktop.org/documentation/v4l2codecs/index.html)
  ([LGPL plugin](https://github.com/GStreamer/gstreamer/blob/main/subprojects/gst-plugins-bad/sys/v4l2codecs/plugin.c)),
  parsers and negotiated DMA-BUF caps. Verify both seat ACLs (`/usr/lib/udev/rules.d/70-uaccess.rules:34–36` **O**).
  Compare pixels and drops with software reference. Fall back per codec to software or server transcode.
- **A** Runner-up and first hardware diagnostic is standalone [mpv](https://mpv.io/manual/stable/) over private
  JSON IPC, OpenGL + FFmpeg VA-API → Aurora Request → AVD. Direct FFmpeg Request needs a verified backend build.
- **O** `drmModeGetPlane` on 35/41/47/54/60/66 reports NV12, P010, P030 and AR30. Mesa
  `eglQueryDmaBufFormatsEXT/ModifiersEXT` on renderD128 reports linear NV12/P010 as external-only,
  linear XR30/AR30 unrestricted. `udev/feedback.rs:31–58` intersects GPU and plane formats.
  `udev/planes.rs:62–81`, `queue.rs:44–58` track direct primary/overlay use and fall back after refusals.
  **A** GPU conversion to RGB for Embed permits scanout of the final Metal window only. Direct YUV needs
  a separate compatible Wayland surface or subsurface. Prove zero-copy by tracing the same exported frame through
  linux-dmabuf, plane offsets/strides/modifier, fences and atomic assignment. Check subtitle/UI composition,
  colour range and release lifetime. `frame-stats` alone only describes the GPU path.
- **O/S** `docs/conventions.md:523–555` permits LGPL system shared libraries and separately launched programs.
  RPM licences are LGPL-2.1+ for GStreamer core/base, GPL-3.0+ for both local libavcodec builds and VA bridge.
  [mpv defaults to GPL-2.0+](https://github.com/mpv-player/mpv/blob/master/Copyright).
  [FFmpeg licensing varies by build](https://ffmpeg.org/legal.html). **A** Exclude GPL plugins from Dashi processes. No linking those GPL builds into
  Dashi or copying code. Document executable licences and review plugin, codec patent and redistribution terms
  for each market before shipping. Keep restricted choices opt-in.

## What to offer

- **A/S** Native Metal library for local/USB/network files and [Jellyfin](https://jellyfin.org/docs/general/post-install/transcoding/).
  Send measured capabilities, prefer Direct Play, request SDR transcodes as needed. Keep the GPL server separate.
  [Plex Web](https://support.plex.tv/articles/200288666-opening-plex-web-app/) from the user's server is the
  proprietary fallback. Ordinary YouTube via official browser playback, prefer VP9 where available.
  [YouTube policies](https://developers.google.com/youtube/terms/developer-policies/) restrict extraction and
  separation. Avoid a scraper dependency. Browser content runs in an external app, never as shell UI.
- **O/S** No Chrome/Chromium, Firefox or Widevine installer found in RPMs. [Chrome ARM64 Linux exists](https://blog.google/chromium/bringing-chrome-to-arm64-linux-devices/).
  [Desktop Chrome Widevine is software L3](https://docs.axinom.com/services/drm/general/faq/troubleshooting),
  without L1 hardware trust. HDCP does not upgrade it. [Google requires licensing](https://developers.google.com/widevine/drm/overview).
  [Older Asahi installer](https://github.com/AsahiLinux/widevine-installer) adapts a ChromeOS CDM.
  [4K-aligned ELF segments can fail on 16K pages](https://github.com/AsahiLinux/docs/blob/main/docs/sw/broken-software.md).
  **A** Try current vendor browser/CDM by user choice. Verify loading, EME, actual protected titles, remote login
  and resolution after each update. No bundled CDM, sandbox exceptions or assumption of ARM64 compatibility.
- **S** [Netflix](https://help.netflix.com/en/node/30081) lists up to 1080p Chrome/Firefox on Linux with no guarantee.
  [Prime Video](https://www.primevideo.com/help/?nodeId=GUX9FYHU5D8LC9EJ) limits Linux browser playback to SD.
  [Apple TV](https://support.apple.com/en-euro/guide/tvplus/apdc0cb7ad64/web) lists web playback.
  [Disney+](https://help.disneyplus.com/article/disneyplus-computer-browser-requirements) omits desktop Linux.
  **A** None tested here. Treat Disney+, Max and other unqualified services as unsupported.
  No certified subscription 4K HDR, L1-only titles or native FairPlay playback on this design.
- **S/A** Optional [UxPlay](https://github.com/FDH2/UxPlay) (GPLv3, separate process) for unprotected
  AirPlay mirroring/audio. Protected Apple video fails. Require pairing and review distribution and
  [Apple licensing](https://mfi.apple.com/faqs/) before offering it. No certification claim.
  [Open Screen](https://github.com/chromium/openscreen/blob/main/cast/README.md)
  ([BSD-3-Clause](https://github.com/chromium/openscreen/blob/main/LICENSE)) has a demo receiver.
  [Google's receiver model](https://developers.google.com/cast/docs/overview) requires a Cast-enabled device.
  No general Chromecast replacement or protected Cast receiver. Use the TV's certified receiver.

## Sound, power and boot

- **O** `/proc/asound/cards:5–8` HDMI card 8, DP card 9. Earlier kernel log shows HDMI audio service on
  endpoint 0x29. PipeWire/WirePlumber installed. `/usr/share/alsa/ucm2/conf.d/apple_dcp/HiFi.conf:3–18`
  uses the HDMI jack and PCM 0 with no mixer. **S** [DCP audio](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/audio.c#L168-L218)
  permits 1–16 channels before sink constraints. Unplugged stereo can silently discard samples.
  [Reconstructed EDID may give only basic stereo ELD](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/audio.c#L1895-L1922).
- **A** Route by jack and sink identity through PipeWire. Default stereo 48 kHz. Offer 5.1/7.1 LPCM only
  after checking ELD, negotiated map and each speaker. Decode AC-3/E-AC-3/TrueHD to PCM or transcode.
  No verified IEC61937/HBR path, so disable passthrough and promise no Atmos. [eARC](https://www.hdmi.org/spec/hdmi2/)
  is TV → AVR/soundbar, downstream of the Mac. Compare direct AVR and TV return paths. Use software volume
  until external control is confirmed, then one volume owner and unity PCM.
- **O** `/proc/device-tree/soc/dcp@289c00000/apple,firmware-{compat,version}` both encode 13.5.0,
  `chosen/asahi,os-fw-version` 13.5 despite `asahi,system-fw-version` 27.2. No /dev/cec* or CEC class.
  `/lib/modules/$(uname -r)/config:4604,4616,5561,6749` has CEC core, Apple CEC and USB ACM, no USB_PULSE8_CEC.
  **S** [AV endpoint choice](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/av.c#L1816-L1827)
  and [CEC gates](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/gpu/drm/apple/cec.c#L800-L833)
  require firmware 27 compatibility for classic 0x29. The compact 0x2b route is different. Registration
  precedes a sink. **A** Do not count on a TV alone unlocking this. Retest only on a [qualified newer stub](https://github.com/aurora-silicon/aurora-installer/releases).
- **O** MIT `/usr/share/doc/aurora-cec/README.md:5–26,43–45` and `/usr/bin/aurora-cec:114–117,188–203,226–260`
  implement Image View On, Active Source, conditional standby and volume/mute to audio system 5 or TV 0.
  Sleep hook enabled. Auto hooks can silently succeed without hardware. No idle wake or remote-key handler.
  **A** Avoid two watchers stealing inputs. For this build test a USB Pulse-Eight via separate
  [cec-client, GPL-2.0+](https://github.com/Pulse-Eight/libcec/blob/master/src/cec-client/cec-client.cpp)
  over serial (absent here). Aurora's helper ignores USB. Check physical address, 4K link integrity and TV
  standby HPD. Only put the TV to sleep when Dashi owns the source. CEC TV wake does not power up the mini.
- **O** `/sys/power/mem_sleep` only [s2idle], `/sys/class/bluetooth/hci0/device/power/wakeup` disabled.
  **S** [hci_bcm4377](https://github.com/aurora-silicon/linux/blob/5c54ae5ad223/drivers/bluetooth/hci_bcm4377.c#L3454-L3548)
  can arm a wake IRQ for reconnection, subject to platform ownership and device wake. [BlueZ WakeAllowed](https://github.com/bluez/bluez/blob/master/doc/org.bluez.Device.rst)
  is per device. **A** Disabled here, potentially possible after configuration. Require repeatable Siri Remote
  reconnect and wake after long idle before enabling suspend. No cold-start promise.
- **O** `macsmc_hwmon` AC Input Power (`/sys/class/hwmon/hwmon5/power2_input`), 30 one-second samples,
  headless during research, median 3.56 W, range 3.48–4.22 W. Not a wall-meter or TV-session result.
  `systemd-analyze time` reached multi-user at ~14 s (0.236 + 4.951 + 8.813), startup finished at 37.145 s.
  **A** Stop playback/animations, send conditional standby before IPC `power` off, keep BLE alive. On input
  restore output, wake/select TV where possible and recheck sound. Measure wall draw and power-button-to-interactive
  picture including firmware and HDMI sync, plus first-key latency. No current Dashi boot time.

## Install and maintain

- **O** Only `dashi-term.spec:16–20` and `libghostty-vt.spec:3–19,41–46` exclude ARM. The former requires
  the latter's 1.4 devel package. Zig 0.17 archive, tool path and target hard-code x86_64.
  Noarch `dashi.spec:11–30` hard-requires Terminal, hardware and voice. `dashi-greeter.spec:13–14` pulls dashi.
  `dashi-hardware.spec:22–23,76–91` brings tuned-ppd and profile mappings. This machine uses power-profiles-daemon.
- **A** Split a noarch session/core RPM out of dashi, keep desktop dependencies in dashi. Add `dashi-tv`
  requiring core, dashi-comp, dashi-bun, mirin-metal-host, dashi-secretd, fonts, portals, greetd, BlueZ,
  PipeWire/WirePlumber, the player and verified GStreamer plugins. Give greetd a dedicated unprivileged local TV session and recovery login.
  Keep hardware profiles, Terminal, voice/ONNX and Helium optional. Later port Zig source/path and GNU target
  to aarch64, build Ghostty first and run both test suites. A comps group can select the RPM later.
- **O** `dashi-release.spec:1–18,38–50` replaces Fedora 44 identity. `dashi-kernel.spec:9–13` selects CachyOS,
  `dashi-nvidia.spec:9–16` NVIDIA modules. `spin/build-image:26,38–41`, `spin/image/dashi-live.ks:57–94`
  build an x86 Fedora 44 ISO. **A** Omit these and dashi-live. Keep Aurora's kernel, firmware, Mesa, audio,
  boot chain and repos. On a fresh mini use [Aurora's macOS installer](https://aurorasilicon.org/) first.
  Install the signed TV RPM set with DNF, then enable the TV login and graphical target on the appliance.
  Runner-up for factory installs is an [Aurora KIWI variant](https://github.com/aurora-silicon/fedora-aurora), not this kickstart.
- **O** `rpm -q --whatprovides` against current specs found Mesa capabilities, Rust/Cargo 1.100 and core
  pkg-config dependencies. Missing rpm-build, rpmdevtools/spectool, systemd-rpm-macros, gstreamer1-plugins-good,
  libghostty-vt-devel, copr-cli and root node_modules. Bun present, ../mirin on main. Missing runtime packages
  include greetd, Inter/Noto/Adwaita fonts or cursors, wl-clipboard, portal-wlr, Xwayland, xrdb, GVfs, wf-recorder,
  ImageMagick, poppler-utils, tuned-ppd, espeak-ng, onnxruntime, mpv, FFmpeg CLI and GStreamer bad-free/libav.
  Absence here says nothing about repo availability.
- **O/S** `spin/build-rpms:1–19,37–43,122–149` needs clean committed sources and Bun dependencies.
  `spin/copr-publish:34–53` and [live project](https://copr.fedorainfracloud.org/api_3/project?ownername=pejedev&projectname=dashi)
  only target Fedora 44 x86_64 today. **A** Run Bun install and build only the selected specs with `spin/build-rpms` in a Fedora 45 aarch64 VM. Publish via a dedicated
  [fedora-45-aarch64 chroot](https://copr.fedorainfracloud.org/api_3/mock-chroots/list), verify signed install and upgrade on Aurora.
- **O** Btrfs root subvolume, kernels -57/-58, no snapper or dnf5-plugin-automatic. `rpm -qi update-aura` and
  `/usr/lib/systemd/system/aurora-stage2-commit.service:1–15` cover Stage 2, not an OS rollback.
  **A** [DNF5 automatic](https://dnf5.readthedocs.io/en/stable/dnf5_plugins/automatic.8.html) for downloads.
  Stage signed updates into a bootable inactive root with matching kernel/initramfs and DTBs, preserve user data.
  Trial boot once while idle. Commit after compositor, shell and remote service are healthy even without a TV.
  Require tested boot counting, watchdog and previous-root fallback before unattended reboots.
- **O/A** `vm/vm:135–150` uses x86 Q35/OVMF. Writable /dev/kvm, no QEMU aarch64 or edk2-aarch64 installed.
  Add [qemu-system-aarch64 virt](https://www.qemu.org/docs/master/system/arm/virt), KVM host CPU, AAVMF,
  virtio GPU/input/network, Fedora 45 ARM guest, software GL/Vulkan first, QMP/SSH and vm/agent. Include 16K
  guest testing. Simulate hotplug and control failures. Per `docs/conventions.md:660–662` never run shell or
  compositor tests on this host. Use a separate J474s appliance for hardware acceptance. VM cannot prove HDMI or AVD.

### Bench, 2026-12-17: Dashi on ARM in a VM

- **O** Ported: `libghostty-vt.spec` and `dashi-term.spec` take both architectures; `vm/vm` picks QEMU `virt` and
  AAVMF on aarch64; `vm/vm cloud QCOW2` makes the disk from Fedora's Cloud image. Every RPM builds here, `%check`
  included, and the workspace's tests pass natively (16K pages).
- **O** In the VM (Fedora 45, 4K pages): login screen, desktop, Files and Terminal run. `DASHI_VM_GPU=venus` draws with
  the mini's GPU (`virgl (Apple M2 Pro (G14S B1))`); QEMU logs refused memory maps (`0x1200`, command `0x208`), probably
  the host's 16K pages against the guest's 4K, with nothing wrong on screen. `DASHI_VM_GPU=none` draws in software.
- **O** `xdg-desktop-portal-wlr` fails until PipeWire runs: restart the session after installing both together.
- **O** Installing on the mini (a dry run only): 222 new packages, 5 upgraded, none removed. `dashi-hardware` now
  takes either power-profiles provider, so Aurora's own `power-profiles-daemon`, patched for Apple silicon, stays.
- Not checked: Dashi on the mini's own screen, a 16K guest, a TV.

| Capability | Status | Evidence | Check with a TV attached |
|---|---|---|---|
| HDMI SDR modeset and late HPD | Works today at driver level | O · prior 1080p144 log | Dashi cold boot both orders, replug, overscan |
| 4K60, 4K120, VRR, cadence | Needs work | O · virtual 4K, exact IPC, restore tolerance | Real EDID, fractional cadence, dropouts, rollback |
| 10-bit SDR / HDR10 wide colour | Needs work / blocked in Dashi | O · AR30, no HDR pipeline | Link bpc, ramps, PQ metadata and UI |
| H.264, HEVC, VP9 decode and zero-copy | Needs work | O · controls, plane and EGL intersection | 4K stress, 10-bit checksums, plane trace |
| AV1 hardware | Blocked | O · no AV1 format | Software/transcode speed |
| Local, Jellyfin, Plex Web, YouTube | Needs work | S · player and service paths above | Remote-only navigation, subtitles, sync |
| Browser DRM / protected UHD | Needs work / blocked for UHD | S · L3 and provider limits | Actual titles, account and resolution |
| AirPlay mirroring / certified Cast | Needs work / blocked for Cast | S · UxPlay and Google requirements | Unprotected pairing and recovery |
| HDMI stereo and multichannel PCM | Needs work | O · ALSA, prior audio handshake | Jack, map, AVR, eARC, lip sync |
| AC-3, E-AC-3, TrueHD passthrough | Blocked pending evidence | S · PCM path only verified in source | AVR format indication, PCM fallback |
| Integrated CEC power, source, volume | Blocked | O/S · DCP 13.5 on classic endpoint | USB alternative, standby HPD, AVR target |
| Screen-off idle / BLE suspend wake | Needs work | O · 3.56 W headless, wake disabled | Wall watts, long-idle first key, failed wake |
| ARM install and rollback | Needs work | O · x86-only dependencies and COPR | First picture, failed update and unattended recovery |
