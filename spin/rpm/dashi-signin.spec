# dashi-signin: a PIN for admin prompts, and automatic sign-in
# (docs/signin.md). Built by spin/build-rpms, which sets dashi_snapshot and
# dashi_source, and may define cargo_target (where Cargo builds, outside the
# source tree); elsewhere (COPR) Cargo builds in the build dir.
%global debug_package %{nil}
%{!?cargo_target:%global cargo_target %{_builddir}/cargo-target}

Name:           dashi-signin
Version:        %{dashi_snapshot}
Release:        1%{?dist}
Summary:        A PIN for admin prompts, and automatic sign-in
License:        BSD-3-Clause AND MIT AND Unicode-3.0
URL:            https://github.com/Netko-Labs/dashiOS
Source0:        %{dashi_source}.tar.gz
ExclusiveArch:  x86_64 aarch64

BuildRequires:  cargo >= 1.88
BuildRequires:  rust >= 1.88

Requires:       pam
# pkexec is in it (or a package of its own that it needs).
Requires:       polkit
# sudo's, polkit's and (on a TV) greetd's PAM files get the PIN's lines; whichever comes or is updated later, again (triggers).
Requires(post): gawk
Requires(post): grep

%description
dashi-signin sets a PIN that answers sudo and the administrator's prompts in
place of the password, and turns automatic sign-in on and off. On a TV
(dashi-tv) the PIN signs in and unlocks the screen too. Dashi's
Settings runs it. Five wrong PINs in a row turn the PIN off until the password
is given.

%prep
%autosetup -n %{dashi_source}

%build
# Network is needed for the crates (no vendored sources); a local rpmbuild has it.
export CARGO_TARGET_DIR=%{cargo_target}
cargo build --release --locked -p dashi-signin

%check
export CARGO_TARGET_DIR=%{cargo_target}
cargo test --release --locked -p dashi-signin

%install
for bin in dashi-signin dashi-pin-pam; do
  install -Dm0755 %{cargo_target}/release/$bin %{buildroot}%{_libexecdir}/dashi/$bin
done
install -Dm0755 spin/dashi-signin/usr/libexec/dashi/dashi-pam-wire %{buildroot}%{_libexecdir}/dashi/dashi-pam-wire
install -Dm0644 spin/dashi-signin/usr/share/polkit-1/actions/dev.dashi.signin.policy %{buildroot}%{_datadir}/polkit-1/actions/dev.dashi.signin.policy
install -d %{buildroot}%{_sharedstatedir}/dashi-signin/pins

%post
%{_libexecdir}/dashi/dashi-pam-wire add || :

%triggerin -- sudo, polkit, greetd
%{_libexecdir}/dashi/dashi-pam-wire add || :

%preun
if [ $1 -eq 0 ]; then
  %{_libexecdir}/dashi/dashi-pam-wire remove || :
fi

%files
%license LICENSE
%license spin/dashi-signin/usr/share/licenses/dashi-signin/LICENSE.dependencies
%{_libexecdir}/dashi/dashi-signin
%{_libexecdir}/dashi/dashi-pin-pam
%{_libexecdir}/dashi/dashi-pam-wire
%{_datadir}/polkit-1/actions/dev.dashi.signin.policy
%dir %{_sharedstatedir}/dashi-signin
%dir %{_sharedstatedir}/dashi-signin/pins

%changelog
* Thu Dec 17 2026 PejeDev <hi@peje.dev> - 0.10.0
- New: a PIN in place of the password, and automatic sign-in.
