# The PIN and automatic sign-in

How a person proves who they are besides the password, and whether they are
asked at all. `crates/dashi-signin` does both; Settings, Users, is where they
are set.

## What each does

- **Automatic sign-in** starts one person's session when the computer starts,
  without asking. Logging out comes to the login screen, and so does a session
  that fails.
- **The PIN**, 4 to 12 digits, answers where a running session asks for the
  password: `sudo`, and every administrator's prompt (polkit). It is for a
  computer that is already signed in, a TV above all, where a password takes a
  minute with a remote. The password still works in the same place.
- **On a TV** (`/usr/share/dashi/tv`, the `dashi-tv` package) **the PIN also
  signs in and unlocks the screen** (decisions.md D1712). Nowhere else does it.

A PIN never opens the vault (`docs/secrets.md`): that takes the password.
After an automatic sign-in, or one with a PIN, it is shut until the password
is given.

## The pieces

| Piece | Runs as | What it does |
| --- | --- | --- |
| `dashi-signin` | root, by `pkexec` (`status`: anyone) | `pin set` (the PIN on stdin), `pin clear`, `automatic on\|off`, `unlock` (a PIN or a password on stdin; exit 0 if it is the caller's), `status` |
| `dashi-pin-pam` | root, by PAM's `pam_exec` | Says whether there is a PIN, and whether what was typed is it |
| `dashi-pam-wire` | root, by the package | Puts the PIN's lines into `sudo`'s and polkit's PAM files, and on a TV greetd's, and takes them out |

The shell runs `dashi-signin` (`src/shared/accounts/sign-in.ts`). polkit asks
first, each time: for one's own PIN, the person's password (or the PIN they
have); for automatic sign-in, an administrator's. The tool changes it for
whoever asked, which `pkexec` says, never an argument. `unlock` is the one
polkit lets through without asking, for the person at the screen: it only
answers, and it counts wrong PINs like any other place. It checks the password
with Linux-PAM's own `unix_chkpwd`.

## The PIN's rules

- Only a hash is kept (Argon2id), in `/var/lib/dashi-signin/pins/<uid>`, root's
  alone. That a person has one can be seen by anyone: the prompt shows digits
  only to them.
- **Five wrong ones in a row turn it off**, everywhere, until the password is
  given at such a prompt, at a TV's login screen or at its lock. A try is counted before it is checked, and one at a time, so many
  at once are no way round. What isn't 4 to 12 digits is a password, and no
  try.
- "The password was given" means the process that asked went on to let them in
  (`asker.rs`). `sudo` gets to the same point for a command that needs no
  password (`NOPASSWD`), and that must not start the count again.
- Once someone is let in with a PIN at the login screen, PAM stops there: the
  vault's helper, further down greetd's file, is never handed a PIN.
- A PIN is never an argument, an environment variable or a log line. Agents'
  pictures blank the sheets it is pressed on.

What PAM is told, before the lines each file had:

```txt
auth       [success=ignore ignore=ignore default=1] pam_exec.so quiet stdout seteuid /usr/libexec/dashi/dashi-pin-pam usable
auth       sufficient   pam_exec.so quiet expose_authtok seteuid /usr/libexec/dashi/dashi-pin-pam check
account    optional     pam_exec.so quiet seteuid /usr/libexec/dashi/dashi-pin-pam settle
```

Without a PIN the first line skips the second, and nothing changes: a
fingerprint is still asked for first. With one, the PIN or the password is
typed at the first prompt, and whatever came before (a fingerprint) comes
after it.

A person whose `sudo` is set to ask for nothing (`NOPASSWD` in `/etc/sudoers`
or `/etc/sudoers.d`) isn't asked for the PIN there either.

## Automatic sign-in

greetd's own: `[initial_session]` in `/etc/greetd/config.toml`, which it starts
once after each start of the computer. `dashi-signin` writes that table and
leaves the rest of the file as it was. AccountsService's `AutomaticLogin` is
GDM's and does nothing for greetd; Settings uses it only where `dashi-signin`
isn't installed.

## With a remote

On a TV the login screen, the lock, an administrator's prompt and choosing a
PIN are one set of keys over the whole screen (`TvLogin` and `TvPrompt`,
`@dashi/ui/tv`; `docs/tv/design.md`, "Signing in"): the PIN's twelve first,
where there is one that works, with "Use password" below; then the letters.
Directions or a swipe move the ring, Center presses, Back erases and, held,
clears; from an empty field it goes back or cancels. A keyboard types the
digits and Return answers.

On the desktop an administrator's prompt is the sheet it was, with the digits
(`PinPad`, `@dashi/ui`): the first direction pressed shows a ring on 5. Once
the PIN is off it asks for the password, which takes a keyboard.

A TV's settings have both, the PIN and automatic sign-in (`docs/tv/design.md`,
"Settings").
