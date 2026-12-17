//! Which monitors to ask: each connected external connector in
//! `/sys/class/drm` (never the built-in panel: eDP, LVDS, DSI), its EDID,
//! and the i2c buses that belong to it, its DP AUX bus (`card1-DP-2/i2c-15`)
//! first and its `ddc` link after. Which one answers is found by asking.

use std::fs;

use crate::sysfs::Sysfs;

/// Connector kinds that are the built-in panel.
const BUILT_IN: [&str; 3] = ["eDP", "LVDS", "DSI"];

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Connector {
    /// `card1`.
    pub(crate) card: String,
    /// `DP-2`, as the compositor names the output.
    pub(crate) name: String,
    /// i2c bus numbers to ask, in order.
    pub(crate) buses: Vec<u32>,
    pub(crate) edid: Vec<u8>,
}

fn bus_number(name: &str) -> Option<u32> {
    let digits = name.strip_prefix("i2c-")?;
    (!digits.is_empty() && digits.bytes().all(|b| b.is_ascii_digit()))
        .then(|| digits.parse().ok())
        .flatten()
}

/// `card1-DP-2` → (`card1`, `DP-2`).
fn split_entry(entry: &str) -> Option<(&str, &str)> {
    let (card, name) = entry.split_once('-')?;
    let n = card.strip_prefix("card")?;
    (!n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) && !name.is_empty())
        .then_some((card, name))
}

pub(crate) fn is_built_in(name: &str) -> bool {
    BUILT_IN.iter().any(|kind| {
        name.strip_prefix(kind)
            .is_some_and(|rest| rest.starts_with('-'))
    })
}

pub(crate) fn connected(sysfs: &Sysfs) -> Vec<Connector> {
    let mut found = Vec::new();
    for entry in sysfs.list("class/drm") {
        let Some((card, name)) = split_entry(&entry) else {
            continue;
        };
        if is_built_in(name)
            || sysfs.read(&format!("class/drm/{entry}/status")).as_deref() != Some("connected")
        {
            continue;
        }
        let mut buses: Vec<u32> = sysfs
            .list(&format!("class/drm/{entry}"))
            .iter()
            .filter_map(|child| bus_number(child))
            .collect();
        let link = fs::read_link(sysfs.path(&format!("class/drm/{entry}/ddc"))).ok();
        if let Some(n) = link
            .as_deref()
            .and_then(|target| target.file_name())
            .and_then(|name| name.to_str())
            .and_then(bus_number)
            .filter(|n| !buses.contains(n))
        {
            buses.push(n);
        }
        found.push(Connector {
            card: card.to_owned(),
            name: name.to_owned(),
            buses,
            edid: sysfs
                .read_bytes(&format!("class/drm/{entry}/edid"))
                .unwrap_or_default(),
        });
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sysfs::testing::TempTree;

    #[test]
    fn finds_external_connectors_and_their_buses_never_the_panel() {
        let tree = TempTree::empty();
        tree.file("class/drm/card1-eDP-1/status", "connected");
        tree.file("class/drm/card1-eDP-1/i2c-3/name", "aux");
        tree.file("class/drm/card1-DP-2/status", "connected");
        tree.file("class/drm/card1-DP-2/i2c-15/name", "aux");
        tree.file("class/drm/card1-DP-1/status", "disconnected");
        tree.file("class/drm/card1-DP-1/i2c-14/name", "aux");
        tree.file("class/drm/version", "1");
        tree.file("devices/i2c-6/name", "ddc");
        std::os::unix::fs::symlink(
            tree.path.join("devices/i2c-6"),
            tree.path.join("class/drm/card1-DP-2/ddc"),
        )
        .expect("test: the link can be made");
        let found = connected(&Sysfs::fake(&tree.path));
        assert_eq!(found.len(), 1);
        assert_eq!(
            (found[0].card.as_str(), found[0].name.as_str()),
            ("card1", "DP-2")
        );
        assert_eq!(found[0].buses, vec![15, 6]);
        assert!(
            is_built_in("eDP-1")
                && is_built_in("LVDS-1")
                && !is_built_in("DP-1")
                && !is_built_in("eDPX")
        );
    }
}
