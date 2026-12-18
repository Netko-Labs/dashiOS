# Play

`dashi-play` (`crates/dashi-play`) plays one film for an app's window. It
reads the file, decodes it with GStreamer, plays its sound, and hands each
picture to the window through mirin's `Embed`; Metal draws the picture and
everything over it. This file is the contract between dashi-play and the app
that runs it (Library, `packages/shell/apps/library/lib/play/`); both change
with it.

- **A process of its own, with no rights.** The app starts one dashi-play a
  film, as the person, and it ends with the app. A film is a file from
  anywhere: it is parsed and decoded there, never in the app or the shell, so
  a file that breaks a decoder ends one film and nothing else.
- **It decides nothing.** The app says which film, from where, when to pause,
  seek and stop, and which tracks; dashi-play says where the film is and what
  went wrong. Where a film was left, what the buttons do and what is drawn
  are the app's.
- **Pictures are software frames.** Each picture is converted to the size it
  is shown at and written to memory the Metal host reads (`SHM1`, below).
  Decoding is GStreamer's choice of decoder: a hardware one where the
  computer has one that GStreamer can use, software otherwise.

## What the app does

1. **Start it:** `dashi-play serve --embed SOCKET`, with its standard input
   and output as pipes. `SOCKET` is a path of the app's choosing in
   `$XDG_RUNTIME_DIR`, new for each film. The first line it says is `ready`.
2. **Show it:** an `<Embed socket={SOCKET}>` as large as the film may be
   (`@dashi/ui/tv`'s `TvFilm`: the whole window). The Metal host connects to
   the socket and says how large the box is; a film opened before it connects
   plays its sound and shows its pictures once it does.
3. **Open a film:** `open` with its path, and the seconds to start from.
   `state` says `loading`, then `tracks`, then `playing` (or `paused` when
   asked for), and `position` twice a second from then on.
4. **The buttons:** `pause`, `play`, `seek`. A seek while paused shows the
   picture it lands on.
5. **End it:** `stop`, or close its input. It exits and removes the socket.
   When a film reaches its end it says `ended` and waits: the app stops it or
   opens another.

Library on a TV is the one caller today (docs/tv/design.md, "Apps").

## The control channel

One JSON object a line, UTF-8: the app's requests on dashi-play's standard
input, dashi-play's events on its standard output. Its standard error is a
log for people. There are no replies: a request shows in the events that
follow it. A line that is no request is passed over, with a note on the log;
a time that is not zero or more seconds is no request. Each side skips fields
and messages it does not know, so a new one does not raise the version
(`ready`'s `version`, 1 now).

It is a pair of pipes, not a socket, because only the process that started
dashi-play may speak to it, and a pipe says so without a check: nothing else
on the machine can open it, and a closed pipe is the app gone.

### Requests

| `type` | Fields | What it asks |
| --- | --- | --- |
| `open` | `path`, `at` (seconds, 0 without), `paused` (false without) | The film at `path`, from `at`. The film before it ends. |
| `play` | | Play on. |
| `pause` | | Stand still. |
| `seek` | `to` (seconds) | Go to the nearest picture that can be shown at once: the key frame at or after `to` going forward, at or before it going back. |
| `audio` | `track` (an id from `tracks`) | That track's sound. |
| `subtitles` | `track` (an id from `tracks`, or null) | That track's words drawn in the picture; none with null. |
| `stop` | | The film ends and dashi-play exits. |

### Events

| `type` | Fields | When |
| --- | --- | --- |
| `ready` | `version` | Once, first: it listens on the socket and reads requests. |
| `state` | `state` | When it changes: `loading`, `playing`, `paused`, `ended`, `stopped`. |
| `position` | `at`, `length` (seconds; null when the file does not say), `dropped` | About twice a second while a film is open, and after a seek. |
| `tracks` | `audio`, `subtitles` (each a list of `{id, name, language}`), `audioAt`, `subtitlesAt` (an id, or null) | Once the film is open, and when the track in use changes. |
| `error` | `kind`, `words` | Something went wrong; `words` is a sentence for the person. |

A track's `name` is its own title when it has one, and is empty otherwise;
`language` is the code the file gives ("en", "spa") or null. The app makes the
words ("English", "Track 2").

`error`'s `kind`:

| `kind` | Meaning | The film |
| --- | --- | --- |
| `unreadable` | The file is not there, can't be read, or is no film. | Over: `stopped` follows. |
| `unsupported` | Its picture is in a format this computer has no decoder for; `words` names the decoder. | Over. |
| `sound` | Its sound can't be played (no decoder, or no output). | Goes on, silent. |
| `failed` | Anything else. | Over. |

`dropped` counts the pictures left out since the film opened because the
window had not yet shown the ones before (below). Library writes one line a
film to its log when the film is left: `dev.dashi.library: “Harbour Clock”
left at 0:22 of 1:30, 1 picture dropped`.

## The pictures

The embed protocol is mirin's, version 1 (`../mirin/docs/metal.md`, "Embedded
surfaces (Linux)"): dashi-play listens on a `SOCK_SEQPACKET` socket (mode
0600) and serves one host at a time.

- The host's `configure` gives the box in pixels. dashi-play fits the film in
  it whole, by the film's own shape (its pixels' shape counted), and sends a
  buffer of exactly the box with the picture in the middle and black round
  it: the host never stretches a frame, so the bars are part of the picture.
  A box that changes size gets pictures of the new size from the next one,
  and a paused film is drawn again.
