//! The capabilities string a monitor sends (MCCS): `(prot(monitor)
//! type(LCD) model(XG27JCEG) cmds(01 02 03) vcp(10 12 14(05 08 0B) 60(11
//! 12 0F) …) mccs_ver(2.2))`. Only `model` and `vcp` are read: the codes
//! and, for some, the values it allows.

use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct Caps {
    pub(crate) model: Option<String>,
    /// Each VCP code offered, with the values listed for it (empty when none are).
    pub(crate) vcp: BTreeMap<u8, Vec<u16>>,
}

impl Caps {
    pub(crate) fn offers(&self, code: u8) -> bool {
        self.vcp.contains_key(&code)
    }
}

/// The text inside `name(` … `)` at the outer level, brackets balanced.
fn section<'a>(text: &'a str, name: &str) -> Option<&'a str> {
    let mut search = 0;
    while let Some(found) = text[search..].find(name) {
        let start = search + found;
        let open = start + name.len();
        let before_ok = start == 0
            || !text.as_bytes()[start - 1].is_ascii_alphanumeric()
                && text.as_bytes()[start - 1] != b'_';
        if before_ok && text[open..].starts_with('(') {
            let mut depth = 0usize;
            for (index, ch) in text[open..].char_indices() {
                match ch {
                    '(' => depth += 1,
                    ')' => {
                        depth -= 1;
                        if depth == 0 {
                            return Some(&text[open + 1..open + index]);
                        }
                    }
                    _ => {}
                }
            }
            return None;
        }
        search = open;
    }
    None
}

/// Hex numbers in a run of text: tokens split on spaces; a code list run
/// together (`021012`) splits in twos.
fn numbers(run: &str, width: usize) -> Vec<u16> {
    let mut out = Vec::new();
    for token in run.split_whitespace() {
        if !token.bytes().all(|b| b.is_ascii_hexdigit()) {
            continue;
        }
        if token.len() <= width {
            if let Ok(value) = u16::from_str_radix(token, 16) {
                out.push(value);
            }
        } else if token.len() % 2 == 0 {
            for pair in token.as_bytes().chunks(2) {
                let pair = std::str::from_utf8(pair).unwrap_or("");
                if let Ok(value) = u16::from_str_radix(pair, 16) {
                    out.push(value);
                }
            }
        }
    }
    out
}

fn parse_vcp(body: &str) -> BTreeMap<u8, Vec<u16>> {
    let mut vcp = BTreeMap::new();
    let mut last: Option<u8> = None;
    let mut rest = body;
    while !rest.is_empty() {
        let next = rest.find('(').unwrap_or(rest.len());
        for code in numbers(&rest[..next], 2) {
            if let Ok(code) = u8::try_from(code) {
                vcp.insert(code, Vec::new());
                last = Some(code);
            }
        }
        if next == rest.len() {
            break;
        }
        let Some(close) = rest[next..].find(')') else {
            break;
        };
        let values = numbers(&rest[next + 1..next + close], 4);
        if let Some(code) = last {
            vcp.insert(code, values);
        }
        rest = &rest[next + close + 1..];
    }
    vcp
}

pub(crate) fn parse(text: &str) -> Caps {
    Caps {
        model: section(text, "model")
            .map(|m| m.trim().to_owned())
            .filter(|m| !m.is_empty()),
        vcp: section(text, "vcp").map(parse_vcp).unwrap_or_default(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const XG27JCEG: &str = "(prot(monitor)type(LCD)model(XG27JCEG)cmds(01 02 03 07 0C E3 F3)vcp(04 08 0B 0C 10 12 14(03 04 05 06 07 08 09 0B) 16 18 1A 59 5A 5B 5C 5D 5E 5F(01) 60(11 12 0F 1A) 61(01 02) 62 72(5000 6400 7800 8C00 A000) 87 8A CC(01 02 03 04 05 06 07 08 09 0A 0C 0D 11 12 14 1A 1E 1F 23 24 25 26 27) D1(00 01 02 03) D6(01 05) DC(0000 0100 0200 02 03 04 05 06 07 08 09) E0 E1(00 01) FF)mswhql(1)asset_eep(40)mccs_ver(2.5))";

    #[test]
    fn reads_the_recorded_monitor() {
        let caps = parse(XG27JCEG);
        assert_eq!(caps.model.as_deref(), Some("XG27JCEG"));
        assert!(caps.offers(0x10) && caps.offers(0x62) && caps.offers(0xFF));
        assert!(!caps.offers(0x8D));
        assert_eq!(caps.vcp[&0x60], vec![0x11, 0x12, 0x0F, 0x1A]);
        assert_eq!(caps.vcp[&0x14].len(), 8);
        assert_eq!(
            caps.vcp[&0x72],
            vec![0x5000, 0x6400, 0x7800, 0x8C00, 0xA000]
        );
        assert_eq!(caps.vcp[&0xDC][..4], [0x0000, 0x0100, 0x0200, 0x02]);
        assert_eq!(caps.vcp[&0x10], Vec::<u16>::new());
    }

    #[test]
    fn reads_codes_run_together_and_ignores_cmds() {
        let caps = parse("(cmds(01 0C)vcp(021012 60(0f 11))model(X))");
        assert_eq!(
            caps.vcp.keys().copied().collect::<Vec<_>>(),
            vec![0x02, 0x10, 0x12, 0x60]
        );
        assert_eq!(caps.vcp[&0x60], vec![0x0F, 0x11]);
        assert!(!caps.offers(0x01));
    }
}
