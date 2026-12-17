use super::*;

const ME: u32 = 1000;

fn pins() -> (tempfile::TempDir, Pins) {
    let directory = tempfile::tempdir().unwrap();
    let pins = Pins::at(directory.path().join("pins"));
    pins.set(ME, "2468").unwrap();
    (directory, pins)
}

#[test]
fn a_pin_is_four_to_twelve_digits() {
    for good in ["0000", "123456789012"] {
        assert!(is_pin(good), "{good}");
    }
    for bad in ["", "123", "1234567890123", "12a4", "١٢٣٤", " 1234"] {
        assert!(!is_pin(bad), "{bad}");
    }
}

#[test]
fn only_the_right_pin_of_the_right_person_is_a_yes() {
    let (_directory, pins) = pins();
    assert!(pins.check(ME, "2468").unwrap());
    assert!(!pins.check(ME, "8642").unwrap());
    assert!(!pins.check(1001, "2468").unwrap());
    assert!(!pins.exists(1001));
}

#[test]
fn the_hash_is_roots_alone_and_does_not_hold_the_pin() {
    let (_directory, pins) = pins();
    let file = pins.file(ME, "");
    assert_eq!(
        fs::metadata(&file).unwrap().permissions().mode() & 0o777,
        0o600
    );
    let stored = fs::read_to_string(file).unwrap();
    assert!(stored.starts_with("$argon2id$") && !stored.contains("2468"));
}

#[test]
fn five_wrong_pins_turn_it_off_until_the_password_is_right() {
    let (_directory, pins) = pins();
    for _ in 0..TRIES {
        assert!(!pins.is_off(ME));
        assert!(!pins.check(ME, "1111").unwrap());
    }
    assert!(pins.is_off(ME));
    assert!(!pins.check(ME, "2468").unwrap(), "even the right one");
    pins.asked(ME, "7 100").unwrap();
    pins.let_in(ME, "8 200").unwrap();
    assert!(pins.is_off(ME), "someone let in without being asked");
    pins.let_in(ME, "7 100").unwrap();
    assert!(pins.check(ME, "2468").unwrap());
}

#[test]
fn a_password_checked_here_turns_it_back_on() {
    let (_directory, pins) = pins();
    for _ in 0..TRIES {
        assert!(!pins.check(ME, "1111").unwrap());
    }
    pins.password_given(ME).unwrap();
    assert!(pins.check(ME, "2468").unwrap());
}

#[test]
fn a_right_pin_forgets_the_wrong_ones_and_a_password_is_not_a_try() {
    let (_directory, pins) = pins();
    for _ in 0..3 {
        for _ in 1..TRIES {
            assert!(!pins.check(ME, "1111").unwrap());
        }
        for _ in 0..TRIES {
            assert!(!pins.check(ME, "correct horse").unwrap());
        }
        assert!(pins.check(ME, "2468").unwrap());
    }
}

#[test]
fn a_new_pin_replaces_the_old_and_a_removed_one_is_gone() {
    let (_directory, pins) = pins();
    assert!(pins.set(ME, "12").is_err());
    pins.set(ME, "13579").unwrap();
    assert!(!pins.check(ME, "2468").unwrap());
    assert!(pins.check(ME, "13579").unwrap());
    pins.clear(ME).unwrap();
    assert!(!pins.exists(ME));
    assert!(!pins.check(ME, "13579").unwrap());
    pins.clear(ME).unwrap();
}

#[test]
fn a_damaged_file_matches_nothing() {
    let (_directory, pins) = pins();
    fs::write(pins.file(ME, ""), "not a hash").unwrap();
    assert!(!pins.check(ME, "2468").unwrap());
}
