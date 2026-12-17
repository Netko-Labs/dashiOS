//! A PIN read from a pipe: never an argument, never the environment.

use std::io::{self, Read};

use zeroize::Zeroizing;

/// More than any password PAM takes; what is longer is not read.
const MOST: u64 = 4096;

/// The first line (or NUL-terminated string, as `pam_exec` writes it) of `from`; wiped when dropped.
pub fn read_secret(from: impl Read) -> io::Result<Zeroizing<String>> {
    let mut bytes = Zeroizing::new(Vec::with_capacity(MOST as usize));
    from.take(MOST).read_to_end(&mut bytes)?;
    let end = bytes
        .iter()
        .position(|byte| matches!(byte, 0 | b'\n' | b'\r'))
        .unwrap_or(bytes.len());
    // Not UTF-8: no PIN, so nothing to check.
    Ok(Zeroizing::new(
        std::str::from_utf8(&bytes[..end])
            .unwrap_or_default()
            .to_owned(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_ends_at_the_first_nul_or_line() {
        assert_eq!(read_secret(&b"2468\0"[..]).unwrap().as_str(), "2468");
        assert_eq!(read_secret(&b"2468\nmore"[..]).unwrap().as_str(), "2468");
        assert_eq!(read_secret(&b"2468"[..]).unwrap().as_str(), "2468");
        assert_eq!(read_secret(&b"\xff\xfe"[..]).unwrap().as_str(), "");
    }
}
