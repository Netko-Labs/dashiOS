# mx-master-3s

A Logitech MX Master 3S on Bluetooth (`hidraw4`, `0005:046D:B034`), for
`dashi-hardware --sysfs-root` and the tests (docs/hardware.md, "Mice").

- `class/hidraw/hidraw4/device/`: its `uevent` and a made-up report
  descriptor that declares HID++'s short and long reports (0x10, 0x11).
- `dashi-hidpp/hidraw4`: `bluetooth` (or `bolt`, behind a receiver at slot 1):
  that node is the fake 3S (`crates/dashi-hardware/src/mice/fake.rs`), whose
  replies are the bytes OpenLogi recorded from a real one
  (`fixtures/devices/mx-master-3s-001`, Apache-2.0 OR MIT; THIRD-PARTY-NOTICES.md).
  Nothing here was read from the owner's mouse.
- `dashi-hidpp/hidraw4.events` (made when needed): append a report as hex and
  the fake sends it, so the gesture button can be pressed without a mouse:
  `11 ff 09 00 00 c3` (held), `11 ff 09 10 00 00 ff 9c` (moved 100 up),
  `11 ff 09 00` (let go).
- `list.json`: `Mice.List()` for this mouse once Dashi drives it, written by
  `cargo test` (`mice::engine_tests`) and parsed by the applet SDK's test, so
  both languages read one definition.
