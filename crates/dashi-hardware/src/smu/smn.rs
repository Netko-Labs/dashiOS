//! The PCI root complex's SMN index/data registers. The service has a
//! read-only handle opened by systemd. The CLI opens the same path as the
//! caller. Only an authorized apply opens the writer. Tests use SimSmu.

use std::fs::File;
use std::io;
use std::os::fd::AsRawFd;
use std::os::unix::fs::{FileExt, MetadataExt};
use std::path::Path;

mod sim;
#[cfg(test)]
mod tests;

pub(crate) use sim::SimSmu;

const REG_INDEX: u64 = 0xB8;
const REG_DATA: u64 = 0xBC;
const ROOT_CONFIG: &str = "bus/pci/devices/0000:00:00.0/config";

pub(crate) trait Smn {
    fn read(&mut self, addr: u32) -> io::Result<u32>;
    fn write(&mut self, addr: u32, data: u32) -> io::Result<()>;
}

/// Called once at service startup, before opening devices or starting any
/// threads. An optional OpenFile= keeps the service working on other boards.
pub(crate) fn service_reader() -> Option<File> {
    use std::env;
    use std::os::fd::FromRawFd;

    if env::var("LISTEN_PID").ok()?.parse::<u32>().ok()? != std::process::id()
        || env::var("LISTEN_FDS").ok()? != "1"
        || env::var("LISTEN_FDNAMES").ok()? != "smn-config"
    {
        return None;
    }
    // SAFETY: these fcntl operations take integer arguments only. Check the
    // descriptor is open read-only and prevent inheritance on exec.
    let valid = unsafe {
        let flags = libc::fcntl(3, libc::F_GETFL);
        flags >= 0
            && flags & libc::O_ACCMODE == libc::O_RDONLY
            && libc::fcntl(3, libc::F_SETFD, libc::FD_CLOEXEC) == 0
    };
    if !valid {
        return None;
    }
    // SAFETY: systemd handed this process exactly one open fd, starting at
    // 3. The service takes ownership once and checks its identity before use.
    Some(unsafe { File::from_raw_fd(3) })
}

fn read_word(file: &File, offset: u64) -> io::Result<u32> {
    let mut bytes = [0; 4];
    file.read_exact_at(&mut bytes, offset)?;
    Ok(u32::from_le_bytes(bytes))
}

// PrivateNetwork remounts sysfs. The same kernel node keeps its inode but
// gets a new st_dev. Require the same resolved root-complex path as well.
fn same_sysfs_node(source: &Path, target: &Path) -> bool {
    source.starts_with("/sys/devices")
        && source.ends_with("0000:00:00.0/config")
        && source == target
}

fn same_device(reader: &File, local: &File) -> io::Result<()> {
    let source = reader.metadata()?;
    let target = local.metadata()?;
    let node = |file: &File| std::fs::read_link(format!("/proc/self/fd/{}", file.as_raw_fd()));
    if source.ino() == target.ino()
        && (source.dev() == target.dev() || same_sysfs_node(&node(reader)?, &node(local)?))
    {
        return Ok(());
    }
    Err(io::Error::other("unexpected PCI config descriptor"))
}

pub(crate) struct PciSmn {
    reader: File,
    writer: File,
}

impl PciSmn {
    /// Linux checks the opener's credentials and otherwise returns EOF
    /// past byte 63. Read just the index, without selecting any SMN address.
    pub(crate) fn reader(root: &Path, supplied: Option<&File>) -> io::Result<File> {
        let config = File::open(root.join(ROOT_CONFIG))?;
        let reader = match supplied {
            Some(fd) => {
                same_device(fd, &config)?;
                fd.try_clone()?
            }
            None => config,
        };
        if read_word(&reader, 0)? & 0xFFFF != 0x1022 {
            return Err(io::Error::other("expected an AMD root complex"));
        }
        read_word(&reader, REG_INDEX)?;
        Ok(reader)
    }

    pub(crate) fn open(root: &Path, supplied: Option<&File>) -> io::Result<Self> {
        let reader = Self::reader(root, supplied)?;
        let writer = File::options().write(true).open(root.join(ROOT_CONFIG))?;
        same_device(&reader, &writer)?;
        Ok(Self { reader, writer })
    }

    fn select(&self, address: u32) -> io::Result<()> {
        self.writer
            .write_all_at(&address.to_le_bytes(), REG_INDEX)?;
        // Another SMN client or a blocked write can leave a different index.
        // Never continue a transaction after observing a lost selection.
        if read_word(&self.reader, REG_INDEX)? != address {
            return Err(io::Error::other("SMN register selection changed"));
        }
        Ok(())
    }
}

impl Smn for PciSmn {
    fn read(&mut self, addr: u32) -> io::Result<u32> {
        self.select(addr & !3)?;
        read_word(&self.reader, REG_DATA)
    }

    fn write(&mut self, addr: u32, data: u32) -> io::Result<()> {
        self.select(addr)?;
        self.writer.write_all_at(&data.to_le_bytes(), REG_DATA)
    }
}
