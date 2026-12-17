//! Automatic sign-in: greetd's `[initial_session]`, the session it starts by
//! itself once after the computer does. Logging out comes to the login
//! screen, and so does a session that fails.

use std::{
    fs::{self, File},
    io::{self, Write},
    path::Path,
};

use toml_edit::{DocumentMut, Item, Table, value};

pub const CONFIG: &str = "/etc/greetd/config.toml";
const TABLE: &str = "initial_session";
/// What the login screen starts for Dashi's session (packages/greeter/src/sessions.ts, `commandFor`).
const COMMAND: &str = "env XDG_SESSION_TYPE=wayland XDG_SESSION_DESKTOP=Dashi XDG_CURRENT_DESKTOP=Dashi /usr/bin/dashi-session";

fn parse(config: &str) -> Result<DocumentMut, String> {
    config
        .parse()
        .map_err(|error| format!("greetd's settings can't be read: {error}"))
}

/// Who signs in by themselves.
pub fn who(config: &str) -> Result<Option<String>, String> {
    Ok(parse(config)?
        .get(TABLE)
        .and_then(|table| table.get("user"))
        .and_then(Item::as_str)
        .map(str::to_owned))
}

/// The settings with `user` signing in by themselves, or nobody; the rest as it was.
pub fn with(config: &str, user: Option<&str>) -> Result<String, String> {
    let mut document = parse(config)?;
    if !document.contains_table("default_session") {
        // Logging out would come to nothing.
        return Err("greetd has no login screen set".into());
    }
    document.remove(TABLE);
    if let Some(user) = user {
        let mut table = Table::new();
        table.insert("command", value(COMMAND));
        table.insert("user", value(user));
        table.decor_mut().set_prefix("\n");
        document.insert(TABLE, Item::Table(table));
    }
    Ok(document.to_string())
}

/// Writes `user` (or nobody) into greetd's settings, whole or not at all.
pub fn write(path: &Path, user: Option<&str>) -> io::Result<()> {
    let config = fs::read_to_string(path)?;
    let next = with(&config, user).map_err(io::Error::other)?;
    let draft = path.with_extension("toml.dashi-new");
    let mut file = File::create(&draft)?;
    file.set_permissions(fs::metadata(path)?.permissions())?;
    file.write_all(next.as_bytes())?;
    file.sync_all()?;
    fs::rename(draft, path)
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    const DASHI: &str = include_str!("../../../spin/dashi-greeter/etc/greetd/config.toml");

    #[test]
    fn someone_signs_in_by_themselves_until_nobody_does_and_the_rest_stays() {
        assert_eq!(who(DASHI), Ok(None));
        let on = with(DASHI, Some("ada")).unwrap();
        assert!(on.starts_with(DASHI));
        assert_eq!(who(&on), Ok(Some("ada".into())));
        let other = with(&on, Some("grace")).unwrap();
        assert_eq!(who(&other), Ok(Some("grace".into())));
        assert_eq!(other.matches("[initial_session]").count(), 1);
        assert_eq!(with(&other, None).unwrap(), DASHI);
    }

    #[test]
    fn a_name_stays_a_name() {
        let on = with(DASHI, Some("a\"\ncommand = \"sh")).unwrap();
        assert_eq!(who(&on), Ok(Some("a\"\ncommand = \"sh".into())));
        assert!(on.contains("dashi-session"));
    }

    #[test]
    fn settings_without_a_login_screen_or_that_do_not_parse_are_left_alone() {
        assert!(with("[terminal]\nvt = 1\n", Some("ada")).is_err());
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("config.toml");
        fs::write(&path, "not [ toml").unwrap();
        assert!(write(&path, Some("ada")).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), "not [ toml");
    }

    #[test]
    fn the_file_keeps_its_permissions() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("config.toml");
        fs::write(&path, DASHI).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o640)).unwrap();
        write(&path, Some("ada")).unwrap();
        assert_eq!(
            fs::metadata(&path).unwrap().permissions().mode() & 0o777,
            0o640
        );
        assert_eq!(fs::read_dir(directory.path()).unwrap().count(), 1);
    }
}
