//! Whether a password is an account's, as Linux-PAM's own helper says it.

use std::{
    io::{self, Write},
    process::{Command, Stdio},
};

use zeroize::Zeroizing;

/// Linux-PAM's: reads the shadow file, and answers for anyone when root runs it.
const CHECKER: &str = "/usr/sbin/unix_chkpwd";

/// Whether `password` is the account `name`'s. An empty one is nobody's.
pub fn is_right(name: &str, password: &str) -> io::Result<bool> {
    ask(CHECKER, name, password)
}

fn ask(checker: &str, name: &str, password: &str) -> io::Result<bool> {
    if password.is_empty() {
        return Ok(false);
    }
    let mut child = Command::new(checker)
        .args([name, "nonull"])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()?;
    if let Some(mut stdin) = child.stdin.take() {
        // NUL-terminated, in one write: it reads once.
        let mut line = Zeroizing::new(Vec::with_capacity(password.len() + 1));
        line.extend_from_slice(password.as_bytes());
        line.push(0);
        // One that stopped listening says so with its status.
        let _ = stdin.write_all(&line);
    }
    Ok(child.wait()?.success())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, os::unix::fs::PermissionsExt};

    #[test]
    fn the_checker_gets_the_name_and_the_password_on_its_stdin() {
        let directory = tempfile::tempdir().unwrap();
        let checker = directory.path().join("checker");
        fs::write(
            &checker,
            "#!/bin/sh\n[ \"$1 $2\" = 'ada nonull' ] && [ \"$(tr '\\0' '\\n')\" = 'correct horse' ]\n",
        )
        .unwrap();
        fs::set_permissions(&checker, fs::Permissions::from_mode(0o755)).unwrap();
        let checker = checker.to_str().unwrap();
        assert!(ask(checker, "ada", "correct horse").unwrap());
        assert!(!ask(checker, "ada", "wrong").unwrap());
        assert!(!ask(checker, "bob", "correct horse").unwrap());
        assert!(!ask(checker, "ada", "").unwrap());
        assert!(ask("/no/such/checker", "ada", "a").is_err());
    }
}
