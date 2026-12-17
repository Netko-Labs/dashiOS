#!/usr/bin/env python3
"""Bench for step 0 of docs/tv/design.md: does a Siri Remote's input reach this machine?

Waits for a remote in pairing mode (or uses the one already paired), pairs it, listens on both ways in (GATT
notifications and hidraw) and says which buttons and touches arrive. Nothing is turned into key presses. Voice
frames are counted, never shown or kept, and no address or serial is printed.

    sudo systemd-inhibit --what=handle-power-key:handle-suspend-key:sleep sudo -u "$USER" \
      python3 docs/tv/bench/remote.py [--wait MINUTES] [--listen SECONDS]

(the inhibitor keeps the remote's Power button from turning the machine off)

hidraw belongs to root, so that half runs through `sudo -n` and is skipped without it. With --enable, a
USB-C remote that stays silent is sent the enable value others report (feature F0, value F0 00; notes/remote.md).
"""

import argparse
import glob
import os
import re
import subprocess
import sys
import time

import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

HID = "00001812-0000-1000-8000-00805f9b34fb"
APPLE = 0x004C
AGENT = "/dev/dashi/bench/agent"
MODELS = {"0266": "A1513, black", "026D": "A1962, black", "0314": "A2540, silver, Lightning", "0315": "A2854, silver, USB-C"}
BUTTONS = ["TV", "Volume up", "Volume down", "Centre", "Power", "Siri", "Back", "Mute", "Play/Pause", "Up", "Right", "Down", "Left"]
KEYS, TOUCH, VOICE = 0xFB, 0xFC, 0xFA
QUIET_BEFORE_ENABLE = 45
PROPS = "org.freedesktop.DBus.Properties"

HIDRAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hidraw.py")


def say(*words):
    print(time.strftime("%H:%M:%S"), *words, flush=True)


class Agent(dbus.service.Object):
    """Answers only for the one device the bench is pairing."""

    target = None

    def allow(self, path):
        if path != self.target:
            raise dbus.DBusException("not this device", name="org.bluez.Error.Rejected")

    @dbus.service.method("org.bluez.Agent1", in_signature="ou")
    def RequestConfirmation(self, path, _passkey):
        self.allow(path)

    @dbus.service.method("org.bluez.Agent1", in_signature="o")
    def RequestAuthorization(self, path):
        self.allow(path)

    @dbus.service.method("org.bluez.Agent1", in_signature="os")
    def AuthorizeService(self, path, _uuid):
        self.allow(path)


