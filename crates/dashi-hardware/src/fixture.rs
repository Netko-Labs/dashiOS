//! The captured machines the tests answer from.

use std::path::Path;

use crate::sysfs::testing::TempTree;

/// A writable copy of `data/fixtures/<name>`.
pub(crate) fn fixture(name: &str) -> TempTree {
    let captured = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/fixtures");
    TempTree::copy_of(captured.join(name))
}
