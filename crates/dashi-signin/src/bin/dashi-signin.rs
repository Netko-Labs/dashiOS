//! Changing how the person at the screen signs in (docs/signin.md). The shell
//! runs it with `pkexec`, which asks for the password or the PIN first:
//!
//! ```text
//! dashi-signin status             what is set, as JSON; anyone may ask
//! dashi-signin pin set            the new PIN on stdin
//! dashi-signin pin clear
//! dashi-signin automatic on|off
//! dashi-signin unlock            exit 0 if stdin is the PIN or the password
//! ```
//!
//! `unlock` is a TV's lock asking, and polkit lets the person at the screen
//! without a question: it changes nothing but the count of wrong PINs.
//!
//! It only ever changes the caller's own: pkexec says who that is, never an
//! argument.

use std::{env, fs, io, path::Path, process::ExitCode};

use dashi_signin::{
    automatic, password,
    person::{self, Person},
    pins::Pins,
    secret::read_secret,
};

const USAGE: &str = "use: dashi-signin status | pin set|clear | automatic on|off | unlock";

/// Who asked: pkexec's caller, or sudo's.
fn caller() -> Option<Person> {
    ["PKEXEC_UID", "SUDO_UID"]
        .iter()
        .find_map(|name| env::var(name).ok())
        .and_then(|uid| uid.parse().ok())
        .and_then(person::by_uid)
        .filter(|person| person.uid != 0)
}

fn status() -> String {
    let who = fs::read_to_string(automatic::CONFIG)
        .ok()
        .and_then(|config| automatic::who(&config).ok().flatten());
    // SAFETY: getuid takes nothing and can't fail.
    let uid = unsafe { libc::getuid() };
    let pins = Pins::default();
    serde_json::json!({ "pin": pins.exists(uid), "pinOff": pins.is_off(uid), "automatic": who })
        .to_string()
}

/// Whether `secret` lets them in. Their password also turns a PIN that was turned off back on.
fn unlocks(pins: &Pins, person: &Person, secret: &str) -> io::Result<bool> {
    if pins.check(person.uid, secret)? {
        return Ok(true);
    }
    let right = password::is_right(&person.name, secret)?;
    if right {
        pins.password_given(person.uid)?;
    }
    Ok(right)
}

/// What was asked is done, or the answer is yes.
fn carry_out(words: &[&str]) -> io::Result<bool> {
    if !person::is_root() {
        return Err(io::Error::other("this needs root: run it with pkexec"));
    }
    let person = caller().ok_or_else(|| io::Error::other("nobody to do it for"))?;
    if words == ["unlock"] {
        return unlocks(&Pins::default(), &person, &read_secret(io::stdin().lock())?);
    }
    change(&person, words).map(|()| true)
}

fn change(person: &Person, words: &[&str]) -> io::Result<()> {
    let pins = Pins::default();
    let config = Path::new(automatic::CONFIG);
    match words {
        ["pin", "set"] => pins.set(person.uid, &read_secret(io::stdin().lock())?),
        ["pin", "clear"] => pins.clear(person.uid),
        ["automatic", "on"] => automatic::write(config, Some(&person.name)),
        ["automatic", "off"] => automatic::write(config, None),
        _ => Err(io::Error::new(io::ErrorKind::InvalidInput, USAGE)),
    }
}

fn main() -> ExitCode {
    let words: Vec<String> = env::args().skip(1).collect();
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    if words == ["status"] {
        println!("{}", status());
        return ExitCode::SUCCESS;
    }
    match carry_out(&words) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(error) => {
            eprintln!("dashi-signin: {error}");
            ExitCode::FAILURE
        }
    }
}
