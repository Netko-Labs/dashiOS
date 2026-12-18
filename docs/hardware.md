# dashi-hardware

`dashi-hardware` is Dashi's one privileged helper for what a laptop's kernel
exposes: firmware attributes, platform profiles, the charge limit, fan curves,
the keyboard light, the lid's Slash bar (USB), external monitors' picture and
sound over DDC/CI, cpufreq boost and EPP, the
graphics card's firmware limits, and AMD's SMU mailbox (the Curve Optimizer). It is a Rust system
service (`crates/dashi-hardware`), D-Bus activated on the **system** bus, with
a polkit action per kind of change. The shell, Settings and applets (ASUS
Control) call it; nothing else in Dashi writes these files.

It decides nothing: which mode applies when is the shell's (`src/power/`). An
applet that wants Dashi's power mode (Automatic included) asks the shell on
the applets channel (`power.mode`, docs/applets.md "Version 4"); a
`platform-profile` set here is taken as a press of Fn F5.
It enforces ranges: every value is clamped to what the kernel reports and the
model database allows for this machine, whatever the caller asked.

This file is the contract. The service and its callers change with it.

## Names

| | |
| --- | --- |
| Bus | system |
| Name | `dev.dashi.Hardware1` |
| Object | `/dev/dashi/Hardware1` |
| Interface | `dev.dashi.Hardware1` |
| Binary | `/usr/libexec/dashi/dashi-hardware` (`serve` for the service, other subcommands for the CLI) |
| Unit | `dashi-hardware.service` (system), `Type=dbus`, D-Bus activated; at boot and shutdown `dashi-hardware-boot.service`, `-clean.service` (the boot guard) and `-graphics.service` (the graphics card switch) |
| State | `/var/lib/dashi-hardware/` (saved tuning, the boot guard, Slash and Aura settings) |
| Model database | `/usr/share/dashi/models/*.json` (source: `data/models/`) |

## Knobs

A knob is a named setting with a type. `Describe()` lists the ones this
machine has, with their ranges; a knob the machine lacks is absent, never
reported as zero.

