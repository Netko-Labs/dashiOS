//! Tests for table.rs.

use std::collections::{BTreeMap, BTreeSet};

use super::*;

/// docs/compositor-ipc.md's request tables: method → the "Who" column.
fn documented() -> BTreeMap<String, String> {
    let doc = include_str!("../../../../docs/compositor-ipc.md");
    let requests = doc
        .split("\n## Requests\n")
        .nth(1)
        .and_then(|rest| rest.split("\n## ").next())
        .expect("docs/compositor-ipc.md has a Requests section");
    let mut methods = BTreeMap::new();
    for line in requests.lines() {
        let cells: Vec<&str> = line.split(" | ").map(str::trim).collect();
        let Some(name) = cells
            .first()
            .and_then(|c| c.strip_prefix("| `"))
            .and_then(|c| c.strip_suffix('`'))
        else {
            continue;
        };
        let who = cells.get(1).copied().unwrap_or_default().to_owned();
        assert!(
            methods.insert(name.to_owned(), who).is_none(),
            "{name} is documented twice"
        );
    }
    methods
}

#[test]
fn every_method_is_named_once() {
    let mut seen = BTreeSet::new();
    for method in METHODS {
        assert!(
            seen.insert(method.name),
            "{} is in the table twice",
            method.name
        );
    }
    assert!(find("subscribe").is_some());
    assert!(find("frobnicate").is_none());
}

#[test]
fn the_table_and_the_doc_agree() {
    let documented = documented();
    for method in METHODS {
        let who = documented
            .get(method.name)
            .unwrap_or_else(|| panic!("{} is not in docs/compositor-ipc.md", method.name));
        assert_eq!(
            who,
            method.who.word(),
            "docs/compositor-ipc.md says {who} for {}, the table {}",
            method.name,
            method.who.word()
        );
    }
    for name in documented.keys() {
        assert!(
            find(name).is_some(),
            "{name} is documented but not in the table"
        );
    }
}

#[test]
fn privileged_methods_are_the_shells() {
    // What the rulebook says no one else may decide or see.
    for name in [
        "subscribe",
        "keymap",
        "held-keys",
        "send-keys",
        "type-text",
        "agent-input",
        "capture",
        "freeze",
        "thaw",
        "frozen-pixels",
        "capture-mask",
        "input-origin",
        "screencopy-clients",
        "glass-clients",
        "applet-clients",
        "ipc-clients",
        "snippets",
        "snippet-erase",
        "gamma",
    ] {
        assert_eq!(find(name).map(|m| m.who), Some(Who::Shell), "{name}");
    }
}
