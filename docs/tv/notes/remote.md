# A Siri Remote as the only input on the M2 Pro

**Assumed / recommendation.** Qualify the USB-C A2854 first. Its five mechanical clicks can complete setup even if touch fails. Keep Fedora's BlueZ HID over GATT (HoG) plugin. Test a targeted
hidraw feature write and read reports via hidraw or BlueZ notifications. Ship only after a cold boot and an idle wake both work without a helper keyboard. Use the C920 for push-to-talk
initially. The biggest risk is getting usable reports again after sleep with the stock Bluetooth stack. A successful bond proves little here.

Labels cover their whole paragraph, table or procedure. **Sourced** means external evidence, often a single unit. **Assumed** includes proposed behaviour, thresholds and unrun experiments. Hex
values below omit 0x.

## What is here

**Observed** on 17 Dec 2026. Aurora Fedora Remix 45, kernel 7.3.0-58.fc45.aurora.aarch64 (`/etc/os-release:1–5`, `/proc/version:1`). Bluetooth driver hci_bcm4377
(`/sys/class/bluetooth/hci0/device/uevent:1`). `bluetoothctl --version` gave 5.88. `busctl get-property org.bluez /org/bluez/hci0 org.bluez.Adapter1 Powered` gave true. `busctl tree org.bluez`
ended at hci0. No hidraw nodes, `/dev/cec*` or `/sys/class/rc`. HDMI and all DP outputs disconnected (`/sys/class/drm/card1-*/status:1`). Only s2idle (`/sys/power/mem_sleep:1`). No remote, IR, display, latency or wake test possible.

