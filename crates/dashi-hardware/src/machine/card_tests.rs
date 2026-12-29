//! The graphics card switch on the captured G14 (data/fixtures/ga403wr), its
//! card's HDMI audio, device nodes and a fake `/proc` added to the tree.

use std::os::unix::fs::symlink;

use serde_json::json;

use super::Machine;
use super::card;
use super::card_switch::Outcome;
use crate::fixture::fixture;
use crate::knobs::Value;
use crate::sysfs::Sysfs;
use crate::sysfs::testing::TempTree;

const ATTRS: &str = "class/firmware-attributes/asus-armoury/attributes";
const GPU: &str = "bus/pci/devices/0000:64:00.0";
const AUDIO: &str = "bus/pci/devices/0000:64:00.1";

/// The G14 with its card on the bus: the GPU (card1, renderD129) and its
/// HDMI audio (sound card 1), each with a `remove` file.
fn g14() -> TempTree {
    let tree = fixture("ga403wr");
    tree.file(&format!("{GPU}/remove"), "");
    tree.file(&format!("{GPU}/drm/card1/dev"), "226:1");
    tree.file(&format!("{GPU}/drm/renderD129/dev"), "226:129");
    tree.file(&format!("{AUDIO}/class"), "0x040300");
    tree.file(&format!("{AUDIO}/vendor"), "0x10de");
    tree.file(&format!("{AUDIO}/remove"), "");
    tree.file(&format!("{AUDIO}/sound/card1/id"), "NVidia");
    tree.file(&format!("{AUDIO}/sound/card1/controlC1/dev"), "116:7");
    tree.file(&format!("{AUDIO}/sound/card1/pcmC1D3p/dev"), "116:8");
    tree
}

fn open(tree: &TempTree) -> Machine {
    let models = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/models");
    Machine::open(Sysfs::fake(&tree.path), &models)
}

/// A process `pid` called `name` with `path` open.
fn holder(tree: &TempTree, pid: u32, name: &str, path: &str) {
    tree.file(&format!(".proc/{pid}/comm"), name);
    let fds = tree.path.join(format!(".proc/{pid}/fd"));
    std::fs::create_dir_all(&fds).expect("test: the fd directory can be made");
    symlink(path, fds.join("7")).expect("test: the fd link can be made");
}

fn firmware(tree: &TempTree) -> String {
    tree.read(&format!("{ATTRS}/dgpu_disable/current_value"))
}

#[test]
fn a_set_waits_for_shutdown_and_says_a_restart_is_needed() {
    let tree = g14();
    let machine = open(&tree);
    assert_eq!(
        machine.set("dgpu-disable", Value::Bool(true)).ok(),
        Some(Value::Bool(true))
    );
    assert_eq!(firmware(&tree), "0", "the firmware isn't written");
    assert_eq!(
        machine.describe()["knobs"]["dgpu-disable"],
        json!({"value": true, "pendingReboot": true})
    );
    // Back to what the firmware has: nothing waits.
    machine.set("dgpu-disable", Value::Bool(false)).unwrap();
    assert_eq!(
        machine.describe()["knobs"]["dgpu-disable"],
        json!({"value": false, "pendingReboot": false})
    );
    assert_eq!(machine.apply_card_switch(), Outcome::Nothing);
}

#[test]
fn the_card_cant_be_switched_off_while_it_drives_the_screen() {
    let tree = g14();
    tree.file(&format!("{ATTRS}/gpu_mux_mode/current_value"), "0");
    assert!(open(&tree).set("dgpu-disable", Value::Bool(true)).is_err());
}

#[test]
fn the_audio_goes_first_and_the_gpu_last() {
    let tree = g14();
    let found = card::find(&Sysfs::fake(&tree.path)).unwrap().unwrap();
    assert_eq!(found.functions, ["0000:64:00.1", "0000:64:00.0"]);
}

