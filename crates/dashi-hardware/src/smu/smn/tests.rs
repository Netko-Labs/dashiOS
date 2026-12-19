//! The real backend's file operations, against ordinary temporary files.

use super::*;
use crate::sysfs::testing::TempTree;

fn config(tree: &TempTree, size: usize) -> File {
    tree.file(ROOT_CONFIG, "");
    let path = tree.path.join(ROOT_CONFIG);
    let mut bytes = vec![0; size];
    bytes[..4].copy_from_slice(&0x1507_1022u32.to_le_bytes());
    std::fs::write(&path, bytes).unwrap();
    File::open(path).unwrap()
}

#[test]
fn private_sysfs_mounts_must_agree_on_the_physical_root_path() {
    let root = Path::new("/sys/devices/pci0000:00/0000:00:00.0/config");
    let other = Path::new("/sys/devices/pci0000:00/0000:00:01.0/config");
    let copy = Path::new("/tmp/0000:00:00.0/config");
    assert!(same_sysfs_node(root, root));
    assert!(!same_sysfs_node(root, other));
    assert!(!same_sysfs_node(other, other));
    assert!(!same_sysfs_node(copy, copy));
}

#[test]
fn a_restricted_config_cannot_reach_the_mailbox() {
    let tree = TempTree::empty();
    let file = config(&tree, 64);
    let error = PciSmn::reader(&tree.path, Some(&file)).unwrap_err();
    assert_eq!(error.kind(), io::ErrorKind::UnexpectedEof);
    assert!(PciSmn::open(&tree.path, None).is_err());
    assert_eq!(file.metadata().unwrap().len(), 64);
}

#[test]
fn refuse_an_unrelated_file_or_a_different_vendor() {
    let tree = TempTree::empty();
    let other = TempTree::empty();
    let reader = config(&tree, 256);
    let unrelated = config(&other, 256);
    assert!(PciSmn::open(&tree.path, Some(&unrelated)).is_err());
    std::fs::write(tree.path.join(ROOT_CONFIG), [0; 256]).unwrap();
    assert!(PciSmn::open(&tree.path, Some(&reader)).is_err());
}

#[test]
fn access_checks_never_write_and_a_shared_reader_keeps_its_position() {
    use std::io::Seek;
    let tree = TempTree::empty();
    let mut reader = config(&tree, 256);
    let path = tree.path.join(ROOT_CONFIG);
    let before = std::fs::read(&path).unwrap();
    let mut smn = PciSmn::open(&tree.path, Some(&reader)).unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), before);
    smn.write(0x3B1_0998, 0x47).unwrap();
    assert_eq!(read_word(&reader, REG_INDEX).unwrap(), 0x3B1_0998);
    assert_eq!(smn.read(0x3B1_0998).unwrap(), 0x47);
    assert_eq!(reader.stream_position().unwrap(), 0);
}
