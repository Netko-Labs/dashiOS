//! Which process PAM is asking for: `pam_exec` runs this program from it, so
//! it is the parent, the same one for every question of one `sudo`.

use std::{fs, io};

/// The parent's pid and when it started, which no later process shares.
pub fn asker() -> io::Result<String> {
    // SAFETY: getppid takes nothing and can't fail.
    let parent = unsafe { libc::getppid() };
    let stat = fs::read_to_string(format!("/proc/{parent}/stat"))?;
    started(&stat)
        .map(|time| format!("{parent} {time}"))
        .ok_or_else(|| io::Error::other("the asking process can't be told"))
}

/// The 22nd field of `/proc/<pid>/stat`; the second, a name in brackets, may hold anything.
fn started(stat: &str) -> Option<&str> {
    let (_, rest) = stat.rsplit_once(')')?;
    rest.split_whitespace().nth(19)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_start_time_is_found_after_any_name() {
        let rest = "S 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 9999 20 21";
        assert_eq!(started(&format!("42 (sudo) {rest}")), Some("9999"));
        assert_eq!(started(&format!("42 (a) b ) {rest}")), Some("9999"));
        assert_eq!(started("42 (sudo) S 1"), None);
    }

    #[test]
    fn an_asker_is_the_same_each_time() {
        assert_eq!(asker().unwrap(), asker().unwrap());
    }
}