#[test]
fn at_shutdown_the_card_is_removed_then_switched_off() {
    let tree = g14();
    let machine = open(&tree);
    machine.set("dgpu-disable", Value::Bool(true)).unwrap();
    assert_eq!(machine.apply_card_switch(), Outcome::Applied(true));
    assert_eq!(tree.read(&format!("{AUDIO}/remove")), "1");
    assert_eq!(tree.read(&format!("{GPU}/remove")), "1");
    assert_eq!(firmware(&tree), "1");
    assert_eq!(
        machine.describe()["knobs"]["dgpu-disable"],
        json!({"value": true, "pendingReboot": false})
    );
}

#[test]
fn nothing_is_done_while_anything_holds_the_card() {
    let held = [
        ("/dev/nvidia0", "steam"),
        ("/dev/nvidia-uvm", "ollama"),
        ("/dev/dri/renderD129", "blender"),
        ("/dev/snd/pcmC1D3p", "pipewire"),
    ];
    for (path, name) in held {
        let tree = g14();
        holder(&tree, 4242, name, path);
        let machine = open(&tree);
        machine.set("dgpu-disable", Value::Bool(true)).unwrap();
        assert_eq!(
            machine.apply_card_switch(),
            Outcome::Held(vec![name.to_owned()]),
            "{path}"
        );
        assert_eq!(
            tree.read(&format!("{GPU}/remove")),
            "",
            "{path}: nothing removed"
        );
        assert_eq!(firmware(&tree), "0", "{path}: the firmware isn't written");
        let knob = &machine.describe()["knobs"]["dgpu-disable"];
        assert_eq!(knob["pendingReboot"], json!(true), "{path}");
        assert_eq!(knob["heldBy"], json!([name]), "{path}");
    }
}

#[test]
fn a_mapping_holds_the_card_and_the_built_in_gpu_doesnt() {
    let tree = g14();
    tree.file(".proc/77/comm", "game");
    tree.file(
        ".proc/77/maps",
        "7f00-7f10 rw-s 00000000 00:05 1234 /dev/dri/renderD129",
    );
    holder(&tree, 78, "dashi-comp", "/dev/dri/renderD128");
    let machine = open(&tree);
    machine.set("dgpu-disable", Value::Bool(true)).unwrap();
    assert_eq!(
        machine.apply_card_switch(),
        Outcome::Held(vec!["game".to_owned()])
    );
}

#[test]
fn switching_the_card_on_removes_nothing() {
    let tree = g14();
    tree.file(&format!("{ATTRS}/dgpu_disable/current_value"), "1");
    holder(&tree, 4242, "steam", "/dev/nvidia0");
    let machine = open(&tree);
    machine.set("dgpu-disable", Value::Bool(false)).unwrap();
    assert_eq!(machine.apply_card_switch(), Outcome::Applied(false));
    assert_eq!(tree.read(&format!("{GPU}/remove")), "");
    assert_eq!(firmware(&tree), "0");
}

#[test]
fn two_cards_or_the_mux_at_shutdown_drop_the_change() {
    // Two cards: which one the firmware means can't be told.
    let tree = g14();
    tree.file("bus/pci/devices/0000:01:00.0/class", "0x030200");
    tree.file("bus/pci/devices/0000:01:00.0/vendor", "0x10de");
    let machine = open(&tree);
    machine.set("dgpu-disable", Value::Bool(true)).unwrap();
    assert!(matches!(machine.apply_card_switch(), Outcome::Dropped(_)));
    assert_eq!(
        machine.describe()["knobs"]["dgpu-disable"]["pendingReboot"],
        json!(false)
    );

    // The MUX gave the screen to the card after the change was asked for.
    let tree = g14();
    let machine = open(&tree);
    machine.set("dgpu-disable", Value::Bool(true)).unwrap();
    tree.file(&format!("{ATTRS}/gpu_mux_mode/current_value"), "0");
    assert!(matches!(machine.apply_card_switch(), Outcome::Dropped(_)));
    assert_eq!(tree.read(&format!("{GPU}/remove")), "");
    assert_eq!(firmware(&tree), "0");
}
