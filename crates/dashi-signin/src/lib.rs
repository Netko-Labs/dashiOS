//! How a person proves who they are besides the password, and whether they
//! are asked at all (docs/signin.md): the PIN that answers `sudo` and the
//! administrator's prompts (`pins`), and automatic sign-in (`automatic`).
//!
//! `dashi-signin` changes both, as root, through polkit; `dashi-pin-pam` is
//! what PAM asks.

pub mod asker;
pub mod automatic;
pub mod password;
pub mod person;
pub mod pins;
pub mod secret;
