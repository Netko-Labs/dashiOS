//! NVIDIA's nvml.h, clock offset v1. Load the distro library only in this
//! short-lived program. No driver handle belongs to the hardware service.
use std::ffi::{CStr, CString, c_char, c_int, c_uint, c_void};
use std::ptr;

use libloading::Library;

use super::trial::{Clock, Domain, Offset};

type Handle = *mut c_void;
type Init = unsafe extern "C" fn(c_uint) -> c_int;
type Shutdown = unsafe extern "C" fn() -> c_int;
type Lookup = unsafe extern "C" fn(*const c_char, *mut Handle) -> c_int;
type Uuid = unsafe extern "C" fn(Handle, *mut c_char, c_uint) -> c_int;
type ClockCall = unsafe extern "C" fn(Handle, *mut Request) -> c_int;
const NO_ATTACH: u32 = 1 << 1;

#[repr(C)]
struct Request {
    version: c_uint,
    clock: c_uint,
    pstate: c_uint,
    offset: c_int,
    min: c_int,
    max: c_int,
}

impl Request {
    fn new(domain: Domain, offset: i32) -> Self {
        Self {
            version: (1 << 24) | size_of::<Self>() as u32,
            clock: domain as u32,
            pstate: 0,
            offset,
            min: 0,
            max: 0,
        }
    }
}

fn check(code: c_int) -> Result<(), String> {
    match code {
        0 => Ok(()),
        3 => Err("The NVIDIA driver does not support this control.".into()),
        4 => Err("The NVIDIA driver denied this request.".into()),
        _ => Err(format!("The NVIDIA driver returned error {code}.")),
    }
}

struct Nvml {
    _library: Library,
    shutdown: Shutdown,
    lookup: Lookup,
    uuid: Uuid,
    get: ClockCall,
    set: ClockCall,
}

impl Nvml {
    fn open() -> Result<Self, String> {
        let absent = "This NVIDIA driver does not have the clock controls.";
        // SAFETY: fixed system library, no user supplied search path. Each
        // symbol's function signature follows nvml.h. The library outlives
        // all copied function pointers, including Drop's shutdown.
        unsafe {
            let library = Library::new("/usr/lib64/libnvidia-ml.so.1")
                .map_err(|_| "NVIDIA's management library is unavailable.")?;
            let init = *library
                .get::<Init>(b"nvmlInitWithFlags")
                .map_err(|_| absent)?;
            let lookup = *library
                .get::<Lookup>(b"nvmlDeviceGetHandleByPciBusId_v2")
                .map_err(|_| absent)?;
            let uuid = *library
                .get::<Uuid>(b"nvmlDeviceGetUUID")
                .map_err(|_| absent)?;
            let get = *library
                .get::<ClockCall>(b"nvmlDeviceGetClockOffsets")
                .map_err(|_| absent)?;
            let set = *library
                .get::<ClockCall>(b"nvmlDeviceSetClockOffsets")
                .map_err(|_| absent)?;
            let shutdown = *library
                .get::<Shutdown>(b"nvmlShutdown")
                .map_err(|_| absent)?;
            check(init(NO_ATTACH))?;
            Ok(Self {
                _library: library,
                shutdown,
                lookup,
                uuid,
                get,
                set,
            })
        }
    }
}

impl Drop for Nvml {
    fn drop(&mut self) {
        // SAFETY: one successful init and no remaining users at this point.
        unsafe { (self.shutdown)() };
    }
}

pub(super) struct Gpu {
    api: Nvml,
    handle: Handle,
}

impl Gpu {
    pub(super) fn open(bus: &str) -> Result<Self, String> {
        let id = CString::new(bus).map_err(|_| "Invalid PCI address.")?;
        let api = Nvml::open()?;
        let mut handle = ptr::null_mut();
        // SAFETY: one NUL-terminated bus address, one writable device handle.
        check(unsafe { (api.lookup)(id.as_ptr(), &mut handle) })?;
        if handle.is_null() {
            return Err("The NVIDIA device is unavailable.".into());
        }
        Ok(Self { api, handle })
    }

    fn call(&self, operation: ClockCall, request: &mut Request) -> Result<(), String> {
        // SAFETY: a live device handle from this library and one initialized
        // nvmlClockOffset_v1_t, borrowed exclusively for the call.
        check(unsafe { operation(self.handle, request) })
    }
}

impl Clock for Gpu {
    fn id(&self) -> Result<String, String> {
        let mut bytes = [0_u8; 128];
        // SAFETY: the handle belongs to api. This is a writable buffer of
        // exactly the byte length passed to nvmlDeviceGetUUID.
        check(unsafe {
            (self.api.uuid)(
                self.handle,
                bytes.as_mut_ptr().cast(),
                bytes.len() as c_uint,
            )
        })?;
        let invalid = "The driver did not identify this card.";
        let id = CStr::from_bytes_until_nul(&bytes)
            .map_err(|_| invalid)?
            .to_str()
            .map_err(|_| invalid)?;
        if !super::gpu_id(id) {
            return Err(invalid.into());
        }
        Ok(id.to_owned())
    }

    fn get(&self, domain: Domain) -> Result<Offset, String> {
        let mut request = Request::new(domain, 0);
        self.call(self.api.get, &mut request)?;
        Ok(Offset {
            current: request.offset,
            min: request.min,
            max: request.max,
        })
    }

    fn set(&self, domain: Domain, value: i32) -> Result<(), String> {
        self.call(self.api.set, &mut Request::new(domain, value))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nvml_v1_abi_and_p0_domains() {
        assert_eq!(size_of::<Request>(), 24);
        let request = Request::new(Domain::Graphics, -15);
        assert_eq!(request.version, 0x01000018);
        assert_eq!((request.pstate, request.clock, request.offset), (0, 0, -15));
        assert_eq!(Request::new(Domain::Memory, 0).clock, 2);
    }
}
