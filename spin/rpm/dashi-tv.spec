# dashi-tv: Dashi on a TV, worked with a remote: the file that makes sessions
# and the login screen a TV's, the remote and the home's tiles. Built by spin/build-rpms.
Name:           dashi-tv
Version:        %{dashi_snapshot}
Release:        1%{?dist}
Summary:        Dashi on a TV: its own home in place of the desktop, worked with a remote
License:        MIT
URL:            https://github.com/Netko-Labs/dashiOS
Source0:        %{dashi_source}.tar.gz
BuildArch:      noarch
BuildRequires:  systemd-rpm-macros

# The login screen and @dashi/home itself (in node_modules) come with these.
Requires:       dashi = %{version}-%{release}
Requires:       dashi-greeter = %{version}-%{release}
Requires:       dashi-remote = %{version}-%{release}
# Films: Library's player.
Requires:       dashi-play = %{version}-%{release}
# Its PIN signs in here: the line in greetd's PAM file is dashi-signin's to write.
Requires:       dashi-signin = %{version}-%{release}
Requires(post): dashi-signin
# The login screen (xdm_t) reads the tiles' socket: its SELinux module.
Requires(post): policycoreutils
Requires(postun): policycoreutils
%{?systemd_requires}

%description
Makes a Dashi computer a TV's: signing in leads to a home screen with the
apps, worked with an Apple TV Remote, in place of the desktop, and the login
screen can be read from across a room (%{_datadir}/dashi/tv turns both on;
removing this package turns them off). The home shows the few things from
Home Assistant that /etc/dashi/home.json names. See docs/tv/design.md.

%prep
%autosetup -n %{dashi_source}

%build

%install
install -d %{buildroot}%{_datadir}/dashi
echo "This computer is a TV's: the login screen is laid out for a remote, and sessions run the TV's shell." > %{buildroot}%{_datadir}/dashi/tv
install -Dm0644 spin/dashi-tv/usr/lib/systemd/system/dashi-home.service %{buildroot}%{_unitdir}/dashi-home.service
install -Dm0644 spin/dashi-tv/usr/lib/sysusers.d/dashi-home.conf %{buildroot}%{_sysusersdir}/dashi-home.conf
install -Dm0644 spin/dashi-tv/usr/share/selinux/packages/dashi-tv.cil %{buildroot}%{_datadir}/selinux/packages/dashi-tv.cil
# Settings' Home: the file changed as root, through polkit.
install -Dm0755 spin/dashi-tv/usr/libexec/dashi/dashi-home-configure %{buildroot}%{_libexecdir}/dashi/dashi-home-configure
install -Dm0644 spin/dashi-tv/usr/share/polkit-1/actions/dev.dashi.home.policy %{buildroot}%{_datadir}/polkit-1/actions/dev.dashi.home.policy
install -d %{buildroot}%{_presetdir}
echo "enable dashi-home.service" > %{buildroot}%{_presetdir}/80-dashi-tv.preset

%post
if command -v selinuxenabled >/dev/null && selinuxenabled; then
  semodule -i %{_datadir}/selinux/packages/dashi-tv.cil >/dev/null 2>&1 || :
fi
%systemd_post dashi-home.service
%{_libexecdir}/dashi/dashi-pam-wire add || :

%preun
%systemd_preun dashi-home.service

%postun
# The TV's file is gone: greetd takes the password alone again.
if [ $1 -eq 0 ] && [ -x %{_libexecdir}/dashi/dashi-pam-wire ]; then
  %{_libexecdir}/dashi/dashi-pam-wire add || :
fi
if [ $1 -eq 0 ] && command -v selinuxenabled >/dev/null && selinuxenabled; then
  semodule -r dashi-tv >/dev/null 2>&1 || :
fi
%systemd_postun_with_restart dashi-home.service

%files
%license LICENSE
%{_datadir}/dashi/tv
%{_unitdir}/dashi-home.service
%{_sysusersdir}/dashi-home.conf
%{_presetdir}/80-dashi-tv.preset
%{_datadir}/selinux/packages/dashi-tv.cil
%{_libexecdir}/dashi/dashi-home-configure
%{_datadir}/polkit-1/actions/dev.dashi.home.policy

%changelog
* Thu Dec 17 2026 PejeDev <hi@peje.dev> - 0.10.0
- The TV's home in place of the desktop, and the home's tiles.
