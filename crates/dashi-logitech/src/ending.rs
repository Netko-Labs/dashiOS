//! The signals that end the service. Left alone they end the process at
//! once, with a mouse's buttons still diverted to nobody; here they are held
//! back and waited for, so the service gives the buttons back first.

use std::io;
use std::mem::MaybeUninit;

pub(crate) struct Ending(libc::sigset_t);

impl Ending {
    /// Hold back SIGTERM (systemd) and SIGINT (a terminal). Call it before
    /// any other thread starts: a thread inherits the mask it is started under.
    pub(crate) fn hold() -> io::Result<Self> {
        let mut set = MaybeUninit::<libc::sigset_t>::uninit();
        // SAFETY: sigemptyset fills the whole set before anything reads it,
        // the two signals exist, and a null old mask means "don't tell me".
        let (error, set) = unsafe {
            libc::sigemptyset(set.as_mut_ptr());
            libc::sigaddset(set.as_mut_ptr(), libc::SIGTERM);
            libc::sigaddset(set.as_mut_ptr(), libc::SIGINT);
            let error = libc::pthread_sigmask(libc::SIG_BLOCK, set.as_ptr(), std::ptr::null_mut());
            (error, set.assume_init())
        };
        if error == 0 {
            Ok(Self(set))
        } else {
            Err(io::Error::from_raw_os_error(error))
        }
    }

    /// Wait for one of them.
    pub(crate) fn wait(&self) {
        let mut signal = 0;
        // SAFETY: the set is one `hold` filled and blocked, and `signal`
        // outlives the call. It fails only for a set with no valid signal.
        unsafe { libc::sigwait(&self.0, &mut signal) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sigterm_is_waited_for_instead_of_ending_the_process() {
        // The mask is this test's thread's alone, and raise() is to it alone.
        let ending = Ending::hold().unwrap();
        // SAFETY: raise only sends this thread a signal it holds back.
        assert_eq!(unsafe { libc::raise(libc::SIGTERM) }, 0);
        ending.wait();
    }
}
