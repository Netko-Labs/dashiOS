//! Accounts: by name (PAM's) and by uid (pkexec's).

use std::ffi::{CStr, CString};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Person {
    pub uid: u32,
    pub name: String,
}

/// Room for an account's strings; more than glibc suggests.
const BUFFER: usize = 16 * 1024;

type Lookup<'a> =
    &'a dyn Fn(*mut libc::passwd, *mut libc::c_char, usize, *mut *mut libc::passwd) -> libc::c_int;

fn find(lookup: Lookup) -> Option<Person> {
    let mut buffer = vec![0 as libc::c_char; BUFFER];
    // SAFETY: `passwd` is plain C data (integers and pointers), for which all zeroes is a value.
    let mut entry: libc::passwd = unsafe { std::mem::zeroed() };
    let mut found: *mut libc::passwd = std::ptr::null_mut();
    let status = lookup(&mut entry, buffer.as_mut_ptr(), buffer.len(), &mut found);
    if status != 0 || found.is_null() {
        return None;
    }
    // SAFETY: the lookup succeeded, so `pw_name` is a NUL-terminated string in `buffer`, which is still alive.
    let name = unsafe { CStr::from_ptr(entry.pw_name) };
    Some(Person {
        uid: entry.pw_uid,
        name: name.to_str().ok()?.to_owned(),
    })
}

pub fn by_uid(uid: u32) -> Option<Person> {
    find(&|entry, buffer, size, found| {
        // SAFETY: `find` passes pointers to its own live entry, buffer (of `size`) and result.
        unsafe { libc::getpwuid_r(uid, entry, buffer, size, found) }
    })
}

pub fn by_name(name: &str) -> Option<Person> {
    let name = CString::new(name).ok()?;
    find(&|entry, buffer, size, found| {
        // SAFETY: as in `by_uid`; `name` is NUL-terminated and outlives the call.
        unsafe { libc::getpwnam_r(name.as_ptr(), entry, buffer, size, found) }
    })
}

/// Whether this program runs as root.
pub fn is_root() -> bool {
    // SAFETY: geteuid takes nothing and can't fail.
    unsafe { libc::geteuid() == 0 }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn root_is_found_by_uid_and_by_name_and_nobody_else_by_a_made_up_one() {
        let root = Person {
            uid: 0,
            name: "root".into(),
        };
        assert_eq!(by_uid(0), Some(root.clone()));
        assert_eq!(by_name("root"), Some(root));
        assert_eq!(by_name("no-such-person-here"), None);
        assert_eq!(by_name("a\0b"), None);
    }
}
