//! The two things read from a monitor's EDID: who made it (the PNP id in
//! bytes 8 and 9, named for the makers people know) and its model name
//! (the 0xFC descriptor). Its serial number (bytes 12 to 15, the 0xFF
//! descriptor) is never read.

/// Makers by their PNP id, as people call them; others keep the id.
const MAKERS: &[(&str, &str)] = &[
    ("AUS", "ASUS"),
    ("ACI", "ASUS"),
    ("DEL", "Dell"),
    ("GSM", "LG"),
    ("SAM", "Samsung"),
    ("SNY", "Sony"),
    ("ACR", "Acer"),
    ("AOC", "AOC"),
    ("BNQ", "BenQ"),
    ("HWP", "HP"),
    ("LEN", "Lenovo"),
    ("MSI", "MSI"),
    ("PHL", "Philips"),
    ("VSC", "ViewSonic"),
    ("GBT", "Gigabyte"),
    ("NEC", "NEC"),
    ("EIZ", "EIZO"),
    ("APP", "Apple"),
    ("HPN", "HP"),
];

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct Identity {
    pub(crate) make: Option<String>,
    pub(crate) model: Option<String>,
}

const HEADER: [u8; 8] = [0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00];

pub(crate) fn identity(edid: &[u8]) -> Identity {
    if edid.len() < 128 || edid[..8] != HEADER {
        return Identity::default();
    }
    let id = u16::from_be_bytes([edid[8], edid[9]]);
    let letters: String = [10u16, 5, 0]
        .iter()
        .map(|shift| char::from(b'@' + ((id >> shift) & 0x1F) as u8))
        .collect();
    let make = letters.chars().all(|c| c.is_ascii_uppercase()).then(|| {
        MAKERS
            .iter()
            .find(|(pnp, _)| *pnp == letters)
            .map_or(letters.clone(), |(_, name)| (*name).to_owned())
    });
    // Four 18-byte descriptors from byte 54; a display descriptor starts 00 00 00 tag.
    let model = (0..4).find_map(|n| {
        let d = &edid[54 + n * 18..54 + (n + 1) * 18];
        (d[..3] == [0, 0, 0] && d[3] == 0xFC).then(|| {
            let text: String = d[5..]
                .iter()
                .take_while(|b| **b != 0x0A)
                .map(|b| char::from(*b))
                .filter(|c| c.is_ascii_graphic() || *c == ' ')
                .collect();
            text.trim().to_owned()
        })
    });
    Identity {
        make,
        model: model.filter(|m| !m.is_empty()),
    }
}

/// An EDID with a maker and a model name and no serial number (fixtures, tests).
#[cfg(test)]
pub(crate) fn synthetic(pnp: &str, model: &str) -> Vec<u8> {
    let mut edid = vec![0u8; 128];
    edid[..8].copy_from_slice(&HEADER);
    let letters: Vec<u16> = pnp.bytes().map(|b| u16::from(b - b'@')).collect();
    let id = letters.iter().fold(0u16, |id, l| (id << 5) | l);
    edid[8..10].copy_from_slice(&id.to_be_bytes());
    edid[18] = 1;
    edid[19] = 4;
    let d = &mut edid[54..72];
    d[3] = 0xFC;
    for (slot, byte) in d[5..]
        .iter_mut()
        .zip(model.bytes().chain([0x0A]).chain(std::iter::repeat(b' ')))
    {
        *slot = byte;
    }
    for d in 1..4 {
        edid[54 + d * 18 + 3] = 0x10; // dummy descriptors
    }
    let sum = edid[..127].iter().fold(0u8, |s, b| s.wrapping_add(*b));
    edid[127] = 0u8.wrapping_sub(sum);
    edid
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_the_maker_and_the_model() {
        let edid = synthetic("AUS", "XG27JCEG");
        assert_eq!(
            identity(&edid),
            Identity {
                make: Some("ASUS".into()),
                model: Some("XG27JCEG".into())
            }
        );
        assert_eq!(
            identity(&synthetic("ZZZ", "X")).make.as_deref(),
            Some("ZZZ")
        );
        assert_eq!(identity(&[0; 64]), Identity::default());
    }
}
