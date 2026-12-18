//! The precision the compositor's own fragment shaders compute at, checked in each one's tests.
//!
//! They work in the frame's pixels: a maximized window's sidebar is a pane some 1,750 pixels tall
//! at 1.75, and the grain's hash takes them to the tens of thousands. `mediump` can't hold that:
//! radeonsi runs it as 16-bit floats (the largest 65,504, three significant digits), so on the
//! laptop's Radeon the hash overflowed below a diagonal across a tall pane (12.99 x + 78.23 y =
//! 65,504), the pixel went NaN and drew black, and the grain went flat everywhere (decisions.md
//! D1330). virgl and llvmpipe run `mediump` at 32 bits, so the VM never showed it. Every shader
//! declares its floats as below: `highp` wherever the GPU has it (every desktop GPU does), and
//! `mediump` only where nothing else exists.

/// The default float precision each fragment shader declares, word for word.
pub(crate) const FULL_PRECISION: &str = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";

/// Whether `shader` declares its floats as FULL_PRECISION does, and no other way.
pub(crate) fn at_full_precision(shader: &str) -> bool {
    let declarations = shader
        .lines()
        .filter(|line| line.trim_start().starts_with("precision "))
        .count();
    shader.contains(FULL_PRECISION) && declarations == 2
}

#[test]
fn mediump_alone_is_not_full_precision() {
    let mediump = "#version 100\nprecision mediump float;\nvoid main() {}\n";
    assert!(!at_full_precision(mediump));
    let guarded = format!("#version 100\n{FULL_PRECISION}void main() {{}}\n");
    assert!(at_full_precision(&guarded));
    // A second, unguarded declaration after the guard takes the shader back to mediump.
    assert!(!at_full_precision(&format!(
        "{guarded}precision mediump float;\n"
    )));
}
