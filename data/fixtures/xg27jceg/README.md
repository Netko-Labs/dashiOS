# xg27jceg

An ASUS ROG XG27JCEG on the G14's USB-C (`card1-DP-2`), for
`dashi-hardware --sysfs-root` and the tests (docs/hardware.md, "Monitors").

- `dashi-ddc/i2c-15.txt`: what the monitor answered on its DP AUX
  bus (i2c-15), read only, on 2026-12-16: its capabilities string, then each
  VCP code's maximum and value. The fake monitor answers from it.
- `class/drm/card1-DP-2/edid`: a made-up EDID with the monitor's maker
  (`AUS`) and model name and no serial number; `card1-eDP-1` is the built-in
  panel, which is never asked.