**Observed** in `/boot/config-7.3.0-58.fc45.aurora.aarch64:1864,3592,4570,5561,6506–08,6518,6521,6660–62`. BT_LE, HIDRAW, HID_GENERIC and DRM_APPLE_CEC built in. UHID, INPUT_UINPUT, RC_CORE,
HID_APPLE and HID_APPLEIR modular. HID-BPF section empty, no CONFIG_HID_BPF or hid_bpf symbols in /proc/kallsyms.
`/lib/modules/7.3.0-58.fc45.aurora.aarch64/modules.alias:12258–12336,12599–12606` and full-file search show no Siri-specific alias for BLE vendor 004C and the four product IDs below.
hid-appleir matches USB 05AC receivers. **Sourced** [Linux HID IDs](https://github.com/torvalds/linux/blob/master/drivers/hid/hid-ids.h) and [HID-BPF prerequisites](https://github.com/torvalds/linux/blob/master/drivers/hid/bpf/Kconfig) (Linux, GPL-2.0). **Observed** no upstream Siri driver found in the search.

## Hardware and evidence

**Sourced** from [Apple identification](https://support.apple.com/en-us/103233), [glass remote](https://support.apple.com/en-us/111929), [USB-C remote](https://support.apple.com/en-us/111844),
[motion comparison](https://www.idownloadblog.com/2021/04/23/redesigned-siri-remote-accelerometer-gyroscope/) and Linux reports [R], [G], [T], [S] below. All use BLE HID, transmit IR to other
equipment and have an internal rechargeable battery.

| Model / reported Bluetooth PID | Controls | Sensors and charging |
|---|---|---|
| A1513 / 0266, A1962 / 026D | Glass touch surface with mechanical click, Menu, TV/Home, Play/Pause, Siri, volume ±. No direction switches | Dual mics, accelerometer, three-axis gyro, BT 4.0, Lightning |
| A2540 / 0314 | Silver touch clickpad with centre and four directions, Back, TV, Play/Pause, side Siri, volume ±, Mute, Power | Mic, no accelerometer or gyro, BT 5.0, Lightning |
| A2854 / 0315 | Same controls, circular outer-edge gesture | Mic, no accelerometer or gyro, BT 5.0, USB-C |

**Assumed.** Count USB as charging only until enumeration and wired input are demonstrated. Ignore motion. Do not depend on IR reception. [H] **sourced** persistent IR programming on A2854.
**Assumed** test for direct TV volume changes before enabling a second path via CEC or software. Choose one volume owner and never forward power as Linux KEY_POWER.

**Sourced protocol references and licences.** Use facts only. **Observed** `docs/conventions.md:533–544` requires a different implementer for clean-room work on restricted sources. No upstream code included.

- [G] [open-appleremote, A1962 trace and protocol](https://github.com/a-funk/open-appleremote/blob/1e6e190/docs/PROTOCOL.md), MIT.
- [T] [The1TrueJoe, A1513 raw ATT and voice](https://github.com/The1TrueJoe/siri-remote/blob/574472a/docs/siri-remote-gen1-findings.md), MIT.
- [R] [retsyx, cross-generation PnP IDs, firmware and handles](https://github.com/retsyx/SiriRemote/blob/bf690bb/remote.py#L119-L318), GPL-3.0-or-later.
- [S] [azais-corentin, A2854](https://github.com/azais-corentin/siri-remote/tree/3b1d4e0), [enable](https://github.com/azais-corentin/siri-remote/blob/3b1d4e0/src/bluez/hid.rs#L229-L238), [frames](https://github.com/azais-corentin/siri-remote/blob/3b1d4e0/src/decoder.rs), GPL-3.0.
- [H] [henaxxx, A2854 GATT failures](https://github.com/henaxxx/a2854-siri-remote-linux/blob/589d56e/TIMELINE.md), [IR and audio](https://github.com/henaxxx/a2854-siri-remote-linux/tree/589d56e), MIT.
- [K] [Kousen, Debian A2854 notifications](https://github.com/npkousen/kousen-remote/blob/e6fc3d8/docs/development-notes.md), MIT.
- [E] [SiriRemoteESP, A2854 sleep experiments](https://github.com/Jakkumn/SiriRemoteESP/tree/1dce938), [GATT setup](https://github.com/Jakkumn/SiriRemoteESP/blob/1dce938/components/siri_ble/siri_ble.c), MIT. ESP32 evidence only.
- [Y] [Yanndroid, glass GATT dump](https://github.com/Yanndroid/SiriRemote-Linux#internal-working-of-the-siriremote), no clear licence.

### What arrives after pairing

**Sourced** [Y, R, S]. GAP 1800, GATT 1801, Device Information 180A (PnP 2A50, firmware 2A26), Battery 180F (percentage 2A19, power state 2A1A), HID 1812. [Y] also saw Bond Management 181E and
vendor 8341f2b4-c013-4f04-8197-c4cdb42e26dc. HID Report Map 2A4B describes the device. Multiple 2A4D Reports share a UUID. Read each 2908 Report Reference (ID, type 1 input / 2 output / 3
feature) and characteristic flags by object path. Handles shift with firmware. [R, S] disagree on charge bytes. **Assumed** prefer
[Battery1.Percentage](https://github.com/bluez/bluez/blob/5.88/doc/org.bluez.Battery.rst) when available, otherwise 2A19. Treat absent as unknown. Verify charging against a cable per firmware.

**Sourced** [BlueZ 5.88 HoG](https://github.com/bluez/bluez/blob/5.88/profiles/input/hog.c#L213-L238) (GPL-2.0-or-later), [UHID bridge](https://github.com/bluez/bluez/blob/5.88/src/shared/hog.c#L686-L733) (LGPL-2.1-or-later) and [GATT client](https://github.com/bluez/bluez/blob/5.88/src/gatt-client.c#L1058-L1064)
(GPL-2.0-or-later). BlueZ handles bonding, automatic connection attempts, map discovery, subscriptions and UHID creation when supported. For numbered reports it adds the ID on input and strips
it from SET_REPORT before writing the characteristic. Claimed services default to read-only. WriteValue can return NotAuthorized even for a trusted remote.
[StartNotify](https://github.com/bluez/bluez/blob/5.88/src/gatt-client.c#L1621-L1665) lacks that write restriction. **Observed** `/etc/bluetooth/main.conf:301–304` leaves this default.
**Assumed** test delivery separately from enable. **Sourced** the glass vendor map alone provides no useful evdev keys [G, T].

**Sourced** per row. Sizes below are GATT values, excluding a hidraw ID. No standard key mapping guaranteed.

| Device | Enable evidence | Data to decode |
|---|---|---|
| Glass [G, T, R] | Feature F0, value AF on each connection. [G] succeeded with hidraw on A1962. [T] needed raw ATT on A1513 | FC multiplexes flags then current button bits on every frame. Bits 0–7 are TV, +, −, Play, Siri, Menu, reserved, click. Flags 01/02 add one/two contacts, 04 motion (optional A0 01 command), 10 audio. A1962 touch about 100 Hz |
| A2540 [R] | Firmware 0021 used GATT value F0 00. A newer branch from 0083 used F0 BC then F0 BB. Verify individually | Separate buttons, touch and audio characteristics. Same 16-bit layout as below in [R]. Exact report IDs and codec need a capture |
| A2854 [S, E, K, H] | [E] sent F0 00 to first non-notifying report. [S] tried AF on writable non-input reports, exact target unresolved. [K] saw active GATT events despite silent hidraw | FB little-endian bitmap, bits 0–12 TV, +, −, centre, power, Siri, Back, mute, Play, up, right, down, left. FC touch 11/18 bytes around 15 ms apart. FA voice |

**Sourced** [G, S]. On A1962 and A2854 the touch block begins 32, little-endian 16-bit clock, flags, then seven bytes per finger. First three pack signed 12-bit X/Y. Contact fields and lift
states differ. Glass reports wrap at 32.768 s. **Assumed** calibrate bounds, axis direction and lift with labelled traces. Ignore extra fingers for navigation. Never try a series of arbitrary
writes. A GATT value F0 00 on feature ID F0 means hidraw buffer F0 F0 00.

## Ownership and response time

**Observed** `docs/architecture.md:10–17,34–47,334`, `packages/shell/src/bluetooth/lib/{agent.ts:26,216–221,bluez.ts:121,172–179}`. Greeter and shell run separately. The shell already registers
a KeyboardDisplay agent, discovers, pairs and trusts. `docs/conventions.md:11–27,422–426,609–613` separates policy, parsing and service privileges.

**Assumed design.** A small Rust system service `dashi-remote` under a dedicated UID owns report I/O across login. Use a narrow udev rule for read/write on only those Bluetooth hidraw IDs.
Match the bonded identity again on open. No root, raw HCI, network, input group, /dev/uinput or /dev/uhid access. BlueZ owns UHID. Use one reader per device. Prefer hidraw if complete,
otherwise use a persistent system-bus StartNotify client for inputs and hidraw for enable if needed. Reopen and reapply a verified profile after reconnect, node replacement or BlueZ restart.
Timestamp immediately, validate lengths and ranges, unwrap ticks, emit button snapshots, contacts, charge and link state. Bound queues, coalesce stale motion only, cancel on overflow. Keep
audio off this stream.

**Assumed.** Send versioned frames on a private Unix socket to the active seat's greeter or shell only. Check peer credentials against supervisor registration and logind session, revoke on
handover. No app subscription or arbitrary write method. Bun/TypeScript owns discovery, trust, gestures, action mapping, lock state and focus. Share that logic through a package. Parse with
@dashi/shape. Deliver semantic actions only to the focused view. Use compositor keyboard routing for Bluetooth and USB keyboards. No policy changes in dashi-comp. Avoid duplicate evdev delivery if a
firmware also emits keys.

**Assumed runner-up.** If stock HoG cannot enable a model, seek a per-device BlueZ quirk upstream. A kernel driver or HID-BPF still needs working UHID. A virtual keyboard via uinput loses contacts and grants input injection. Do not turn off HoG for other devices, open global GATT writes or monitor all HCI traffic in production.

**Assumed p95 target at 60 Hz.** From crossing a movement threshold to first visible change, allow 15 ms sampling, 15 ms radio, 3 ms BlueZ plus reader and IPC, 2 ms TS focus, 5 ms Metal
preparation, 17 ms frame wait and 17 ms scanout. Total 74 ms before TV processing. Target ≤90 ms on glass in game mode. Measure actual intervals and p95 end to end. Exclude finger travel to
threshold and reconnect. Process on arrival, never wait for lift or a second click to move focus.

## One input vocabulary

**Assumed.** Every event carries source, per-connection generation, monotonic time, sequence and interaction ID. Capabilities advertise real releases, multi-key state, touch and voice
separately. The TS adapter emits the following events.

| Event | Remote and meaning | CEC / keyboard / gamepad / authenticated phone |
|---|---|---|
| `down(key), up(key), press(key)` | Centre selects, Menu/Back goes back, TV goes home. Commit short press on release unless consumed | OK, Exit, Root Menu if forwarded / Enter, Esc, Home / south, east, Guide / labelled buttons |
| `move(dir, count)` | Direction click on down, repeat after 400 ms every 100 ms. No second move on up | Arrows / arrows / D-pad or stick with dead zone / arrows |
| `hold(key, ms)` | Once at 550 ms. Select opens actions, TV opens controls. Suppress short press | Real holds when available, otherwise visible Actions and Controls entries |
| `swipe(dir, distance, velocity, phase)` | Dominant axis after 0.12 pad widths, one move immediately then per 0.22. Last 60 ms in widths/s, cap fling at two extra items | Repeat directions on key-only sources / phone touch same as pad |
| `edgeTap(dir)` | Outer 15%, <200 ms, travel <0.06, no mechanical press. One move | Same effect as one direction click |
| `scrub(begin, deltaRadians, end/cancel)` | Only on a focused timeline. In outer 30% of radius latch tangential motion, unwrap angle, clockwise positive. Select commits, Back cancels | Left/right steps or hold / arrows / triggers / slider |
| `chord(a,b)` | Example TV + Play within 90 ms on one device opens help, consuming both pending presses. Reserve hardware combos | Visible Help for single-key devices. Never require a chord |
| `media(key), volume(delta), mute, powerRequest` | Play/Pause, volume ±, mute, power sheet | Forwarded transport keys / media keys / Start and controls / buttons |
| `talk(start, stop, cancel)` | Siri down/up, cancel on loss | Explicit on-screen voice control or mapped hold, phone mic only by consent |
| `cancelAll(reason)` | Disconnect, missing sequence, focus transfer or lock cancels holds, repeat, momentum and voice | Same for every source |

**Assumed.** A gesture wins once per contact. Mechanical click suppresses edge tap, scrub excludes swipe, only move events step focus. Ignore native repeats when synthesising them. On sources
lacking releases use discrete presses with bounded repeat expiry, never infer chords or open-ended recording. Accept CEC via one route only (evdev or CEC listener). Support six-key navigation
including an on-screen route home. Keep first setup offline and operable with the remote alone.

## Pair, sleep and recover

**Sourced.** [Apple pairing and restart](https://support.apple.com/en-us/102569), [one Apple TV](https://fccid.io/m/2c8950e9d57da1b1ef4769a13d85bde0adfd51c5f3a195683c10a7b072ae027e.pdf#page=38)
and [host competition](https://appleinsider.com/articles/26/10/30/how-to-turn-a-siri-remote-into-a-handy-mac-controller). A nearby old Apple TV may reconnect first. [S, H] report rotating
addresses around 20 s and an object path that can differ from the resolved identity after pairing. [BlueZ Device1](https://github.com/bluez/bluez/blob/5.88/doc/org.bluez.Device.rst)
distinguishes Paired, Bonded (stored keys) and Trusted. [G] saw disconnect after minutes, a lost first press and repeated 3E failures with host privacy on one MediaTek adapter. [E] lost the
waking key after >30 s disconnected, but saw ~15 ms connected response with low-power parameters. No defensible Linux reconnect time for this controller was found.

**Assumed first boot.** Start after the OS can draw the greeter, before login or Wi-Fi. An earlier boot or disk-unlock prompt would need its own input path.
1. With no saved remote, show both remote styles in Metal. Unplug the old Apple TV, bring the remote beside the mini and hold Back (Menu on glass) + Volume Up for five seconds. Release both. Do not
   promise simultaneous hosts. Re-pair explicitly to return to Apple TV.
2. Auto-start bounded 60 s LE scans with visible retries. Prefer fresh nearby Apple 004C + HID 1812 adverts. Never trust a serial-like name or RSSI. If ambiguous ask the person to move one
   closer. Pair the current object promptly.
3. Use a [pairing agent](https://github.com/bluez/bluez/blob/5.88/doc/org.bluez.AgentManager.rst) scoped to this outgoing attempt. Permit Just Works for this candidate only. Quarantine
   provisional input, including any generic HID keys. Reject unexpected services. Verify bond, PnP and report map. Wait for neutral, then request a random sequence of three pictured keys
   common to both remote styles. This checks screen possession. Just Works cannot authenticate a person. Only then trust, save identity and end scanning. Remove only failed provisional bonds. Show a
   four-way practice task, then an on-screen keyboard. Require glass touch to pass.
4. Keep the BLE link while idle if possible. Re-enable on every connection, never replay missing actions. A dark screen consumes the waking press. Target usable input within 1 s p95 after
   link loss. Keep the mini awake with display blanking until Bluetooth wake from s2idle is proven.
5. Warn at 15%. If flat, charge 30 min and retry. If stuck, hold TV + Volume Down 5 s, release, wait 5–10 s, press a key. For loss, offer replacement via an enrolled phone, CEC or USB
   keyboard. With none, show a bounded replacement window at boot when the saved remote is absent, require screen challenge and account PIN before replacement. Preserve the old bond until
   confirmed. Never admit a new device merely because the old one slept. Without any physical input or enrolled phone, a replacement is necessary.

## Voice

**Sourced.** Linux can recover mic data, with no ordinary headset profile required. [T] got 20 ms Speex wideband on A1513 after writing 98 01 at Siri down. [G] saw A1962 Opus while held plus a
tail. Its 101-byte notifications were cut to 20 bytes by BlueZ 5.72 at MTU 23. A2540 audio endpoint [R] is insufficient proof of codec. [S, H] decoded A2854 mono Opus, 20 ms frames, reporting
99 vs 100 bytes. Validate sequence at offsets 2–3, length at 4 and packet from 5 against actual size. **Observed** C920 stereo capture at 16 kHz S16_LE (`/proc/asound/card1/stream0:1–13`).
Dashi uses the default PipeWire source (`docs/voice.md:8–12,558–561,1004–1013`).

**Assumed.** Offer the named C920 as default with consent. Duck playback, show the mic indicator only after listen succeeds, stop on release and cancel on loss, lock or timeout. If unavailable,
offer on-device dictation on a paired phone sending confirmed text or use the keyboard. Never switch mics silently. Later, gate a per-user PipeWire source behind consent and a live hold. Decode
complete packets with libopus, drop tails, cancel on gaps. Check that other apps cannot subscribe to raw audio via BlueZ before enabling this feature. No HCI monitor privilege for voice.

**Observed**, 2026-12-18, the owner's A2854 on the Mac mini, BlueZ 5.88, MTU 247: FA arrives only while Siri is
held, with no enable write, every 20 ms. Each report is 99 bytes: two bytes not yet understood (nonzero on some
frames), a sequence number (16 bits, low byte first, from 0 each hold), the packet's length, one Opus packet (TOC
0xB8: CELT wideband, 20 ms, mono), then zeros to the end (269 of 269). A hold ends with reports of length 0. All
269 packets of three holds decoded with libopus at 16 kHz with no error, and Parakeet heard the words exactly
("One, two, three, four, five."). Any local process may call BlueZ (`bluetooth.conf`'s default policy), and the
bench took FA as the owner's user. What Dashi does with it: decisions.md D1731 (dashi-remote takes FA with
`AcquireNotify`, decodes it, and serves it on its own socket to the person at the TV, not as a PipeWire source;
docs/voice.md, "The remote").

## What the bench has shown

**Observed**, 2026-12-17, the owner's A2854 (PnP 004C:0315), BlueZ 5.88, kernel 7.3.0-58, `bench/remote.py`:

- It paired on the first try, Just Works, in about 5 s, and bonded. The battery read 3 %, then 12 % four minutes on.
- Notifications arrive over GATT with **no enable value**: FB for buttons, FC for touch (the first frame 11 bytes,
  1847 in four minutes). The link held for the four minutes.
- **All thirteen buttons** send a press and a release at the bits listed above; Centre and Siri in a second run.
- Siri also sends voice frames (FA): 83 over ten quick presses, counted and not kept. They arrive whole and decode
  ("Voice", above, the next day).
- BlueZ's hidraw node appears after the services resolve and carries no vendor or product (HID_ID 0005:0:0). Its
  first run was not read; in the second it stayed silent while GATT delivered, so input is read over GATT.

- **Touch** (FC), measured in labelled strokes: `32`, the clock in half milliseconds (16 bits, low byte first; first
  read as ms, and wrong), flags, then seven bytes a finger: X and Y as signed 12-bit numbers, then width, height, pressure and one more. X goes from about
  -950 to 50, to the right; Y from -600 to 250, up. The middle is not 0. A lifted finger is still reported once or
  twice with width, height and pressure 0. Reports come 15 ms apart but arrive in pairs or threes.
- **It arrives in clumps.** The remote reads touch every 15 ms or so, by its own clock; Bluetooth delivers several
  at once and then nothing: 10 % come 11 ms late or more, 1 % 21 ms. Passed on as they came, the pointer stood and
  leapt. Played 24 ms late by the remote's clock, every 8 ms and filled in between, the longest leaps of a
  recorded session halved (`glide.rs`).
- What `dashi-remote` makes of it: as steps, 170 units within 220 ms is one, each 260 more another, three at most;
  as a trackpad, one that says it has 18 units a millimetre, nearly twice the truth, so a thumb's stroke crosses
  the screen.

Not tested: waking after idle, a restart, competition with an Apple TV. The link stayed up for over an hour with nothing pressed (the same day).

## Owner bench, in decision order

**Assumed procedure.** Unrun. Use SSH and a charged remote, old TV box unplugged. Keep identifiers and traces local. **Observed** bluetoothctl, btmon, busctl, python3 with dbus and gi, arecord
and lsusb present via command lookup and RPM checks. No evtest or hid-recorder. **Observed** ioctl layout in `/usr/include/linux/hidraw.h:39–40`, `/usr/include/asm-generic/ioctl.h:46–73`.

**1. Can stock BlueZ deliver held and released buttons plus touch?** Run `bluetoothctl --agent KeyboardDisplay`. At its prompt run `scan le`, hold the pairing combo, then
`info AA:BB:CC:DD:EE:FF` and `pair AA:BB:CC:DD:EE:FF` using the fresh matching address. Match 004C and 1812, confirm only your remote. Run `scan off`, `devices Paired`, then `info ID`, `connect ID` if disconnected and
`quit`, replacing ID throughout with the identity address. If already bonded, skip pair. On failure repeat with a fresh advert. Check `sudo journalctl -u bluetooth -b -n 50`. For glass retry
with `bluetoothctl --agent NoInputNoOutput` [G]. No bond after three tries blocks unattended setup for this model.

Use the object with the matching Device1.Address. Set D from `busctl tree org.bluez`. Inspect /dev nodes and GATT together. This diagnostic subscribes while running. Press Back or Menu, click centre, try all four directions then swipe. Leave it open for step 2.

```bash
grep -H '^HID_ID=' /sys/class/hidraw/*/device/uevent
D=/org/bluez/hci0/dev_AA_BB_CC_DD_EE_FF
busctl introspect org.bluez "$D" org.bluez.Device1
python3 -u - "$D" <<'PY'
import sys, time, dbus, dbus.mainloop.glib
from gi.repository import GLib
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
b=dbus.SystemBus()
def obj(p,i): return dbus.Interface(b.get_object('org.bluez',p),'org.bluez.'+i)
items=dbus.Interface(b.get_object('org.bluez','/'),'org.freedesktop.DBus.ObjectManager').GetManagedObjects()
def show(i,v,x,path=None):
    if 'Value' in v:
        a=bytes(v['Value'])
        print(time.monotonic(),str(path).split('/')[-1],len(a),a.hex() if len(a)<=18 else 'redacted')
for p,m in items.items():
    if not p.startswith(sys.argv[1]+'/'): continue
    for i,v in m.items():
        u=str(v.get('UUID',''))[4:8]
        if u not in ('2908','2a4d','2a26','2a50','2a19','2a1a'): continue
        print(p,u,list(map(str,v.get('Flags',[]))))
        try:
            c=obj(p,i.split('.')[-1])
            if u!='2a4d': print(bytes(c.ReadValue(dbus.Dictionary({},signature='sv'))).hex())
            elif 'notify' in v['Flags']:
                b.add_signal_receiver(show,'PropertiesChanged','org.freedesktop.DBus.Properties','org.bluez',p,path_keyword='path')
                c.StartNotify()
        except dbus.DBusException as e: print(e.get_dbus_name())
GLib.MainLoop().run()
PY
```

**2. Does the documented enable sequence fix silence?** In a second shell substitute the matched hidraw basename. First leave W empty. If both readers stay silent, verify 2908 = f003 and the matching
model. Try W=f0af on glass or W=f0f000 on A2854 or A2540 firmware 0021. Only for A2540 matching the 0083 profile, use W=f0f0bc,f0f0bb [R].
These are experimental. Skip unknown descriptors. Repeat the same keys. Compare both terminals.

```bash
N=hidraw0 W=''  # Set W here before each run. Stop a reader with Ctrl-C.
od -An -tx1 "/sys/class/hidraw/$N/device/report_descriptor"
sudo python3 -I -u - "$N" "$W" <<'PY'
import os,sys,time,fcntl,re
n,w=sys.argv[1:]
assert re.fullmatch('hidraw[0-9]+',n)
f=os.open('/dev/'+n,os.O_RDWR)
assert re.search(r'HID_ID=0005:0000004C:00000(266|26D|314|315)\b',open('/sys/class/hidraw/'+n+'/device/uevent').read())
assert w in ('','f0af','f0f000','f0f0bc,f0f0bb')
for value in w.split(',') if w else []:
    a=bytes.fromhex(value)
    print('feature',fcntl.ioctl(f,0xc0004806 | len(a)<<16,bytearray(a)))
while True:
    a=os.read(f,512)
    if not a: break
    print(time.monotonic(),len(a),a.hex() if len(a)<=19 else 'redacted')
PY
```

If there is no matching hidraw node, skip the ioctl. Use the complete channel. If neither works, run `sudo btmon -i 0` briefly during Back and swipe only, then Ctrl-C. Notifications only there
mean a BlueZ exposure problem. No notifications suggest enable or subscription failure. In either failure case investigate a device-specific quirk before shipping. With working input run
`bluetoothctl trust ID`.

**3. Wake gate.** Run `bluetoothctl --monitor` and `udevadm monitor --kernel --subsystem-match=hidraw` in separate terminals. Leave idle 1, 10 and 60 minutes, then press Back once, again after
2 s. Repeat after a cold boot. Reopen readers and re-enable if needed. Run a reconnect with the old Apple TV off, then on. Record any competition, first-key loss, time to Connected and
first usable event, and manual interventions. Repeat 20 wakes with automatic setup before accepting p95. Test the display-off path separately from a live screen. Forced re-pair blocks release. Compare charge after 24 h connected versus idle
disconnect.

**4. Gesture and display gate.** Test every key, holds, TV + Play, four edge taps, four swipes and both rotations ten times. Check neutral releases, no doubled clicks and no TV volume echo.
Repeat `lsusb -t` before and after a data cable and inspect `cat /proc/bus/input/devices` for USB input. With HDMI attached run `ls /dev/cec*`. Require real navigational keys before counting
CEC as a fallback. Replay sanitised input into the VM. Film 50 presses and first focus changes at 240 fps on a dedicated test image, multiply frame counts by 4.17 ms. Separate wake trials. If
over budget, compare arrival timestamps with presentation before tuning.

**5. Voice gate.** With permission hold Siri for 2 s and check lengths and cadence only. Short or missing frames keep remote voice disabled. A silent A1513 may still require the host start command [T]. Complete frames merit an offline codec and loss test
before use. From the sofa with working default playback, record then play locally.

```bash
( clip=$(mktemp) || exit 1
  trap 'rm -f -- "$clip"' EXIT
  arecord -D plughw:C920,0 -f S16_LE -c2 -r16000 -d5 -t wav "$clip" && aplay "$clip" )
```

Compare quiet and TV playback. If speech is unclear even with ducking, favour phone dictation.
