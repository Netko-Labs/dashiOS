//! Manual P0 clock trials. The Settings pane reads as the desktop user,
//! then runs just one change through pkexec. No daemon gains GPU access.
mod nvml;
mod trial;

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::os::fd::AsRawFd;
use std::os::unix::fs::{FileTypeExt, OpenOptionsExt};
use std::path::Path;
use std::process::ExitCode;

use trial::{Change, Domain};

fn gpu_id(id: &str) -> bool {
    let Some(uuid) = id.strip_prefix("GPU-") else {
        return false;
    };
    uuid.len() == 36
        && uuid.bytes().enumerate().all(|(i, b)| match i {
            8 | 13 | 18 | 23 => b == b'-',
            _ => b.is_ascii_hexdigit(),
        })
}

fn number(value: &str) -> Result<i32, String> {
    value
        .parse::<i32>()
        .ok()
        .filter(|n| (-10_000..=10_000).contains(n))
        .ok_or_else(|| "Invalid clock offset.".into())
}

fn parse(args: &[String]) -> Result<(&str, Option<Change>), String> {
    let (card, change) = match args {
        [cmd, card] if cmd == "inspect" => (card, None),
        [cmd, card, id, clock, from, to] if cmd == "try" && gpu_id(id) => {
            let domain = match clock.as_str() {
                "graphics" => Domain::Graphics,
                "memory" => Domain::Memory,
                _ => return Err("Unknown clock.".into()),
            };
            (
                card,
                Some(Change {
                    id: id.clone(),
                    domain,
                    before: number(from)?,
                    after: number(to)?,
                }),
            )
        }
        _ => {
            return Err(
                "Expected inspect CARD or try CARD GPU-UUID graphics|memory FROM TO.".into(),
            );
        }
    };
    if !card.strip_prefix("card").is_some_and(|index| {
        (1..=3).contains(&index.len()) && index.bytes().all(|b| b.is_ascii_digit())
    }) {
        return Err("Invalid card name.".into());
    }
    Ok((card, change))
}

fn awake_device(root: &Path, card: &str) -> Result<String, String> {
    let path = root.join(card).join("device");
    let missing = "This card is unavailable or does not use the NVIDIA driver.";
    let driver = fs::read_link(path.join("driver")).map_err(|_| missing)?;
    if !driver.ends_with("nvidia")
        || fs::read_to_string(path.join("vendor"))
            .map_err(|_| missing)?
            .trim()
            != "0x10de"
    {
        return Err(missing.into());
    }
    if fs::read_to_string(path.join("power/runtime_status"))
        .map_err(|_| missing)?
        .trim()
        != "active"
    {
        return Err("The graphics card is asleep. Check again when it is in use.".into());
    }
    let device = fs::canonicalize(&path).map_err(|_| missing)?;
    let bus = device.file_name().and_then(|s| s.to_str()).ok_or(missing)?;
    if bus.len() != 12
        || !bus.bytes().enumerate().all(|(i, b)| match i {
            4 | 7 => b == b':',
            10 => b == b'.',
            11 => (b'0'..=b'7').contains(&b),
            _ => b.is_ascii_hexdigit(),
        })
    {
        return Err(missing.into());
    }
    Ok(bus.to_owned())
}

fn exclusive() -> Result<File, String> {
    // SAFETY: geteuid takes no arguments or pointers.
    if unsafe { libc::geteuid() } != 0 {
        return Err("Changing clocks requires administrator approval.".into());
    }
    let file = OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW)
        .open("/run/dashi-gpu-clocks.lock")
        .map_err(|e| e.to_string())?;
    // SAFETY: file owns this descriptor until after the trial.
    if unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } != 0 {
        return Err("Finish the current clock trial first.".into());
    }
    Ok(file)
}

fn guard_trial() -> Result<(), String> {
    // Use Settings' pipes only. Neither an unread notification nor a
    // competing reader can block the helper and defeat its deadline.
    for fd in [libc::STDIN_FILENO, libc::STDOUT_FILENO] {
        let kind = fs::metadata(format!("/proc/self/fd/{fd}"))
            .map_err(|e| e.to_string())?
            .file_type();
        if !kind.is_fifo() && !kind.is_socket() {
            return Err("Start clock trials from Graphics settings.".into());
        }
        // SAFETY: these commands take a live descriptor and integer flags.
        unsafe {
            let flags = libc::fcntl(fd, libc::F_GETFL);
            if flags < 0 || libc::fcntl(fd, libc::F_SETFL, flags | libc::O_NONBLOCK) < 0 {
                return Err("Could not prepare the trial pipes.".into());
            }
        }
    }
    // Hangup or termination should restore a pending trial before exit.
    // SAFETY: each signal handler only sets an atomic flag. The three
    // constants name catchable signals. No allocation or I/O in the handler.
    unsafe {
        for signal in [libc::SIGHUP, libc::SIGTERM, libc::SIGINT] {
            if libc::signal(signal, interrupted as *const () as libc::sighandler_t) == libc::SIG_ERR
            {
                return Err("Could not prepare a clock trial.".into());
            }
        }
    }
    Ok(())
}

fn has_client(fd: libc::c_int) -> bool {
    let mut poll = libc::pollfd {
        fd,
        events: libc::POLLIN,
        revents: 0,
    };
    // A close or any queued answer before the trial (for example while
    // polkit was waiting) cancels without a write.
    // SAFETY: one live pollfd, borrowed only for this nonblocking poll.
    unsafe { libc::poll(&mut poll, 1, 0) == 0 }
}

static STOP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

extern "C" fn interrupted(_: libc::c_int) {
    STOP.store(true, std::sync::atomic::Ordering::Relaxed);
}

/// One byte is enough. A lost client, an incomplete answer or a timeout is
/// a rejection. No read_line after poll that could wait on a partial line.
fn keep(fd: libc::c_int, millis: i32) -> bool {
    let mut poll = libc::pollfd {
        fd,
        events: libc::POLLIN,
        revents: 0,
    };
    let mut byte = 0u8;
    // SAFETY: one live pollfd and one writable byte, no retained pointers.
    unsafe {
        !STOP.load(std::sync::atomic::Ordering::Relaxed)
            && libc::poll(&mut poll, 1, millis) == 1
            && poll.revents & libc::POLLIN != 0
            && libc::read(fd, (&raw mut byte).cast(), 1) == 1
            && byte == b'k'
            && !STOP.load(std::sync::atomic::Ordering::Relaxed)
    }
}

fn confirm() -> bool {
    let mut out = io::stdout().lock();
    writeln!(out, "trial").is_ok() && out.flush().is_ok() && keep(libc::STDIN_FILENO, 30_000)
}

fn run() -> Result<(), String> {
    let args = std::env::args().skip(1).collect::<Vec<_>>();
    let (card, change) = parse(&args)?;
    let _guard = change.as_ref().map(|_| exclusive()).transpose()?;
    let bus = awake_device(Path::new("/sys/class/drm"), card)?;
    let gpu = nvml::Gpu::open(&bus)?;
    if let Some(change) = change {
        guard_trial()?;
        if !has_client(libc::STDIN_FILENO) {
            return Err("The clock trial was cancelled.".into());
        }
        let kept = trial::attempt(&gpu, &change, confirm)?;
        println!("{}", if kept { "kept" } else { "restored" });
    } else {
        let report = trial::inspect(&gpu)?;
        println!(
            "{}",
            serde_json::to_string(&report).map_err(|e| e.to_string())?
        );
    }
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests;
