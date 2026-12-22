//! What a hardware driver shares with dashi-hardware: the sysfs tree (real or
//! a fixture), the outcome of a request, and the polkit check.
pub mod error;
pub mod polkit;
pub mod sysfs;

pub use error::OpError;

/// The D-Bus error for an outcome.
pub fn to_fdo(error: OpError) -> zbus::fdo::Error {
    use zbus::fdo::Error;
    match error {
        OpError::NotFound(s) => Error::InvalidArgs(format!("{s} is not on this machine")),
        OpError::Invalid(s) => Error::InvalidArgs(s),
        OpError::Io(s) => Error::Failed(s),
        OpError::Unavailable(s) | OpError::NoDevice(s) => Error::NotSupported(s),
    }
}
