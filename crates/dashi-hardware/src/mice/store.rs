//! The saved mouse settings, by model (`046d:b034`): `mice.json` in the
//! helper's state directory, beside `state.json`.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use super::settings::MouseSettings;
use crate::state::State;
use crate::sysfs::Sysfs;

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct File {
    mice: BTreeMap<String, MouseSettings>,
}

pub(crate) struct Store {
    dir: PathBuf,
}

impl Store {
    pub(crate) fn for_sysfs(sysfs: &Sysfs) -> Self {
        Self {
            dir: State::for_sysfs(sysfs).dir().to_path_buf(),
        }
    }

    fn path(&self) -> PathBuf {
        self.dir.join("mice.json")
    }

    pub(crate) fn load(&self) -> BTreeMap<String, MouseSettings> {
        let file: File = fs::read_to_string(self.path())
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
        fs::rename(&tmp, self.path())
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
