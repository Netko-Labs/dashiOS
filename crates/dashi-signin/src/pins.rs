//! The PINs, one a person, under `/var/lib/dashi-signin/pins`:
//!
//! - `<uid>`: the PIN's Argon2id hash (root's, 0600). That it is there is no
//!   secret: the shell shows digits to press only to someone with a PIN.
//! - `<uid>.tries`: wrong tries in a row, counted before each check and under
//!   a lock, so many at once count as many.
//! - `<uid>.off`: too many. The PIN answers nothing until the password does.
//! - `<uid>.asked`: the process that last began to ask (`asker`). Only if that
//!   very one goes on to let them in was the password right: `sudo` also comes
//!   to the same place for a command that asks for nothing (`NOPASSWD`), and
//!   that must not give a guesser five more tries.

use std::{
    fs::{self, File, OpenOptions, Permissions},
    io::{self, Read, Seek, Write},
    os::{
        fd::AsRawFd,
        unix::fs::{OpenOptionsExt, PermissionsExt},
    },
    path::{Path, PathBuf},
};

use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};

pub const DIRECTORY: &str = "/var/lib/dashi-signin/pins";
/// Digits in a PIN.
pub const SHORTEST: usize = 4;
pub const LONGEST: usize = 12;
/// Wrong PINs in a row before only the password will do.
pub const TRIES: u8 = 5;

/// Whether `text` could be a PIN: anything else is a password, and not a wrong try.
pub fn is_pin(text: &str) -> bool {
    (SHORTEST..=LONGEST).contains(&text.len()) && text.bytes().all(|byte| byte.is_ascii_digit())
}

pub struct Pins {
    directory: PathBuf,
}

impl Default for Pins {
    fn default() -> Self {
        Self::at(DIRECTORY)
    }
}

impl Pins {
    pub fn at(directory: impl Into<PathBuf>) -> Self {
        Self {
            directory: directory.into(),
        }
    }

    fn file(&self, uid: u32, suffix: &str) -> PathBuf {
        self.directory.join(format!("{uid}{suffix}"))
    }

    /// This person has a PIN.
    pub fn exists(&self, uid: u32) -> bool {
        self.file(uid, "").exists()
    }

    /// Their PIN has had too many wrong tries.
    pub fn is_off(&self, uid: u32) -> bool {
        self.file(uid, ".off").exists()
    }

    pub fn set(&self, uid: u32, pin: &str) -> io::Result<()> {
        if !is_pin(pin) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                format!("a PIN is {SHORTEST} to {LONGEST} digits"),
            ));
        }
        fs::create_dir_all(&self.directory)?;
        // Anyone may see who has a PIN; only root reads what is in the files.
        fs::set_permissions(&self.directory, Permissions::from_mode(0o755))?;
        let hash = hash(pin)?;
        let next = self.file(uid, ".new");
        remove(&next)?;
        let mut file = private().create_new(true).write(true).open(&next)?;
        file.write_all(hash.as_bytes())?;
        file.sync_all()?;
        fs::rename(&next, self.file(uid, ""))?;
        self.settle(uid)
    }

    pub fn clear(&self, uid: u32) -> io::Result<()> {
        remove(&self.file(uid, ""))?;
        self.settle(uid)
    }

    /// `asker` begins to ask who this is.
    pub fn asked(&self, uid: u32, asker: &str) -> io::Result<()> {
        private()
            .create(true)
            .truncate(true)
            .write(true)
            .open(self.file(uid, ".asked"))?
            .write_all(asker.as_bytes())
    }

    /// `asker` lets them in: if it asked first, the password (or the PIN) was right.
    pub fn let_in(&self, uid: u32, asker: &str) -> io::Result<()> {
        match fs::read_to_string(self.file(uid, ".asked")) {
            Ok(asked) if asked == asker => self.settle(uid),
            _ => Ok(()),
        }
    }

    /// Their password was given and checked here: a PIN that was turned off works again.
    pub fn password_given(&self, uid: u32) -> io::Result<()> {
        self.settle(uid)
    }

    /// No wrong tries, and the PIN works again.
    fn settle(&self, uid: u32) -> io::Result<()> {
        remove(&self.file(uid, ".asked"))?;
        remove(&self.file(uid, ".tries"))?;
        remove(&self.file(uid, ".off"))
    }

    /// Whether `pin` is this person's. A wrong one counts; the last one allowed turns the PIN off.
    pub fn check(&self, uid: u32, pin: &str) -> io::Result<bool> {
        if !is_pin(pin) || !self.exists(uid) || self.is_off(uid) {
            return Ok(false);
        }
        let mut tries = private()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(self.file(uid, ".tries"))?;
        lock(&tries)?;
        let mut count = [0_u8];
        if tries.read(&mut count)? == 0 {
            count = [0];
        }
        // Someone who waited for the lock while another used the last try.
        if count[0] >= TRIES {
            return Ok(false);
        }
        // Counted first: a check that is killed half way is a wrong one.
        count[0] += 1;
        write_count(&mut tries, count[0])?;
        let stored = fs::read_to_string(self.file(uid, ""))?;
        if verify(&stored, pin) {
            write_count(&mut tries, 0)?;
            return Ok(true);
        }
        if count[0] == TRIES {
            File::create(self.file(uid, ".off"))?;
        }
        Ok(false)
    }
}

/// Options for a file only root reads.
fn private() -> OpenOptions {
    let mut options = OpenOptions::new();
    options.mode(0o600).custom_flags(libc::O_NOFOLLOW);
    options
}

fn remove(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// Waits for the file to be this process's alone; the kernel lets go when it is closed.
fn lock(file: &File) -> io::Result<()> {
    // SAFETY: the descriptor is `file`'s, open for the whole call.
    match unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX) } {
        0 => Ok(()),
        _ => Err(io::Error::last_os_error()),
    }
}

fn write_count(file: &mut File, count: u8) -> io::Result<()> {
    file.rewind()?;
    file.write_all(&[count])?;
    file.sync_all()
}

fn hash(pin: &str) -> io::Result<String> {
    let mut salt = [0_u8; 16];
    File::open("/dev/urandom")?.read_exact(&mut salt)?;
    let salt =
        SaltString::encode_b64(&salt).map_err(|error| io::Error::other(error.to_string()))?;
    Argon2::default()
        .hash_password(pin.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|error| io::Error::other(error.to_string()))
}

/// A damaged file matches nothing.
fn verify(stored: &str, pin: &str) -> bool {
    PasswordHash::new(stored.trim()).is_ok_and(|hash| {
        Argon2::default()
            .verify_password(pin.as_bytes(), &hash)
            .is_ok()
    })
}

#[cfg(test)]
mod tests;
