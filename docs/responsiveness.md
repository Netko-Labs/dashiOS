# Desktop responsiveness under load

The [shell and compositor](architecture.md#processes) share a frame budget
with the applications they start. Measure what appears on screen, how long
the UI waits for CPU, and what stays resident after the UI closes.

## What changed in the VM

These measurements compare `51f6bb2b` with `perf/system-ui-under-load`. The
Fedora guest had four virtual CPUs, 4.5 GiB of RAM, a single Venus display
at 1920 × 1200, 1.75× scale and about 60 Hz. Both builds used the same
release Metal host. Thirty-two normal-priority CPU workers ran in Terminal.

| First visible change | Opens per build | Median before | Median after | Slowest after |
| --- | ---: | ---: | ---: | ---: |
| Launcher | 20 | 367 ms | 67 ms | 167 ms |
| Control Center | 20 | 517 ms | 67 ms | 100 ms |
| Auto-hiding Dock | 16 | 867 ms | 333 ms | 400 ms |

Each row includes the first use in two fresh sessions per build. In both
updated sessions the first launcher and Control Center openings took three
recorded frames each. The Dock times include the 250 ms pause at the edge.
At 30 fps the recording resolves changes only to about 33 ms. The pointer
marker and the panel can both be delayed, so these are relative timings.

In a separate typing test with 32 launcher openings per build, the 95th
percentile for sending updated rows fell from 12 to 5.9 ms. Eight of 268
logged updates exceeded 16 ms before the change and one of 280 did after.
The counts are updates the launcher logged. A single update can include
multiple keys typed while the field was opening.

In three separate 23-second runs per build, the shell's main thread spent
60.6 ms per second waiting to run on average before the change and 37.3 ms
afterward. The compositor went from 81.5 to 46.9 ms per second. The final
ten-second frame counters still recorded five late frames across the three
runs on each build.

Keeping these windows ready costs memory. After using the launcher, battery
menu and auto-hiding Dock, the shell and its direct Metal hosts together
used about 149 MiB of proportional set size before and 177 MiB after. The
seven updated hosts used at most one CPU tick in each ten-second idle check.
These numbers exclude GPU allocations outside process memory.

## Repeat the checks

1. Boot a dedicated development VM with `DASHI_VM_CPUS=4` and
   `DASHI_VM_MEM=4608M`. Use the same guest, release binaries for each
   checkout, scale, theme, motion settings and Metal build. Start a fresh
   session for each group of openings. Alternate builds to limit warm-cache
   effects. Keep the host free of competing builds.
2. Turn on automatic Dock hiding. In the guest's Terminal, start 32 busy
   processes with a time limit. For example, run the following in the guest.
   Starting them from Terminal puts them in the session's scheduling group.

   ```sh
   python3 -c 'import os,time
   end = time.monotonic() + 45
   for i in range(32):
       if os.fork() == 0:
           while time.monotonic() < end:
               sum(range(50000))
           os._exit(0)
   for i in range(32):
       os.wait()'
   ```

3. After the first eight seconds of login, use `vm/agent call record_screen`
   with a small rectangle containing the target and the pointer marker.
   Move the pointer into the recording at the same time as the shortcut or
   click. Count frames from that marker to the first change inside the
   panel. Dismiss each overlay with Escape and move away between attempts.
   For the Dock, move to the bottom edge for 1.4 s, then away for 1.2 s.
   Check that the hidden Dock lets the next click reach the app beneath.
4. For scheduling, move the pointer back and forth over the magnifying Dock
   at 120 Hz without recording. Probe the shell with a D-Bus Peer Ping
   and the compositor with a session request at 60 Hz each. Sample the
   second field of each main thread’s `/proc/PID/schedstat` at the start
   and end. Divide the difference in nanoseconds by the elapsed seconds
   and by one million. Read `vm/vm ipc frame-stats` for late frames. For
   memory, let the load end, close the panels and sum `Pss` in each
   process’s `smaps_rollup`.
5. For launcher input, set `DASHI_LAUNCHER_TIMING=1` in the guest shell's
   environment before login. Check `keystroke → rows sent` against the 16 ms
   budget. The first-frame log measures the renderer and remap response.
   The recording also includes composition and presentation.

## Process scans

A separate guest test put 1,024 open descriptors in each of 60 processes
and sampled a 2 ms timer in Bun while running each monitor scan 16 times.
The largest gap during graphics scans fell from 249 to 2.7 ms. Both builds
found the same nine device holders. For battery accounting it fell from
26 to 2.7 ms. The scans still take time on the worker. This test exercises
the guest's process table and device nodes. It does not exercise physical
dual-GPU switching.
