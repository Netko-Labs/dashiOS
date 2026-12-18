# dashi-remote: a paired Siri Remote as a keyboard and a trackpad (Rust). Built by
# spin/build-rpms, which sets dashi_snapshot and dashi_source in the SRPM's
# spec, and may define cargo_target (where Cargo builds, outside the source
# tree); elsewhere (COPR) Cargo builds in the build dir.
%global debug_package %{nil}
%{!?cargo_target:%global cargo_target %{_builddir}/cargo-target}

Name:           dashi-remote
Version:        %{dashi_snapshot}
Release:        1%{?dist}
Summary:        An Apple TV Remote as a keyboard and a trackpad
License:        MIT AND Unicode-3.0
URL:            https://github.com/Netko-Labs/dashiOS
Source0:        %{dashi_source}.tar.gz
ExclusiveArch:  x86_64 aarch64

BuildRequires:  cargo >= 1.88
BuildRequires:  rust >= 1.88
BuildRequires:  systemd-rpm-macros
# libopus (BSD-3-Clause), the system's shared library: the remote's voice is Opus (src/opus.rs).
BuildRequires:  opus-devel

Requires:       bluez
Requires:       opus
%{?systemd_requires}

%description
dashi-remote reads a Siri Remote that is paired with this computer, through
BlueZ, and presses keys for its buttons on a virtual keyboard that can send
those thirteen keys and no other. Its touch surface is arrow keys, or a
virtual trackpad while the TV's shell asks for one. While Siri is held, the
remote's microphone is heard by the person at the TV's own programs, and by
no one else. It runs as its own user from boot, so the
remote works in the login screen and in every session. See docs/tv/design.md.

%prep
%autosetup -n %{dashi_source}

%build
# Network is needed for the crates (no vendored sources); a local rpmbuild has it.
export CARGO_TARGET_DIR=%{cargo_target}
cargo build --release --locked -p dashi-remote

%check
export CARGO_TARGET_DIR=%{cargo_target}
cargo test --release --locked -p dashi-remote

%install
install -Dm0755 %{cargo_target}/release/dashi-remote %{buildroot}%{_libexecdir}/dashi/dashi-remote
install -Dm0644 spin/dashi-remote/usr/lib/systemd/system/dashi-remote.service %{buildroot}%{_unitdir}/dashi-remote.service
install -Dm0644 spin/dashi-remote/usr/lib/sysusers.d/dashi-remote.conf %{buildroot}%{_sysusersdir}/dashi-remote.conf
install -Dm0644 spin/dashi-remote/usr/lib/udev/rules.d/70-dashi-remote.rules %{buildroot}%{_udevrulesdir}/70-dashi-remote.rules
install -Dm0644 spin/dashi-remote/usr/lib/modules-load.d/dashi-remote.conf %{buildroot}%{_modulesloaddir}/dashi-remote.conf
install -d %{buildroot}%{_presetdir}
echo "enable dashi-remote.service" > %{buildroot}%{_presetdir}/80-dashi-remote.preset

%post
%systemd_post dashi-remote.service

%posttrans
# Works without a restart: the module now, and the device in its group before the service opens it.
if [ -d /run/systemd/system ]; then
  modprobe uinput >/dev/null 2>&1 || :
  udevadm control --reload >/dev/null 2>&1 || :
  udevadm trigger --settle --name-match=/dev/uinput >/dev/null 2>&1 || :
  systemctl daemon-reload >/dev/null 2>&1 || :
  if systemctl --quiet is-enabled dashi-remote.service; then
    systemctl restart dashi-remote.service >/dev/null 2>&1 || :
  fi
fi

%preun
%systemd_preun dashi-remote.service

%postun
%systemd_postun dashi-remote.service

%files
%license LICENSE
%license spin/dashi-remote/usr/share/licenses/dashi-remote/LICENSE.dependencies
%{_libexecdir}/dashi/dashi-remote
%{_unitdir}/dashi-remote.service
%{_sysusersdir}/dashi-remote.conf
%{_udevrulesdir}/70-dashi-remote.rules
%{_modulesloaddir}/dashi-remote.conf
%{_presetdir}/80-dashi-remote.preset

%changelog
* Thu Dec 17 2026 PejeDev <hi@peje.dev> - 0.10.0
- A paired Siri Remote as a keyboard and a trackpad.
