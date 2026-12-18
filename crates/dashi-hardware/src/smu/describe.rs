//! The `CurveOptimizer()` method's JSON.

use serde_json::{Value, json};

use super::optimizer::{Capability, Unavailable};
use super::smn::PciSmn;
use crate::model::Model;
use crate::sysfs::Sysfs;

/// The `CurveOptimizer()` method's JSON (docs/hardware.md).
pub(crate) fn describe(
    sysfs: &Sysfs,
    model: Option<&Model>,
    reader: Option<&std::fs::File>,
    all_core: i32,
    per_core_values: &[i32],
) -> Value {
    let inspected = Capability::inspect(sysfs, model).and_then(|(cap, _)| {
        if !sysfs.is_fake() {
            PciSmn::reader(sysfs.root(), reader).map_err(|_| Unavailable::PciAccess)?;
        }
        Ok(cap)
    });
    match inspected {
        Ok(cap) => json!({
            "available": true,
            "reason": "",
            "range": [cap.range.0, cap.range.1],
            "perCore": cap.per_core,
            "cores": cap.cores,
            "allCore": all_core,
            "perCoreValues": per_core_values,
        }),
        Err(reason) => json!({
            "available": false,
            "reason": reason.reason(),
            "range": [0, 0],
            "perCore": false,
            "cores": 0,
            "allCore": 0,
            "perCoreValues": [],
        }),
    }
}