| Knob | Type | Range from | Polkit action |
| --- | --- | --- | --- |
| `platform-profile` | `s` (`low-power`, `balanced`, `performance`) | `platform_profile_choices`; every profile handler (asus-wmi's `quiet` is `low-power`) | `dev.dashi.hardware.everyday` |
| `charge-limit` | `u` percent | `charge_control_end_threshold` (BAT*) | everyday |
| `kbd-backlight` | `u` level | `/sys/class/leds/*::kbd_backlight/max_brightness` | everyday |
| `boot-sound` | `b` | firmware attribute `boot_sound`, when both choices are present | everyday |
| `panel-overdrive` | `b` | firmware attribute `panel_overdrive` | everyday |
| `boost` | `b` | `/sys/devices/system/cpu/cpufreq/boost` | everyday |
| `epp` | `s` | `energy_performance_available_preferences` | everyday |
| `cpu-max-freq` | `u` kHz (0 = no cap) | `cpuinfo_min_freq`..`cpuinfo_max_freq` | everyday |
| `ppt-spl`, `ppt-sppt`, `ppt-fppt` | `u` watts | firmware attributes `ppt_pl1_spl`, `ppt_pl2_sppt`, `ppt_pl3_fppt` (`min_value`, `max_value`) | `dev.dashi.hardware.tune` |
| `nv-tgp`, `nv-dynamic-boost`, `nv-temp-target` | `u` | firmware attributes `nv_tgp`, `nv_dynamic_boost`, `nv_temp_target` | tune |
| `gpu-mux` | `u` (0 dGPU only, 1 hybrid) | firmware attribute `gpu_mux_mode`; applies at the next boot | tune |
| `dgpu-disable` | `b` (true: the graphics card off) | firmware attribute `dgpu_disable`; written only at shutdown, once nothing holds the card; a last resort by hand, never set by the shell ("The graphics card switch") | everyday |

Fan curves and the Curve Optimizer have their own methods (below), under the
`tune` action; the Slash bar has its own, under `everyday`. `everyday` is `allow_active=yes`; `tune` is
`auth_admin_keep`.

A `SetMany` whose `tune` knobs all match one of the model's own recipe
columns (`recipes`, below) is a mode switch and needs only `everyday`: those
values ship in the root-owned model database, so switching modes on power or
battery never asks for the password. Any other value of a `tune` knob does.

## Methods

| Method | In | Out | Notes |
| --- | --- | --- | --- |
| `Describe` | | `s` JSON | The machine (below). Cheap; callers may cache it until `Changed` with knob `""`. |
| `Get` | `s knob` | `v` | |
| `Set` | `s knob`, `v value` | `v applied` | Clamped; returns what was written. |
| `SetMany` | `a{sv}` | `a{sv}` | One recipe in one call; each knob is written once, in a fixed order (profile first). `everyday` when its `tune` knobs match a model recipe column. |
| `GetFanCurve` | `s fan` | `a(yy)` | Points (°C, PWM 0–255), 8 per fan on ASUS. |
| `SetFanCurve` | `s fan`, `a(yy)` | | Validated: temperatures rising, PWM not falling. `tune`. |
| `ResetFanCurves` | | | Back to the firmware's curves. `tune`. |
| `CurveOptimizer` | | `s` JSON | `{"available": bool, "reason": s, "range": [min, max], "perCore": bool, "cores": u, "allCore": i, "perCoreValues": [i]}`. Possible reasons are `unsupported-cpu`, `lockdown`, `pci-access` and `not-in-database`. Values reflect saved settings. |
| `SetCurveOptimizer` | `i allCore`, `ai perCore` (empty for all-core only), `u confirmWithin` (s) | `s token` | `tune`. Applied now and reverted to 0 unless confirmed within `confirmWithin`. Zero seconds allows only reset or restoration of saved values. |
| `ConfirmTuning` | `s token` | | `tune`. Saves the current unexpired trial for the boot guard. |
| `ApplySavedTuning` | | `s` JSON | Called by the shell at login and after waking. Replays saved Slash and keyboard effects when present, and applies saved tuning (power limits, the Curve Optimizer, GPU limits) only after a clean boot; returns `{"applied": bool, "reason": s, "slash": bool, "aura": bool}` (whether each light was restored). |
| `ClearSavedTuning` | | | `tune`. |
| `BootGuard` | | `s` JSON | `{"cleanBoot": bool, "failedBoots": u, "reset": bool}`; `reset` when two failed boots in a row cleared the saved tuning. |
| `SetAura` | `s` JSON | `s` JSON | Complete keyboard effect, checked against the model and its HID interface. Requires `everyday`. |
| `Slash` | | `s` JSON | The lid's Slash bar ("The Slash bar", below). |
| `SetSlash` | `a{sv}` | `s` JSON | Any of the bar's keys; validated and clamped, sent, saved; returns `Slash()`'s JSON. `everyday`. `NotSupported` when the machine has no bar or its device isn't there; `InvalidArgs` for an unknown key, a wrong type or an unknown animation. |
| `Displays` | | `s` JSON | The external monitors and their controls ("Monitors", below). Answers from what is known: never waits on a monitor. |
| `SetDisplay` | `s connector`, `a{sv}` | `s` JSON | Controls by name, each a number (a boolean is 1 or 0); checked against what that monitor offers, then written by its own thread; returns its entry in `Displays()` with the values on their way. `everyday`. `InvalidArgs` for a connector without a monitor, a name not on the allowlist or not offered, a value not one of an enumerated control's; `NotSupported` while the monitor is being asked or doesn't answer DDC/CI. |

## Signals

| Signal | Args | When |
| --- | --- | --- |
| `Changed` | `s knob`, `v value` | A knob changed, by Dashi or anything else (Fn F5 changes `platform-profile`: the service watches the sysfs files with `poll`). `""` and an empty value mean "describe again". |
| `DisplaysChanged` | `s` JSON | `Displays()` changed: a monitor came, went, answered, or a write was read back. Its own signal, so a caller allowed only the monitors (an applet's `hardware.displays`) hears nothing of the machine's knobs. |

## Describe

```json
{
  "model": "GA403WR",            // the database entry matched, or null
  "modelName": "ROG Zephyrus G14 (2025)",  // the database entry's name, or null
  "vendor": "ASUSTeK COMPUTER INC.",
  "product": "ROG Zephyrus G14 GA403WR_GA403WR",
  "laptop": true,                 // DMI chassis type, and a battery present
  "knobs": {
    "platform-profile": {"value": "balanced", "choices": ["low-power", "balanced", "performance"]},
    "charge-limit": {"value": 100, "min": 20, "max": 100, "unit": "%"},
    "ppt-spl": {"value": 80, "min": 15, "max": 80, "unit": "W"},
    "gpu-mux": {"value": 1, "min": 0, "max": 1, "pendingReboot": false},
    "dgpu-disable": {"value": true, "pendingReboot": true}
  },
  "fans": [{"id": "cpu", "label": "CPU fan", "rpm": 2300, "curve": true}],
  "lighting": {"keyboard": {"levels": 3, "rgb": true}, "slash": true, "aura": true, "auraSettings": null, "anime": false},
  "hotkeys": {"mode": "KEY_PROG3", "lighting": "KEY_KBDILLUMTOGGLE", "rog": "KEY_PROG1", "micMute": "KEY_MICMUTE"},
  "quirks": ["d3cold-drops", "ppt-requires-fan-curve"],
  "recipes": { /* the model's mode recipes, see below, or null for tuned's defaults */ }
}
```

`modelName` is the database entry's display name (`null` with no match).
Each knob carries `value` plus its range (`min`/`max`, and `unit` when it has
one) or `choices`; `gpu-mux` and `dgpu-disable` add `pendingReboot` (they
apply at the next boot). `dgpu-disable`'s `value` is what it will be after
the next restart, and `heldBy` (the names of the processes, present only
while a change waits) says what held the card at the last shutdown, which
kept the change waiting. `lighting.keyboard` is the number of brightness steps (`levels`, from
the model, else the kernel's `max_brightness`) and whether it's RGB;
`slash` is true when the model names a Slash bar and its device is found;
`aura` requires the model and a matching keyboard output report.
`anime` says whether the model names that USB light.

## The model database

One JSON file per model in `data/models/`, matched on DMI
(`sys_vendor`, `product_name`, `board_name` or `product_family`, exact or a
`*`-suffixed prefix; `match` may be a list, matching if any entry does). What
the kernel reports always wins: the file can narrow a range and name things,
not invent a knob. It is a JSON Schema (`data/models/schema.json`), installed
to `/usr/share/dashi/models/`. Beyond the fields below it may carry `fans`
(fan id → label) and `limits` (knob → `[min, max]`, narrowing the kernel's
range). Example:

```json
{
  "id": "GA403WR",
  "match": {"sys_vendor": "ASUSTeK COMPUTER INC.", "board_name": "GA403WR"},
  "name": "ROG Zephyrus G14 (2025)",
  "undervolt": {"cpu": [-40, 0], "perCore": true, "graphics": false},
  "hotkeys": {"mode": "KEY_PROG3", "lighting": "KEY_KBDILLUMTOGGLE", "rog": "KEY_PROG1", "micMute": "KEY_MICMUTE"},
  "lighting": {"slash": {"usb": "0b05:19b6"}, "keyboard": {"levels": 3}},
  "quirks": ["d3cold-drops", "ppt-requires-fan-curve"],
  "recipes": {
    "low-power": {
      "plugged": { "platform-profile": "low-power", "epp": "power", "boost": true, "ppt-spl": 30, "ppt-sppt": 80, "ppt-fppt": 80 },
      "battery": { "platform-profile": "low-power", "epp": "power", "boost": false, "ppt-spl": 15, "ppt-sppt": 80, "ppt-fppt": 80 }
    },
    "balanced": {
      "plugged": { "platform-profile": "balanced", "epp": "balance_performance", "boost": true, "ppt-spl": 55, "ppt-sppt": 80, "ppt-fppt": 80 },
      "battery": { "platform-profile": "balanced", "epp": "balance_power", "boost": true, "ppt-spl": 30, "ppt-sppt": 80, "ppt-fppt": 80 }
    },
    "performance": {
      "plugged": { "platform-profile": "performance", "epp": "performance", "boost": true, "ppt-spl": 80, "ppt-sppt": 80, "ppt-fppt": 80 },
      "battery": { "platform-profile": "balanced", "epp": "balance_performance", "boost": true, "ppt-spl": 45, "ppt-sppt": 80, "ppt-fppt": 80 }
    }
  }
}
```

An optional `recipeSets` object offers more sets of the same three modes.
Each key identifies a complete alternative to `recipes`. `Describe` returns
the sets alongside the default recipes. Older helpers omit them. Like the
defaults, any tuning values in one `SetMany` must match a single column of
the installed model for an everyday switch. Applet files can never add
trusted values.

The GA403WR's opt-in `everyday` set keeps ASUS's fan speeds, graphics,
voltages and clock offsets intact. Its CPU limits are sustained, short and
peak watts. Quiet on battery uses 15/25/35 with boost off. On AC, Balanced
uses 35/40/50 and High Performance uses 50/65/80 with boost on. These are
starting points within the captured ranges. They make no throughput or
temperature guarantee. The ordinary `recipes` remain the default. Every
GA403WR column specifies the same six controls. Returning to the original
modes restores both burst ceilings to the firmware's reported defaults of
80 W, keeps the original sustained wattages and enables CPU boost except
in Quiet on battery. Otherwise a previous profile's lower peak could
survive a change to a higher sustained limit. Explicit processor preferences
still apply on top.

On a laptop marked `ppt-requires-fan-curve`, the
[ASUS Armoury driver](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-armoury.c)
can reject CPU power limits with `EBUSY` until a fan curve is active. Only
that error on an Armoury CPU limit, with every curve known to be inactive,
lets the helper ask [asus-wmi](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c)
to reload the current thermal mode's factory CPU table (`pwm1_enable=3`).
It validates all eight points, enables that table (`1`) and retries once.
It never supplies new points. A failed activation or retry restores automatic
cooling. A working kernel write, an active curve or an unknown fan state
leaves the fan controls alone. Custom points still require `tune`.

Writing the platform profile can clear active curves even if the mode stays
the same. The helper skips a redundant write when a curve is active and all
handlers already agree. It holds the machine lock across the knob writes in
`SetMany`, then emits the changes. A fan reset on this driver can also
reset the limits. `ResetFanCurves` reapplies a complete, valid set of
non-default limits from active cooling after restoring the factory tables.
The captured G14 simulates the curve prerequisite and mode reset.

A recipe column holds knobs only. The built-in screen's refresh rate is not a
recipe's: it follows the power source by itself (Settings › Displays,
Automatic refresh rate; `docs/architecture.md`, "Screens and the power
source"), and a `screen-rate` key an older file still carries is left out,
never sent as a knob.

## The Curve Optimizer

On Strix Point, Dashi uses the SMU's MP1 mailbox through the PCI root
complex's SMN index and data registers, as [RyzenAdj](https://github.com/FlyGoat/RyzenAdj/blob/master/lib/nb_smu_ops.c)
does. All-core message `0x4C` takes a 20-bit two's complement value
(−5 is `0xFFFFB`). [Per-core addressing on the HX 370](https://github.com/seerge/g-helper/commit/05ea4f5a3e87f9c71602e5921fe2fa6edacde31f)
uses message `0x4B`, a signed 16-bit value, the index within a group of
eight in bits 20–22 and the group in bits 28–31. Core 8 at zero is
`0x10000000`. The G14 exposes no graphics offset through this interface.

`CurveOptimizer` checks the CPU, model, topology, kernel lockdown and
whether the PCI index can be read. It never writes a register. Its
offsets are saved settings. Only an authorized apply checks firmware
acceptance, after validating all offsets and core numbers. The helper
checks the argument and the cleared response before sending a message,
then requires a fresh success response. A refused stock command returns
`rejected`. Failed per-core writes attempt an all-core reset. A successful
apply establishes that the firmware acknowledged the request. It cannot
measure the resulting voltage or establish stability.

On a GA403WR with BIOS 312 and a Ryzen AI 9 HX 370, the SMU acknowledged
the all-core command at zero and each of the twelve individual core
commands at zero. In a separate 20-second trial it accepted an all-core
offset of −1. Both trials expired without confirmation. The same service
process received a fresh acknowledgement for each reset to zero, and
the saved tuning stayed empty. Negative per-core offsets were tested
only on the simulator.

Only the latest trial can be confirmed or expire. A subsequent apply
invalidates the previous token. A zero-second request can only reset to
zero or restore offsets saved from a clean boot. It doesn't start a trial.
A failed save leaves the reset timer armed. The service logs the outcome
of the reset on expiry. A system freeze can prevent the timer from running.
The SMU forgets the offset at reboot and sometimes on resume, so the shell calls
`ApplySavedTuning` at login and after waking.

## NVIDIA clock offsets

**Settings → Graphics → Check clocks** inspects an awake NVIDIA card.
ASUS Control opens this pane from **Advanced → Graphics**. The pane never
queries the driver at startup. It checks the PCI device's kernel driver,
vendor and runtime power state first, then opens the installed 64-bit
[NVIDIA management library](https://docs.nvidia.com/deploy/nvml-api/620/api/group__nvmlDeviceQueries.html)
without attaching other cards. Only P0 domains with a valid offset and
range including zero are offered. A positive offset can overclock the
GPU. An unstable change can crash applications or the whole machine.

`/usr/libexec/dashi/dashi-gpu-clocks inspect CARD` runs as the desktop
user. The JSON response has the card's `id` (GPU UUID) and `graphics` and
`memory` entries, each null or `{min, max, current}` in MHz. This is a
short-lived client. The system bus service retains its device restrictions
and the applet never gets a GPU handle.

An explicit review and administrator approval through pkexec
(`dev.dashi.hardware.gpu-clocks`) authorize one
`try CARD GPU-UUID graphics|memory FROM TO`. The helper serializes trials
and checks the identity, previous offset and live range again before
[asking the driver](https://docs.nvidia.com/deploy/nvml-api/620/api/group__nvmlDeviceCommands.html)
to change one domain. Only after readback matches does it write `trial`
on a line. A single `k` byte on its answer pipe within 30 seconds keeps
the change. Closing the pane, a lost client, timeout or any other response
requests restoration. The helper reports `kept` or `restored` after
verification. A conflicting change by another tool or a failed restore
is reported as an error.

The timer cannot guarantee recovery from a crash, forced termination or
driver failure. Save work before trying a change. Zero is the stock offset.
Kept offsets last until the driver resets them. They are never included
in profiles, imported, or replayed on login or resume. This control changes
clock frequencies, leaving voltage and the GPU power budget alone.

## Keyboard effects

The GA403WR has a single RGB zone. Brightness remains the keyboard LED's
`kbd-backlight` knob. With `lighting.aura`, `SetAura` takes one JSON string
up to 512 bytes and returns the effect it sent.

```json
{"mode":"breathe","primary":[64,128,192],"secondary":[0,0,0],"speed":"medium","direction":"right"}
```

Both colours contain three integers in 0–255, in RGB order. The effects are
`static`, `breathe`, `rainbow-cycle`, `rainbow-wave` and `pulse`. Speeds are
`slow`, `medium` and `fast`. Directions are `right`, `left`, `up` and `down`.
Invalid or extra fields are refused. The helper accepts no device path or
packet from an applet. The applet proxy requires `hardware.lighting`.

The model must declare both RGB and the Aura controller (`0b05:19b6`). The
helper checks its HID descriptor for report 0x5d with 127 output bytes and
sends the effect, set and apply messages padded to the declared length.
See the [model report](https://gitlab.com/asus-linux/asusctl/-/merge_requests/285)
and the [output length investigation](https://gitlab.com/asus-linux/asusctl/-/merge_requests/282).
The controller has no reliable colour readback. `lighting.auraSettings`
is null until the first successful write. The last effect goes to
`aura.json` in the helper's state directory. Only that effect is sent
again at service start and on the shell's `ApplySavedTuning` request.

## The Slash bar

The lid's light bar on recent ROG laptops (the G14 2024 and 2025, G16, the
2025 Strix G16) is a USB HID device with no kernel driver of its own; asusd
used to drive it. dashi-hardware drives it itself, over hidraw, with asusd's
protocol, in `crates/dashi-hardware/src/slash/`. asusctl is MPL-2.0, so none
of its code is in Dashi: the packets (`slash/packet.rs`) are implemented clean
room (docs/conventions.md, "Licenses") from `docs/cleanroom/slash-protocol.md`,
a spec of facts only (bytes, lengths, orderings, ranges) written by someone
who read asusctl, by someone who read only that spec. `slash/vectors.rs`
checks every test vector in the spec byte for byte, and `slash/tests.rs` what
each change and restore sends.

- **Found** by the model database's `lighting.slash.usb` (`0b05:19b6` on the
  2025 G14): the hidraw node whose `device/uevent` has
  `HID_ID=0003:<vendor>:<product>` (USB); with several, the one whose report
  descriptor declares the bar's report id. Looked up on every call, since the
  node can change when the device comes back.
- **Written** with `write()` on `/dev/hidrawN`, one packet at a time at the
  length asusd uses (32 bytes zero-padded for init, on/off, the animation and
  "save"; 6, 7, 12 or 13 bytes for the rest). Report id `0x5d`, or `0x5e` for
  the 2024 bar (`0b05:193b`). Nothing is read from it.
- **Remembered**: the bar can't be read back and forgets at boot, so what the
  helper last set is kept in its state file (`slash` in `state.json`) and sent
  again, with asusd's start-up sequence (two init packets, on/off, options,
  the animation, the boot, sleep, shutdown, battery and low-battery flags),
  when the service starts and at every `ApplySavedTuning` (the shell calls it
  at login and after waking). A bar the helper never set is left alone. The
  first `SetSlash` sends every setting (the bar's state is unknown until then);
  later ones send only what changed.

`Slash()` returns:

```json
{
  "available": true, "reason": "", "device": "hidraw5", "saved": true,
  "enabled": true, "mode": "bounce", "brightness": 255, "interval": 0,
  "showOnBoot": true, "showOnShutdown": true, "showOnSleep": true,
  "showOnBattery": true, "showBatteryWarning": true, "showOnLidClosed": true,
  "modes": ["static", "bounce", "slash", "loading", "bit-stream", "transmission", "flow", "flux",
            "phantom", "spectrum", "hazard", "interfacing", "ramp", "game-over", "start", "buzzer"],
  "limits": {"brightness": [0, 255], "interval": [0, 5]}
}
```

or `{"available": false, "reason": "not-in-database" | "no-device"}`. Before
the first `SetSlash` the values are asusd's defaults (`saved: false`).
`SetSlash` takes the same keys (`enabled` `b`, `mode` `s`, `brightness` and
`interval` any integer type, clamped to `limits`, the six `show…` flags
`b`). As in asusd, a `brightness` without `enabled` turns the bar on above 0
and off at 0, and turning it on at brightness 0 turns it on at `0x88`.
`interval` is the pause between plays (0 shortest). The `show…` flags say
when the bar plays: at boot and shutdown, while asleep, on battery, with the
lid closed, and the low-battery warning; whether each holds on a given model
is the firmware's.

## Monitors

External monitors are reached over DDC/CI: the VESA protocol on the display
cable's I²C wires (address 0x37), through the kernel's `/dev/i2c-N`
(`i2c-dev`, loaded by `/usr/lib/modules-load.d/dashi-hardware.conf`). The code
(`src/ddc/`) is written from the VESA DDC/CI and MCCS specs; no ddcutil code,
and no dependency on it.

Which monitors: every connector under `/sys/class/drm` that is `connected`
and not a built-in panel (`eDP`, `LVDS`, `DSI`: never asked, never opened), on
the I²C buses sysfs links to that connector (`card1-DP-2/i2c-15`, or its
`ddc` link). A bus that belongs to no connected external display is never
opened. The connectors are looked at every two seconds (cheap file reads);
each monitor found is asked once per plug-in, on a thread of its own: its
capabilities string, then a Get of each allowlisted control it offers. One
that never answers is `"ddc": "none"` and isn't asked again until it is
unplugged (or its EDID changes). Nothing here takes the machine's lock, and
no method waits on a monitor.

`Displays()` returns:

```json
{"displays": [{"connector": "DP-2", "card": "card1", "make": "ASUS", "model": "XG27JCEG",
  "ddc": "ready",
  "controls": {"brightness": {"value": 70, "min": 0, "max": 100},
               "input": {"value": 15, "choices": [17, 18, 15, 26]}}}]}
```

`ddc` is `probing` (being asked), `ready` or `none`. `make` comes from the
EDID's maker code (`AUS` is ASUS; an unknown code stays as its three letters),
`model` from its name descriptor or else the capabilities string. No serial
number is read or reported.

**The allowlist.** Only these controls, and of them only what the
monitor's capabilities offer:

| Name | VCP code | Kind |
| --- | --- | --- |
| `brightness` | 10 | range, 0 to the monitor's max |
| `contrast` | 12 | range |
| `colour-preset` | 14 | one of the monitor's values |
| `volume` | 62 | range |
| `mute` | 8D | one of the monitor's values (1 on, 2 off) |
| `input` | 60 | one of the monitor's values |
| `sharpness` | 87 | range |
| `saturation` | 8A | range |
| `picture-mode` | DC | one of the monitor's values |

A range is clamped to 0…max as the monitor reported it; an enumerated value
must be one the monitor listed, or the call fails. **Never written, by
construction** (the frame builder can't make them, and the bus refuses any
other frame; `ddc::wire_tests` holds it): the factory resets (04, 05, 06,
08), Save Current Settings (command 0C), power (D6), the firmware's codes
(C6, C8, C9, DF) and every maker's own (E0 to FF). The only frames that reach
a bus are Get VCP, Capabilities Request, and Set VCP of an allowlisted code.

**The wire.** Spec timing: 40 ms after a Get before reading, 50 ms after a
Set or a capabilities request, 50 ms between requests, checksums both ways;
a bad, busy (null) or failed reply is asked again, four times in all, 100 ms
apart. One request at a time per monitor: its thread is the only one that
talks to its bus. Writes coalesce: a dragged slider leaves one value waiting
per control, the newest, never a queue; once nothing more waits, each written
control is read back and `DisplaysChanged` sent. A monitor unplugged
mid-request fails that request and its thread ends when the poll sees it gone.

Dashi's own monitor: the ASUS XG27JCEG's capabilities and values, recorded,
are `data/fixtures/xg27jceg/` (no serial number; its EDID is a synthetic one
with only the maker and model). On a fake tree (`--sysfs-root`), bus N's
monitor is the recording `DIR/dashi-ddc/i2c-N.txt` (no file: no answer).

## Mice

Logitech mice that speak HID++ 2.0 (the MX line: an MX Master 3S, Dashi's
owner's), on a Logi Bolt or Unifying receiver or straight over Bluetooth. Their
methods and signals are on an interface of their own,
`dev.dashi.Hardware1.Mice` on the same object, so an applet allowed the mice
(`hardware.mice`) reaches nothing of the machine. The code is
`src/mice/` (decisions.md D1670 to D1679).

**Who drives them.** Nobody, until the session's shell calls `Drive("")`:
then the service opens the HID++ nodes, sends each mouse its saved settings,
and sends the shell, and only the shell, what its diverted buttons did
(`Button`). The session leaving the bus lets go of them. While OpenLogi's agent
runs, the shell calls `Drive("openlogi")` instead: the service gives back the
buttons it diverted, closes the nodes and says so (`"driver": "other",
"drivenBy": "openlogi"`), and `Set`, `SetButton` and `SwitchHost` fail with
`NotSupported`. The shell looks every five seconds (a process of the person's
named `openlogi-agent`: the service, with `ProtectProc=invisible`, can't see
it). Dashi never stops, disables or removes OpenLogi. A development run never
calls `Drive` (a fake service on the session bus it does).

| Method | In | Out | Notes |
| --- | --- | --- | --- |
| `Mice.List` | | `s` JSON | Below. Answers from what is known: never waits on a mouse. |
| `Mice.Set` | `s id`, `a{sv}` | `s` JSON | `dpi` (u, the nearest the mouse offers), `smartShift` (u 0–254, 0 always free-spinning), `freeSpin` (b, the wheel free-spins and SmartShift is off), `hiResScroll`, `invertScroll`, `invertThumbWheel` (b); checked, saved, sent; returns the mouse's entry. `everyday`. `InvalidArgs` for an unknown key, a wrong type or a value the mouse lacks; `NotSupported` while Dashi doesn't drive the mice or no such mouse is there. |
| `Mice.SetButton` | `s id`, `s control` (hex, `c3`), `s action` | `s` JSON | One of `native` (the mouse's own), `overview`, `desktop-next`, `desktop-previous`, `launcher`, `media-play-pause`, `media-next`, `media-previous`, `volume-up`, `volume-down`, `volume-mute`, or `shortcut:CHORD` (`shortcut:ctrl+shift+z`, sent to the focused window). Only a control the mouse can divert, never the left or right button. `everyday`. |
| `Mice.SwitchHost` | `s id`, `u host` (0-based) | `s` JSON | Easy-Switch: the mouse goes to that paired computer, and leaves this one. `everyday`. |
| `Mice.Drive` | `s other` | `s` JSON | The session's alone (an applet's proxy never lets it through): `""` Dashi drives the mice and this caller hears `Button`; `openlogi` OpenLogi does. `everyday`. |

| Signal | Args | When |
| --- | --- | --- |
| `Mice.Changed` | `s` JSON | `List()` changed: a mouse came, went, woke, its battery moved, a setting was written. |
| `Mice.Button` | `s` JSON | Sent to the driving session only: `{"mouse": "046d:b034", "control": "c3", "action": "overview", "phase": "down"\|"move"\|"up", "dx": i, "dy": i, "dpi": u\|null}`. `move` comes only while a control whose action is `overview` is held: its movement, in the mouse's counts. |

`List()` returns, for the 3S (`data/fixtures/mx-master-3s/list.json`, written
by the Rust tests and parsed by the applet SDK's):

```json
{"driver": "dashi", "drivenBy": null,
 "mice": [{"id": "046d:b034", "name": "MX Master 3S", "connection": "bluetooth", "online": true,
   "battery": {"percent": 45, "charging": false},
   "dpi": {"value": 1000, "min": 200, "max": 8000, "step": 50},
   "smartShift": {"value": 10, "min": 0, "max": 254, "freeSpin": false},
   "hiResScroll": false, "invertScroll": false, "invertThumbWheel": false,
   "hosts": {"count": 3, "current": 0, "paired": [true, false, false]},
   "buttons": [{"control": "c3", "action": "overview", "movement": true}]}]}
```

`driver` is `none`, `dashi` or `other`. `id` is the model (`046d:` and its
wireless product id), and the settings are kept per model in
`/var/lib/dashi-hardware/mice.json`: one 3S's settings are another's, over
Bolt or Bluetooth alike. A field the mouse lacks is null (`dpi` as a list of
`choices` when it has no range). `buttons` lists the controls that can be
diverted, `movement` those that can send the hand's movement. By default the
gesture button (`c3`) is `overview` and everything else is `native`: the mouse
as it came.

**The gesture button.** Held, the mouse sends its movement over HID++ instead
of moving the pointer ("raw XY" divert), so the pointer stays put. The shell
feeds it to the trackpad's swipe (gestures.ts `swipeDriver`, at 500 pixels
per inch of hand travel): up opens Mission Control, down closes it, sideways
moves between the Desktops of the pointer's screen, following the hand; a
press and release that went nowhere opens or closes it. The other actions run
the keymap's bindings (`space-right`, `launcher`, `volume-up`, …), so they work
with no applet open.

**The allowlist.** HID++ features and, of each, the functions the service may
call; the request builder refuses anything else, and `mice::wire_tests` holds
it:

| Feature | Functions |
| --- | --- |
| 0x0000 Root | getFeature (only of the features below), ping |
| 0x0005 Device name and type | count, name, type |
| 0x1000 Battery, 0x1004 Unified battery | status, capabilities |
| 0x1814 Change host, 0x1815 Hosts info | info, set current host; info, host info |
| 0x1B04 Reprogrammable controls | count, control info, get and set reporting (divert and raw XY only: never persistent, never a remap) |
| 0x1D4B Wireless status | its event (the mouse woke or reconnected) |
| 0x2110, 0x2111 SmartShift | get and set the ratchet |
| 0x2121 Hi-res wheel | capabilities, get and set the mode (never the wheel to HID++) |
| 0x2150 Thumb wheel | info, get and set (inverted only, never diverted) |
| 0x2201 Adjustable DPI | sensors, the DPI list, get and set |

The receiver is asked only its pairing register's entries (0xB5, slots 1 to
6), read-only. **Never**, by construction: firmware and its updates
(0x0003, 0x00C2, 0x00C3, 0x00D0), pairing or unpairing (no receiver register
is written), onboard profiles and memory (0x8100), the report rate (0x8060),
the factory and test features (0x1602, 0x18xx, 0x1E00, 0x1E02, 0x1EB0), and a
control's persistent divert or remap. A setting is sent again when a mouse
wakes or reconnects (the receiver's connection notice, `0x1D4B`).

**Privacy.** Only what a diverted button did leaves the service, and only to
the driving session. Ordinary clicks, movement and scrolling are never read
as such: a receiver's DJ input reports (report ids 0x20 and 0x21, keystrokes
included) on the same node are dropped unread, and nothing is logged.

**Which nodes.** A hidraw node whose device is a Bolt (`046d:c548`) or Unifying
(`046d:c52b`, `046d:c532`) receiver, or a Bluetooth Logitech device, and whose
report descriptor declares HID++'s long report. Wired USB mice are not
supported. The kernel's `hid-logitech-hidpp` keeps driving the mice: it turns
on hi-res scrolling itself, so `hiResScroll: false` may slow the wheel down.

On a fake tree, `DIR/dashi-hidpp/hidrawN` (`bluetooth` or `bolt`) makes that
node a recorded 3S (`src/mice/fake.rs`, from OpenLogi's recording), and hex
lines appended to `DIR/dashi-hidpp/hidrawN.events` are sent as its reports
(`data/fixtures/mx-master-3s/README.md`).

**Switching from OpenLogi and back.** The person does it; Dashi never touches
OpenLogi. To let Dashi drive: `systemctl --user disable --now
openlogi-agent.service`; within five seconds the shell sees it gone and
calls `Drive("")`. To go back: `systemctl --user enable --now
openlogi-agent.service`; within five seconds Dashi gives the mouse back.

## The boot guard

`dashi-hardware-boot.service` runs early at boot and counts: a boot that
never reaches `dashi-hardware-clean.service` (ordered at shutdown) counts as
failed. Saved tuning is applied only after a clean boot; two failed boots in
a row clear it (`reset: true`, which the shell shows once). Values that can
freeze the machine are applied with a countdown (`confirmWithin`) first, and
saved only once confirmed. A graphics card switch the last shutdown began and
never finished is dropped at boot, not tried again (below).

## The graphics card switch

`dgpu-disable` turns the graphics card off in the firmware: off the bus and
unpowered, from the next start until it is turned on again (the firmware
keeps it across boots). It is a last resort, by hand (`dashi-hardware set
dgpu-disable true` as root), for a model whose card can't sleep any other
way: nothing in the shell sets it, and Settings' Integrated is cardwire's,
at once, with no restart (decisions.md D1402). A card switched off and on
again within one boot also leaves cardwire unable to block it until
`cardwired` restarts ("Laptops, and a card that comes back", below). A `Set` writes nothing: it keeps the value in the
state file, and `Describe` says `pendingReboot`. A `Set` to what the firmware
has already drops the change. `true` is refused while `gpu-mux` is 0 (the
screen runs on the card; the firmware refuses it too).

Why never at once: `asus-armoury` (kernel 7.3.4, read 2026-12-07) writes
`dgpu_disable` to the firmware as it is written; it raises `pending_reboot`
for the MUX, `panel_hd_mode`, the eGPU and the APU's memory, never for it,
so there is no "next start" to ask for. The G14's firmware (DSDT `WMNB`, device `0x00090020`, BIOS 312), on
1, records it for the next start, asks the kernel to eject the card (`Notify`
3 on `PEGP`) and waits up to 15 s for the eject's `_EJ0`, which cuts the
card's power (`GPP9.PG00._OFF`); the kernel removes the card's functions
first. NVIDIA's driver (620.70.06, `nv_pci_remove`) waits, holding the
device, until no process has the card open. On 2026-12-07 at 00:21 the owner
wrote 1 by hand while the card was held (`cardwired` keeps `/dev/nvidia*`
open for its whole life): the removal waited ("non-zero usage count"), the
firmware gave up 15 s later ("Failed to set current_value"), and the next
reboot hung after "Journal stopped". On 0 the firmware asks the kernel to
look for the card again (`Notify` 0, twice) and waits up to about 30 s for
it to answer.

So `dashi-hardware-graphics.service` makes the change at shutdown
(`dashi-hardware apply-card-switch`, its `ExecStop`). It starts before the
display manager, the user sessions, `cardwired`, NVIDIA's daemons and
`basic.target`, so it stops after all of them. Then, turning the card off:

1. `gpu-mux` 0, or two graphics cards on the bus: the change is dropped.
2. Any process holding the card (an open file or a mapping of one of
   NVIDIA's nodes, `/dev/nvidia*`, or of the card's own DRM and sound nodes,
   read from `/proc`): nothing is done, the change waits for the next
   shutdown, and `heldBy` names them.
3. The change is marked begun; the card's functions are removed (its audio,
   then the GPU: `/sys/bus/pci/devices/<pci>/remove`), each within 15 s.
4. `dgpu_disable` is written, within 45 s, and read back: the firmware keeps
   the value even when its eject times out and the write fails, so what it
   reads is what counts. The change is cleared.

Turning it on removes nothing (the card is off the bus) and writes 0 the
same way. A change marked begun that a boot finds (the shutdown hung, or the
power went) is dropped by `dashi-hardware-boot.service`, so a change that
hangs a shutdown never hangs a second one. The journal says each outcome.

The graphics card is a display function (PCI class `0x03`) made by NVIDIA
(`0x10de`) or whose `boot_vga` is 0, and what shares its slot. The G14's
Radeon is class `0x038000` with no `boot_vga`, so it is never taken for it.

## The service's sandbox

`dashi-hardware.service` runs as root, because what it writes is root's, but it
sees little else. `systemd-analyze security` scores it 1.4 (it was 7.5), and
`scripts/check-units.ts` (H17, run by `bun run check` and the tests) fails the build above 5.0. Each
setting, and what it leaves open:

| Setting | Why it is safe here |
| --- | --- |
| `ProtectSystem=strict`, `ProtectKernelTunables=yes`, `ReadWritePaths=/sys/class /sys/devices /sys/firmware/acpi`, `StateDirectory=` | Everything is read-only except those sysfs subtrees (firmware attributes, platform profile, power supply, LEDs, hwmon, cpufreq, the PCI config file the SMU is reached through, and the legacy `firmware/acpi/platform_profile`) and `/var/lib/dashi-hardware`. The rest of `/sys` (`/sys/module`, `/sys/kernel`) and `/proc/sys` are read-only. |
| `DevicePolicy=closed`, `DeviceAllow=char-hidraw rw`, `DeviceAllow=char-i2c rw` | The Slash bar's `/dev/hidrawN`, a Logitech receiver's or mouse's ("Mice"; opened only once the session drives them) and the I²C buses (`/dev/i2c-N`, external monitors' DDC/CI; the service opens only a connected external display's), and no other device. |
| `PrivateNetwork=yes`, `RestrictAddressFamilies=AF_UNIX` | The system bus is a path socket, which a private network still reaches. |
| `NoNewPrivileges`, `CapabilityBoundingSet=CAP_SYS_RAWIO CAP_DAC_OVERRIDE`, `SystemCallFilter=@system-service` less `@privileged @resources`, `MemoryDenyWriteExecute`, `LockPersonality`, `RestrictSUIDSGID`, `SystemCallArchitectures=native` | No other capability, no privileged or resource-limit call, no new executable memory. |
| `ProtectHome`, `PrivateTmp`, `ProtectProc=invisible`, `ProcSubset=pid`, `ProtectKernelModules`, `ProtectKernelLogs`, `ProtectClock`, `ProtectHostname`, `ProtectControlGroups`, `RestrictNamespaces`, `RestrictRealtime`, `UMask=0077`, `LimitCORE=0` | Nothing it needs. |

Checked in the VM:
the unit starts, takes the bus name and answers `Describe`, `BootGuard`,
`Get` and `Slash` over the system bus; with this sandbox a write to an LED, a
write to a PCI config file and an open of a hidraw node work, a write to
`/sys/module` or `/etc` and an open of a disk do not.

On the G14, [Linux PCI sysfs](https://github.com/torvalds/linux/blob/master/drivers/pci/pci-sysfs.c)
limits a config file opened without `CAP_SYS_ADMIN` to 64 readable bytes.
The SMN registers are at `0xB8` and `0xBC`. The unit uses
[`OpenFile=`](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html#OpenFile=)
to pass a read-only handle for just `0000:00:00.0/config`. The helper
checks its identity and AMD vendor, and opens the writer under the existing
sandbox. The handle is optional so other hardware still works without it.
The kernel may warn about access to its SMN index. Userspace cannot take
the kernel's SMN lock. Avoid running another SMN tuning tool at the same
time. A changed index aborts the transaction.

`dashi-hardware-boot.service` and `-clean.service` read sysfs and write the
state file, so they have no capabilities, no devices, and a read-only `/sys`
(0.9 each). `dashi-hardware-graphics.service` (1.4) also writes under
`/sys/devices` (the card's `remove` files and `dgpu_disable`) and reads every
process's open files and mappings, so `/proc` is not hidden (`ProcSubset=pid`
still is) and it keeps one capability, `CAP_SYS_PTRACE`, which reading
another user's takes. No network, no devices, no other capability.

## The CLI

`dashi-hardware describe | get KNOB | set KNOB VALUE | co [--per-core a,b,…] VALUE | fan-curve FAN [POINTS] | slash [set KEY=VALUE… | restore] | displays [set CONNECTOR KEY=NUMBER…] | mice [set ID KEY=VALUE… | button ID CONTROL ACTION | host ID N] | boot-guard | apply-card-switch`,
for testing on real hardware as root (`slash set mode=flow brightness=200
showOnSleep=off`; `slash restore` sends the saved settings again). `--sysfs-root DIR` reads and writes a
fake tree instead of `/sys` (tests, the VM: `data/fixtures/ga403wr/` holds the
G14's, captured read-only); with it the SMU is simulated, and the Slash bar's
packets are written, one hex line each, to `DIR/.dashi-hardware/slash-hidrawN.log`.
`displays` asks every external monitor as `Displays()` does and prints it;
`displays set DP-2 brightness=40` writes once, reads back and prints again
(`--sysfs-root data/fixtures/xg27jceg` answers from the recording).
`mice` drives the mice for a moment, prints `List()`, and with `set`, `button`
or `host` changes one first (`mice set 046d:b034 dpi=1600`); it gives the
buttons back as it ends, and the session takes them again within five seconds.
(`--sysfs-root data/fixtures/mx-master-3s` answers from the recording.)

## cardwire

Graphics switching is cardwire's (Open Gaming Collective,
<https://github.com/OpenGamingCollective/cardwire>, GPL-3.0), packaged as
`dashi-graphics` (`spin/rpm/dashi-graphics.spec`). It is not part of
dashi-hardware: the shell (`src/graphics/`) talks to it directly. Read from
upstream's source on 2026-11-05: the main branch (0.13.0-alpha.1, commit
`0b3f2e5`) and the tag `v0.12.3`, the version Terra ships for Fedora 44. The
introspection XML (`org.opengamingcollective.cardwire.xml`) is the same in
both; the one difference a client sees is `GetDevice`'s struct (below).
Upstream calls it early ("expect breaking changes"): parse every reply
defensively and treat a missing name as "no cardwire".

How it works: an eBPF LSM program returns `ENOENT` for opens of a blocked
card's nodes (`/dev/dri/cardN`, `/dev/dri/renderDN`, `/dev/nvidiaN`, its PCI
`config`), so the card stays bound and can reach D3cold, and nothing needs a
logout. It removes nothing and powers nothing off: the card sleeps only if
NVIDIA's driver runtime-suspends it, which takes its runtime D3 on
(`/proc/driver/nvidia/gpus/<pci>/power`, "Runtime D3 status": `Enabled
(fine-grained)`) and no process at work on it. On the G14 (GA403WR,
620.70.06) that line read `Disabled by default`, so in Integrated the card
stayed in D0 (15 to 17 W at idle, against 8 W with it switched off in the
firmware); dashi-comp also held NVIDIA's fds for nothing (compositor.md,
"The graphics card sleeps"; decisions.md D1400, D1404). dashi-nvidia now ships
`options nvidia NVreg_DynamicPowerManagement=0x02`
(`spin/dashi-nvidia/usr/lib/modprobe.d/dashi-nvidia.conf`, D1407, superseding
D1404), so after one reboot the line reads `Enabled (fine-grained)` and the
card can reach D3cold in Integrated with no restart (laptop proof pending). A block applies to
opens after it: an app already holding the card keeps it. It needs `bpf` among the active LSMs (`/sys/kernel/security/lsm`);
the daemon refuses to start without it.

| | |
| --- | --- |
| Bus | system |
| Name | `org.opengamingcollective.cardwire` (also `net.hadess.SwitcherooControl`, a switcheroo-control shim, when it can take the name) |
| Daemon | `cardwired`, unit `cardwired.service` (`Type=dbus`, root) |
| Root object | `/org/opengamingcollective/cardwire`, with `org.freedesktop.DBus.ObjectManager` |
| GPU objects | `/org/opengamingcollective/cardwire/Gpu/<id>` (`id` 0, 1, … as cardwire numbers them) |
| Config, state | `/etc/cardwire/cardwire.toml`, `/var/lib/cardwire/` |
| Access | the bus policy lets any local user call everything; there is no polkit check |

### Modes

`u` everywhere: `0` Integrated, `1` Hybrid, `2` Manual, `3` Smart.

- **Integrated**: the offload card (discrete and not the default) is blocked
  for every process.
- **Hybrid**: nothing is blocked.
- **Smart**: blocked by default; a process is let through when its
  environment asks (`CARDWIRE_ALLOW=1`, `CARDWIRE_FORCE_DGPU=1`,
  `CARDWIRE_FORCE_GPU=<id>`, checked at exec), when its app's stored policy
  allows it (matched on the process name, or Steam's `SteamAppId`), or when
  `RequestProcessAccess` grants its PID.
- **Manual**: per-GPU `Block`; only on machines cardwire classes as desktops.

Laptops (an offload discrete card) get Integrated, Hybrid and Smart;
`AvailableModes` says which. Setting Integrated or Smart elsewhere fails with
`org.freedesktop.DBus.Error.NotSupported`.

*Laptops, and a card that comes back* (0.12.3, read 2026-12-07): a card is
discrete to cardwire only if its Vulkan instance says `DiscreteGpu` or its
EGL device query says so, both in `cardwired`'s own process; the default GPU
is the one driving the connected panel (`check_default_drm_class`, from the
connectors' sysfs status; `boot_vga`, 0 on the G14's NVIDIA card and absent
on its AMD GPU `0000:65:00.0`, plays no part). A laptop is a discrete card
beside a default one. When `cardwired` starts with the NVIDIA card off the
bus (switched off in the firmware at boot), NVIDIA's userspace in that
process starts without it, and a card that comes back later is seen only
through Mesa's EGL ("EGL driver found the device but doesn't support querying
GPU type"): not discrete, so not a laptop, and Integrated and Smart fail with
`NotSupported`, at its own startup (it reapplies the saved mode) and at each
`Mode` set. `RefreshGpu` re-enumerates in the same process and changes
nothing (G14, 2026-12-07 02:21). Restarting `cardwired` does. Dashi doesn't
restart it: it never switches the card off within a boot, so cardwired always
starts with the card as it stays (decisions.md D1403). On Hybrid and Manual it starts
`nvidia-powerd`; on Integrated and Smart it stops it.

### Root object interfaces

| Interface | Member | Signature | Notes |
| --- | --- | --- | --- |
| `…cardwire.Mode` | property `Mode` | `u`, read-write | The applied mode. Setting it switches and saves. `PropertiesChanged` is emitted on every change, automatic ones included. |
| | `AvailableModes()` | → `au` | `[0, 1, 3]` on a laptop, `[1, 2]` otherwise. |
| `…cardwire.Config` | properties `AutoApplyGpuState` `b`, `BatteryAutoSwitch` `b`, `BatteryAutoSwitchMode` `u`, `ExperimentalNvidiaBlock` `b`, `ExternalDisplayAutoSwitch` `b` | read-write | Each setter saves `cardwire.toml`. `SaveToFile()` saves too. |
| `…cardwire.SmartPolicy` | `RequestProcessAccess(u pid, s policy, u value)` | | `policy`: `Default` (nothing), `Allow_dGPU` (`value` ignored), `Force_dGPU` (`value` 1: the iGPU is hidden from it), `Force_GPU` (`value`: a GPU id). Fails when the PID doesn't exist. Lasts until the process exits. |
| | `GetProcessStatus(u pid)` | → `s status`, `au gpu` | `status` `Allowed`, `Forced` or empty; `gpu` empty or one id. |
| | `GetAppPolicies()` | → `a{s(sasasu)}` | app key (lower-case process name) → (display name, desktop file id as a 0–1 element array, icon name as a 0–1 element array, policy). Policy `0` Blocked, `1` Allowed, `2` Forced. |
| | `SetAppPolicy(s app, i policy)` | | `policy` 0–2, persistent (cardwire's SQLite database). |
| | signal `NewAppAdded` | `(s(sasasu))` | An app found in the XDG desktop entries the first time it runs, added as Blocked. |
| `…cardwire.Logger` | `ProcessBlocked()` | → `a((tu)usus)` | Recent opens cardwire refused: ((seconds, nanoseconds) since the epoch, PID, process name, GPU id, Wayland app id). |
| | signal `ProcessBlockedChanged` | `((tu)usus)` | One such entry, as it happens. |
| `…cardwire.Debug` | `GetPciDevices()` | → `a{s(sssssssss)}` | PCI address → (IOMMU group, vendor id, device id, vendor name, device name, driver, class, parent PCI, child PCI). |
| | `RefreshGpu()` | | Re-scans PCI; rebuilds the GPU objects when they changed. |
| `…cardwire.Manager` | `Status()` | | Returns nothing; a liveness check. |

### GPU objects

Interface `org.opengamingcollective.cardwire.Gpu`:

| Member | Signature | Notes |
| --- | --- | --- |
| `GetDevice()` | 0.12.3: → `(ssuubbbbssbs)`; main: → `(ssuubussa{sv})` | 0.12.3: name, PCI address, render minor (`renderD<n>`), card minor (`card<n>`), default, discrete, virtual, available, vendor, driver, NVIDIA, NVIDIA minor (a string). main: name, PCI address, render, card, default, type (`0` integrated, `1` discrete, `2` virtual, `3` other, `4` unavailable, `5` unknown, `6` external), vendor, driver, extra properties (`NvidiaMinor`). Read it by its signature. |
| property `Block` | `b`, read-write | Whether every node of the card is blocked. Setting it works only in Manual mode (`AccessDenied` otherwise), never on the default GPU or one driving a screen. |
| property `Env` | `as`, read | The environment that routes an app to this card, as a flat list of name, value, name, value (`CARDWIRE_FORCE_DGPU 1 __NV_PRIME_RENDER_OFFLOAD 1 __GLX_VENDOR_LIBRARY_NAME nvidia …`, or `DRI_PRIME pci-…` for AMD and Intel). |
| property `Launchable` | `b`, read | Whether an offload launch on it can work now: available and not blocked, or blocked in Smart mode (where the policy can grant access). |
| `PowerState()` | → `s` | The card's `/sys/bus/pci/devices/<pci>/power_state`, with its newline: `D0`, `D3hot`, `D3cold`. |
| signal `PowerStateChanged` | `s` | Polled every 500 ms, sent on change. |
| `Lsof()` | → `a{sas}` | Device node path → the **process names** (`/proc/<pid>/comm`) holding it open: `/dev/dri/card<n>`, `/dev/dri/renderD<n>`, and on NVIDIA `/dev/nvidia<n>` and `/dev/nvidiactl`. Names only, no PIDs, deduplicated per node only when adjacent. |

### Listing what uses the card

`Lsof` gives names, not PIDs, and the shell needs PIDs to quit an app and to
match windows, so the holders list is the shell's own scan of
`/proc/*/fd/*` for links to the card's nodes (the paths `GetDevice` gives:
`/dev/dri/card<card>`, `/dev/dri/renderD<render>`, `/dev/nvidia<minor>`). As
the person, it sees only their own processes, which are the ones it can quit;
`Lsof` (run as root) can name the rest ("and 2 system processes").
dashi-comp is never listed: it holds the card only while a screen is
connected to it, a client's buffer only the card can read is on screen, or
the shell keeps it (`gpu-keep`, `docs/compositor-ipc.md`), and quitting it
would end the session.

The battery and graphics monitors share a worker. It stops at each
process's first matching descriptor and includes the parent pids needed to
name a helper by a window. Display status, power and draw are read
asynchronously. A burst of refreshes during a scan asks for one more look
and discards the outdated result. Automatic needs a fresh successful read
of holders and external ports before putting the card to sleep. Quit asks
for its own scan, then checks the process name, start time and matching
descriptor again just before SIGTERM. A failed scan never authorizes Quit.

### What cardwire decides on its own

`BatteryAutoSwitch` switches modes on UPower's `OnBattery` (to the configured
modes for battery and AC), and `ExternalDisplayAutoSwitch` goes to Hybrid
while a screen is connected to the blocked card. Both are Dashi's policy
(`src/graphics/`), and both are off by default (0.12.3's flat
`cardwire.toml` and main's nested one, which migrates the flat keys, agree).
`dashi-graphics` ships no `cardwire.toml` (cardwired writes that file
itself); the shell sets the two properties to `false` when it finds them on,
and sets `Mode` itself.

## asusd

Dashi drives the GA403WR's Slash bar and single-zone Aura keyboard
directly. The G14 needs no asusd service. On a different model that needs
AniMe Matrix or per-key RGB from [asusctl](https://github.com/OpenGamingCollective/asusctl),
asusd may be installed for those lights only, configured to leave the
platform profile, EPP and the charge limit to Dashi's recipe (one writer per
knob); it would also drive a Slash bar at its start-up, so the two shouldn't
both run on a machine with one. Read from asusctl 6.5.0 (Terra's Fedora
build) and upstream's source on 2026-11-05.

Packaging: Terra (enabled by dashi-release) carries `asusctl`, so Dashi's
COPR need not. Dashi doesn't install it.

| | |
| --- | --- |
| Bus | system |
| Name | `xyz.ljones.Asusd` |
| Daemon | `asusd`, unit `asusd.service` |
| Config | `/etc/asusd/asusd.ron` (and `aura.ron`, `fan_curves.ron`) |

### Keeping asusd off Dashi's knobs

In `/etc/asusd/asusd.ron`:

- `change_platform_profile_on_ac: false` and
  `change_platform_profile_on_battery: false` — asusd won't set a platform
  profile when the cable changes (Dashi's Automatic does).
- `platform_profile_linked_epp: false` — asusd won't write EPP with the
  profile (the recipe owns EPP).
- The charge limit is the open question (spec, milestone 2): asusd stores a
  `charge_control_end_threshold` and re-applies it at start-up, and there is
  no config flag to disable that alone. Set asusd's stored value to `100` (no
  limit) so it writes nothing meaningful, and let Dashi's boot unit write the
  real limit after; or, if that races, don't enable `asusd.service`'s
  charge restoration path. Dashi owns `charge-limit` either way.

asusd must not own fan curves either: Dashi writes `asus_custom_fan_curve`
through the kernel (above). Leave asusd's `fan_curves.ron` at its defaults and
don't drive its fan interface.

### Keyboard and Aura lighting

Interface `xyz.ljones.Aura` at `/xyz/ljones/Aura`. `Brightness` (read-write),
`LedMode` and `LedModeData` (the effect), `LedPower` (per-zone power), and the
read-only `DeviceType`, `SupportedBrightness`, `SupportedBasicModes`,
`SupportedBasicZones`, `SupportedPowerZones`; `AllModeData()` returns every
mode's effect, `DirectAddressingRaw(packets)` writes raw per-key colour. The
G14 uses a kernel LED for its three brightness steps and the Aura
controller for its colour. AniMe Matrix is a
third interface (`xyz.ljones.Anime`), absent on the G14.

## Firmware and driver updates

ASUS Control can bring Packages forward on Updates. Drivers use the usual
Fedora repositories. On systems with fwupd, **Check now** in Device firmware
asks fwupd to refresh its metadata, then checks supported devices. The check
labels cached results when offline. Firmware distributed only on a vendor
website does not appear here. An empty result makes no claim about it.

Choose **Review** on a device, connect power and save work before choosing
**Install in Terminal**. Packages passes just that device's 40-digit hex ID
to the interactive `fwupdmgr update` through Dashi Terminal. It leaves
power checks, warnings and authorisation to fwupd, asks for no automatic
reboot and keeps this operation separate from installing software updates.
It never opens the installer from an applet request or on a timer.
