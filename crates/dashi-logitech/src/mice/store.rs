//! The saved mouse settings, by model (`046d:b034`): `mice.json` in the
//! service's state directory. Until it saves one of its own it reads the one
//! dashi-hardware left, which had the mice before, and never writes that.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::settings::MouseSettings;
use crate::sysfs::Sysfs;

const FILE: &str = "mice.json";

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct File {
    mice: BTreeMap<String, MouseSettings>,
}

pub(crate) struct Store {
    dir: PathBuf,
    /// dashi-hardware's state directory.
    before: PathBuf,
}

impl Store {
    pub(crate) fn for_sysfs(sysfs: &Sysfs) -> Self {
        let (state, hidden) = if sysfs.is_fake() {
            (sysfs.root(), ".")
        } else {
            (Path::new("/var/lib"), "")
        };
        Self {
            dir: state.join(format!("{hidden}dashi-logitech")),
            before: state.join(format!("{hidden}dashi-hardware")),
        }
    }

    pub(crate) fn load(&self) -> BTreeMap<String, MouseSettings> {
        let file: File = fs::read_to_string(self.dir.join(FILE))
            .or_else(|_| fs::read_to_string(self.before.join(FILE)))
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        file.mice
            .into_iter()
            .filter(|(key, _)| valid_key(key))
            .map(|(key, settings)| (key, settings.sanitized()))
            .collect()
    }

    pub(crate) fn save(&self, mice: &BTreeMap<String, MouseSettings>) -> std::io::Result<()> {
        fs::create_dir_all(&self.dir)?;
        let text = serde_json::to_string_pretty(&File { mice: mice.clone() }).unwrap_or_default();
        let tmp = self.dir.join("mice.json.tmp");
        fs::write(&tmp, text)?;
        fs::rename(&tmp, self.dir.join(FILE))
    }
}

/// A model's key: `046d:` and four hex digits.
pub(crate) fn valid_key(key: &str) -> bool {
    key.strip_prefix("046d:")
        .is_some_and(|id| id.len() == 4 && id.bytes().all(|b| b.is_ascii_hexdigit()))
}

pub(crate) fn key_of(model: u16) -> String {
    format!("046d:{model:04x}")
}