- A frame is `SHM1`: BGRA, premultiplied (a film is opaque), each row
  `width × 4` bytes, in a sealed memory file passed once with its first
  frame and written again after the host's `release`.
- **Nothing queues.** dashi-play owns three buffers at most. A picture due
  while none is free, or while the socket would block, is dropped and
  counted; the decoder never waits for the window. Sound keeps the clock, so
  a slow window loses pictures, not time.
- The scaling and the conversion to BGRA are one step
  (`videoconvertscale`), on up to four threads, done to the fitted size: a
  4K film in a 1080p box costs a 1080p write.

## One frame: `still`

`dashi-play still FILM [--out JPEG] [--width N]` prints one line and exits:

```json
{"playable":true,"needs":null,"length":5400.2,"width":1920,"height":1080,"written":true}
```

`playable` says whether the picture can be decoded here, and `needs` what is
missing when not (a decoder's name) or why it is no film. With `--out`, a
frame from a tenth of the way in is written there as a JPEG `N` pixels wide
(656 without), to a file beside it first and renamed, so a reader never sees
half of one. It plays no sound and opens no socket. Library makes its tiles
and learns each film's length with it, and keeps both.

## Measuring: `measure`

`dashi-play measure FILM [--width W] [--height H] [--seconds S]` decodes as
fast as it can into a box of that size with no window and no sound, and
prints the pictures a second it made and the processor cores it used. It is
how "Speed" below was measured.

## What plays

Whatever the computer's GStreamer decodes; dashi-play names no format. The
package asks for GStreamer's base and good plugins (Matroska, WebM and MP4;
VP8 and VP9; Vorbis, Opus, FLAC) and recommends three more:
`gstreamer1-plugin-libav` (AAC, AC-3, MPEG-4 and what else the system's
FFmpeg decodes), `gstreamer1-plugin-openh264` (H.264, by Cisco's binary,
which Fedora carries in a repository of its own) and
`gstreamer1-plugin-dav1d` (AV1, by dav1d: GStreamer's libav plugin gives no
AV1 decoder, whatever the FFmpeg). Fedora's FFmpeg leaves
H.264 and H.265 out, so on a plain Fedora H.264 plays through OpenH264 and
H.265 does not play; with an FFmpeg that has them (`libavcodec-freeworld`,
which the Mac mini's Aurora carries), both do.
A film whose picture has no decoder is `unsupported`, with the decoder's
name; one whose sound has none plays silent, and says so. That is true of
the computer on the day it is asked, so Library keeps a film's frame and
length but never that it can't be played: it asks `still` again each time
it starts, and a decoder installed since is found (D1730).

- **Sound** goes to the default output through PulseAudio's protocol
  (`pipewire-pulseaudio`), at the film's own volume: the TV's volume keys are
  the system's, as for any app.
- **Subtitles** are the film's own text tracks, and a `.srt` beside the film
  with its name. GStreamer draws them into the picture (playbin's overlay),
  so they are part of each frame, in a face read from a sofa
  (`player/words.rs`). They start off. playbin's `text` flag stays on from
  the start and the overlay is told to keep quiet: taking the flag away and
  giving it back while a film is open leaves the words unlinked for good.
- **A track chosen while the film plays** is not there at once. Another
  subtitle track's words come with its next line, and another sound track is
  heard once what was already read of the one before has played, a second or
  so. dashi-play does not read the film again from where it stands to hurry
  either: a flushing seek on the heels of playbin's switch never returns
  (GStreamer 1.28), and a film that stops for good is worse than a line that
  comes late. A line that began before the place a seek lands on is not
  drawn either; the next one is.
- Pictures drawn as subtitles (DVD and Blu-ray tracks) are listed and drawn
  as GStreamer does them.

## Speed

Measured on 18 December 2026 with `measure`, a release build, on the Mac
mini this was built for (M2 Pro, Fedora, GStreamer 1.28): everything in
software, since GStreamer has no decoder for Apple's video hardware there.
The films were test patterns with a running clock, which decode more easily
than a real film does, so real films cost more than this.

| Film | Box | Pictures a second | Cores used | At the film's own 24 a second |
| --- | --- | --- | --- | --- |
| H.264 1080p | 1920 × 1080 | 134 | 2.1 | about 0.4 of a core |
| H.264 1080p | 3840 × 2160 | 51 | 3.0 | about 1.4 cores |
| VP9 1080p | 1920 × 1080 | 140 | 5.0 | about 0.9 of a core |

So 1080p plays with room to spare on a 1080p screen, and on a 4K screen a
1080p film at 24 or 30 pictures a second fits while one at 60 does not.
A 4K film was not measured. The Metal host's own copy of each frame is not
in these numbers.

In the development VM (six cores, no graphics card: Mesa draws in software)
the same H.264 film in Library on a 1080p screen took 0.65 to 0.7 of a core
in dashi-play, with 2.5 cores in the Metal host and 0.7 in the compositor,
both drawing in software; one picture was dropped in 22 seconds.

## What it can't do yet

- **No hardware frames.** Every picture is copied once by dashi-play and once
  by the Metal host. A DMA-BUF path (the embed protocol has one) waits for a
  decoder that gives such frames on this hardware.
- **No HDR**, no tone mapping: a 10-bit film is converted to 8-bit BGRA as
  `videoconvertscale` does it.
- **One speed.** No fast forward, no frame steps.
- **Files only.** `path` is a file on this computer: no streams, no discs.
- **No chapters**, and no choice of a subtitle's size or place.
- **dashi-play exports nothing.** The film is a player on the bus (MPRIS)
  through Library, not through dashi-play: Library owns the name while a film
  is on the screen (`apps/library/lib/mpris.ts`, decisions.md D1729), and
  turns `Play`, `Pause` and `Seek` into the requests above.

## Checks

- `cargo test -p dashi-play`: the letterbox sums (`fit.rs`), the embed's
  bytes (`wire.rs`), the buffer's writes (`slot.rs`), the requests' parsing
  and the golden messages (`fixtures.rs` writes `test/fixtures/play/
  messages.json` from the Rust types and fails until it is committed).
- `bun test packages/shell/test/play-contract.test.ts`: the app's shapes
  parse every message in that file.
- By hand, in the VM: docs/tv/design.md, "Apps", Library.