class Bench:
    def __init__(self, args):
        self.args = args
        self.wanted = args.buttons.split(",")
        self.loop = GLib.MainLoop()
        self.bus = dbus.SystemBus()
        self.adapter = self.iface("/org/bluez/hci0", "org.bluez.Adapter1")
        self.agent = Agent(self.bus, AGENT)
        self.device = None
        self.busy = False
        self.tries = 0
        self.seen = {}
        self.ways = {"GATT": 0, "hidraw": 0}
        self.touches = self.voice = 0
        self.down = {"GATT": 0, "hidraw": 0}
        self.readers = []
        self.enabled = None
        self.links = []
        self.reports = {}
        self.rest = ""
        self.code = 1

    def iface(self, path, name):
        return dbus.Interface(self.bus.get_object("org.bluez", path), name)

    def objects(self):
        return self.iface("/", "org.freedesktop.DBus.ObjectManager").GetManagedObjects()

    def remote(self):
        """The paired Siri Remote, if there is one: (path, its properties)."""
        for path, kinds in self.objects().items():
            d = kinds.get("org.bluez.Device1", {})
            model = re.search(r"v004Cp([0-9A-F]{4})", str(d.get("Modalias", "")), re.I)
            if d.get("Paired") and model and model[1].upper() in MODELS:
                return path, d, model[1].upper()
        return None

    # Finding and pairing

    def start(self):
        manager = self.iface("/org/bluez", "org.bluez.AgentManager1")
        manager.RegisterAgent(AGENT, "KeyboardDisplay")
        self.bus.add_signal_receiver(self.changed, "PropertiesChanged", PROPS, "org.bluez", path_keyword="path")
        self.bus.add_signal_receiver(lambda path, kinds: self.advert(path, kinds.get("org.bluez.Device1")), "InterfacesAdded", "org.freedesktop.DBus.ObjectManager", "org.bluez")
        if self.remote():
            say("A remote is already paired. Press any button to wake it.")
            self.settle()
        else:
            self.scan()
        GLib.timeout_add_seconds(self.args.wait * 60, self.give_up)
        self.loop.run()

    def scan(self):
        self.adapter.SetDiscoveryFilter(dbus.Dictionary({"Transport": "le", "UUIDs": dbus.Array([HID], signature="s")}, signature="sv"))
        self.adapter.StartDiscovery()
        say(f"READY. Waiting up to {self.args.wait} minutes: hold Back and Volume Up together for 5 seconds, close to the Mac mini.")

    def changed(self, kind, values, _gone, path=None):
        if kind == "org.bluez.Device1":
            if path == self.device and "Connected" in values:
                self.links.append(bool(values["Connected"]))
                say("Connected" if values["Connected"] else "Disconnected")
            if "RSSI" in values:
                self.advert(path, self.iface(path, PROPS).GetAll("org.bluez.Device1"))
        elif kind == "org.bluez.GattCharacteristic1" and "Value" in values and path in self.reports:
            self.report("GATT", self.reports[path], bytes(values["Value"]))

    def advert(self, path, d):
        if self.device or self.busy or not d or d.get("Paired") or "RSSI" not in d:
            return
        if HID not in d.get("UUIDs", []) or APPLE not in d.get("ManufacturerData", {}):
            return
        self.busy, self.agent.target = True, path
        self.tries += 1
        say(f"Found an Apple remote (signal {int(d['RSSI'])} dBm). Pairing, try {self.tries}.")
        self.iface(path, "org.bluez.Device1").Pair(reply_handler=self.settle, error_handler=self.failed, timeout=40)

    def failed(self, error):
        say("Pairing failed:", error.get_dbus_name())
        self.busy, self.agent.target = False, None
        if self.tries >= 3:
            return self.finish(1)
        say("Hold Back and Volume Up again for 5 seconds.")

    def settle(self):
        """Paired: wait for the services, then listen."""
        self.busy = True
        try:
            self.adapter.StopDiscovery()
        except dbus.DBusException:
            pass
        GLib.timeout_add(500, self.listen)

    def listen(self):
        found = self.remote()
        if not found or not found[1].get("ServicesResolved"):
            return True
        self.device, d, self.model = found
        say(f"Paired: {MODELS[self.model]}. Bonded: {'yes' if d.get('Bonded') else 'no'}.")
        self.address = str(d["Address"]).lower()
        self.subscribe()
        self.began = self.last = time.monotonic()
        say("PRESS:", ", ".join(self.wanted) + ". Then swipe all four ways. Leave Power for last.")
        GLib.timeout_add_seconds(1, self.tick)
        return False

    # The two ways in

    def subscribe(self):
        items = self.objects()
        empty = dbus.Dictionary({}, signature="sv")
        kinds = []
        for path, all_of in items.items():
            c = all_of.get("org.bluez.GattCharacteristic1")
            if not c or not path.startswith(self.device + "/") or not str(c["UUID"]).startswith("00002a4d"):
                continue
            ref = None
            for p, k in items.items():
                if p.startswith(path + "/") and str(k.get("org.bluez.GattDescriptor1", {}).get("UUID", "")).startswith("00002908"):
                    try:
                        ref = bytes(self.iface(p, "org.bluez.GattDescriptor1").ReadValue(empty))
                    except dbus.DBusException as e:
                        say("A report's ID could not be read:", e.get_dbus_name())
            flags = [str(f) for f in c["Flags"]]
            kinds.append(f"{ref.hex() if ref else '?'}:{'+'.join(flags)}")
            if ref and "notify" in flags:
                self.reports[path] = ref[0]
                try:
                    self.iface(path, "org.bluez.GattCharacteristic1").StartNotify()
                except dbus.DBusException as e:
                    say(f"Report {ref[0]:02X} refused notifications:", e.get_dbus_name())
        say("GATT reports (ID and type, flags):", ", ".join(sorted(kinds)) or "none exposed")

    def hidraw(self):
        for uevent in glob.glob("/sys/class/hidraw/*/device/uevent"):
            # BlueZ gives this node no vendor or product (HID_ID 0005:0:0), so it is known by the remote's address.
            if f"HID_UNIQ={self.address}" not in open(uevent).read().lower().replace("hid_uniq", "HID_UNIQ"):
                continue
            node = uevent.split("/")[4]
            p = subprocess.Popen(["sudo", "-n", "python3", "-I", HIDRAW, node, self.address], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            self.readers.append(p)
            GLib.io_add_watch(p.stdout, GLib.IO_IN | GLib.IO_HUP, self.raw)
            say("hidraw node:", node)

    def raw(self, source, _condition):
        chunk = os.read(source.fileno(), 65536).decode()
        *lines, self.rest = (self.rest + chunk).split("\n")
        for line in lines:
            if line.startswith("enable"):
                say("Enable value sent through hidraw:", line[7:])
                continue
            head, _, size = line.partition(" ")
            data = bytes.fromhex(head)
            self.report("hidraw", data[0], bytes(int(size) - 1) if size else data[1:])
        return bool(chunk)

    def report(self, way, ident, data):
        self.last = time.monotonic()
        self.ways[way] += 1
        if ident == VOICE:
            self.voice += 1
        elif ident == TOUCH:
            self.touches += 1
            if self.touches == 1:
                say(f"{way}: touch arrives ({len(data)} bytes)")
        elif ident == KEYS and len(data) >= 2:
            bits = int.from_bytes(data[:2], "little")
            for n, name in enumerate(BUTTONS):
                if (bits ^ self.down[way]) >> n & 1:
                    pressed = bool(bits >> n & 1)
                    self.seen.setdefault(name, set()).add(f"{way} {'down' if pressed else 'up'}")
                    say(f"{way}: {name} {'down' if pressed else 'up'}")
            self.down[way] = bits
        else:
            say(f"{way}: report {ident:02X}, {len(data)} bytes", data.hex() if len(data) <= 18 else "")

    # Ending

    def tick(self):
        now = time.monotonic()
        if not self.readers:
            self.hidraw()
        heard = sum(self.ways.values())
        if self.args.enable and not heard and self.enabled is None and now - self.began > QUIET_BEFORE_ENABLE:
            self.enabled = False
            if self.model == "0315" and self.readers:
                self.enabled = True
                for p in self.readers:
                    p.stdin.write("enable\n")
                    p.stdin.flush()
                say("Nothing yet. Trying the enable value; press the buttons again.")
        everything = set(self.wanted) <= set(self.seen) and self.touches
        if (everything and now - self.last > 8) or now - self.began > self.args.listen:
            self.finish(0)
            return False
        return True

    def give_up(self):
        if not self.device:
            say("No remote turned up.")
            self.finish(2)
        return False

    def finish(self, code):
        if self.device:
            missing = [b for b in self.wanted if b not in self.seen]
            say("RESULT")
            print(f"  reports: GATT {self.ways['GATT']}, hidraw {self.ways['hidraw']}; touch {self.touches}, voice {self.voice} (not kept)")
            for name, how in self.seen.items():
                print(f"  {name}: {', '.join(sorted(how))}")
            print("  not seen:", ", ".join(missing) or "none")
            print(f"  enable value needed: {'sent' if self.enabled else 'no' if sum(self.ways.values()) else 'not sent, still silent'}; links lost: {self.links.count(False)}", flush=True)
        for p in self.readers:
            p.stdin.close()
        self.code = code
        self.loop.quit()


def main():
    parser = argparse.ArgumentParser(description="Does a Siri Remote's input reach this machine?")
    parser.add_argument("--wait", type=int, default=30, help="minutes to wait for a remote")
    parser.add_argument("--listen", type=int, default=240, help="seconds to listen once it is paired")
    parser.add_argument("--buttons", default=",".join(BUTTONS), help="the buttons to wait for, by name, with commas")
    parser.add_argument("--enable", action="store_true", help="after 45 silent seconds, send the enable value once")
    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
    bench = Bench(parser.parse_args())
    bench.start()
    sys.exit(bench.code)


if __name__ == "__main__":
    main()
