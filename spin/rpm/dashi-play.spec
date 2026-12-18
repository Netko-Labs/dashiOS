# dashi-play: Dashi's film player (Rust, GStreamer). Built by spin/build-rpms,
# which sets dashi_snapshot and dashi_source in the SRPM's spec, and may define
# cargo_target (where Cargo builds, outside the source tree); elsewhere (COPR)
# Cargo builds in the build dir.
%global debug_package %{nil}
%{!?cargo_target:%global cargo_target %{_builddir}/cargo-target}

Name:           dashi-play
Version:        %{dashi_snapshot}
Release:        1%{?dist}
Summary:        Dashi's film player: decodes a film and hands its frames to a Dashi window
License:        MIT AND Unicode-3.0
URL:            https://github.com/Netko-Labs/dashiOS
Source0:        %{dashi_source}.tar.gz
ExclusiveArch:  x86_64 aarch64

BuildRequires:  cargo >= 1.88
BuildRequires:  rust >= 1.88
BuildRequires:  pkgconfig(gstreamer-1.0)
BuildRequires:  pkgconfig(gstreamer-app-1.0)
BuildRequires:  pkgconfig(gstreamer-video-1.0)

# GStreamer is a separate program's libraries (LGPL-2.1-or-later), linked as the system's shared ones.
# playbin, the scaler, subtitles drawn into the picture:
Requires:       gstreamer1-plugins-base
# MP4, Matroska and WebM, VP8 and VP9, the tiles' JPEGs, sound to PipeWire's PulseAudio server:
Requires:       gstreamer1-plugins-good
Requires:       pipewire-pulseaudio
# AAC, AC-3 and what else the system's FFmpeg decodes (Fedora's own leaves H.264 and H.265 out); H.264 by
# Cisco's OpenH264, a binary Fedora carries in its own repository; AV1 by dav1d (the plugin MIT and Apache-2.0,
# dav1d BSD-2-Clause), which libav's plugin does not give. A film without a decoder says so.
Recommends:     gstreamer1-plugin-libav
Recommends:     gstreamer1-plugin-openh264
Recommends:     gstreamer1-plugin-dav1d

%description
dashi-play plays one film for the app that shows it (Library, on a TV): it
decodes with GStreamer, plays the sound on the person's output, and hands each
frame, fitted to the window, to the Metal host through an embed's socket. The
app speaks to it on its standard input and output. It runs as the person, only
while a film is open. See docs/play.md.

%prep
%autosetup -n %{dashi_source}

%build
# Network is needed for the crates (no vendored sources); a local rpmbuild has it.
export CARGO_TARGET_DIR=%{cargo_target}
cargo build --release --locked -p dashi-play

%check
export CARGO_TARGET_DIR=%{cargo_target}
cargo test --release --locked -p dashi-play

%install
install -Dm0755 %{cargo_target}/release/dashi-play %{buildroot}%{_libexecdir}/dashi/dashi-play

%files
%license LICENSE
%license spin/dashi-play/usr/share/licenses/dashi-play/LICENSE.dependencies
%{_libexecdir}/dashi/dashi-play

%changelog
* Fri Dec 18 2026 PejeDev <hi@peje.dev> - 0.10.0
- A film player for Dashi on a TV.
