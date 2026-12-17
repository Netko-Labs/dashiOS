#!/usr/bin/env python3
"""remote.py's root half: hidraw.py NODE ADDRESS copies an Apple Bluetooth remote's reports to stdout as hex.

Long reports (voice, many fingers) come out as their ID and length only. A line on stdin sends the one enable value
remote.py knows; the end of stdin ends it.
"""

import fcntl
import os
import re
import select
import sys

node, address = sys.argv[1:]
assert re.fullmatch("hidraw[0-9]+", node)
assert "hid_uniq=" + address in open("/sys/class/hidraw/" + node + "/device/uevent").read().lower()
f = os.open("/dev/" + node, os.O_RDWR)
while True:
    for r in select.select([f, 0], [], [])[0]:
        if r == f:
            a = os.read(f, 512)
            print(a.hex() if len(a) <= 20 else a[:1].hex() + " " + str(len(a)), flush=True)
        elif os.read(0, 64):
            value = bytes.fromhex("f0f000")
            try:
                print("enable", fcntl.ioctl(f, 0xC0004806 | len(value) << 16, bytearray(value)), flush=True)
            except OSError as e:
                print("enable", e.strerror, flush=True)
        else:
            sys.exit()
