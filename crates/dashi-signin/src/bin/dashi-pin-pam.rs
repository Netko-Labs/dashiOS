//! What PAM asks about a PIN (docs/signin.md). `pam_exec` runs it as root in
//! `sudo`'s and polkit's stacks, with the person in `PAM_USER`:
//!
//! - `usable`: they have a PIN and it is on. When it is off it says why.
//! - `check`: what they typed (on stdin) is their PIN.
//! - `settle`: they are let in. If they were asked first, wrong PINs are
//!   forgotten.
//!
//! Exit status 0 is yes. Anything that goes wrong is a no, and PAM goes on to
//! the password.

use std::{env, io, process::ExitCode};

use dashi_signin::{
    asker::asker,
    person::{self, Person},
    pins::Pins,
    secret::read_secret,
};

fn answer(question: &str, person: &Person) -> io::Result<bool> {
    let pins = Pins::default();
    match question {
        "usable" => {
            if !pins.exists(person.uid) {
                return Ok(false);
            }
            pins.asked(person.uid, &asker()?)?;
            let off = pins.is_off(person.uid);
            if off {
                // pam_exec's `stdout` passes this on to whoever is asking.
                println!("Too many wrong PINs. Use your password to turn the PIN back on.");
            }
            Ok(!off)
        }
        "check" => pins.check(person.uid, &read_secret(io::stdin().lock())?),
        "settle" => pins.let_in(person.uid, &asker()?).map(|()| true),
        _ => Ok(false),
    }
}

fn main() -> ExitCode {
    if !person::is_root() {
        eprintln!("dashi-pin-pam: PAM runs this, as root");
        return ExitCode::FAILURE;
    }
    let question = env::args().nth(1).unwrap_or_default();
    let person = env::var("PAM_USER")
        .ok()
        .and_then(|name| person::by_name(&name));
    match person.map(|person| answer(&question, &person)) {
        Some(Ok(true)) => ExitCode::SUCCESS,
        Some(Err(error)) => {
            eprintln!("dashi-pin-pam: {question}: {error}");
            ExitCode::FAILURE
        }
        _ => ExitCode::FAILURE,
    }
}
