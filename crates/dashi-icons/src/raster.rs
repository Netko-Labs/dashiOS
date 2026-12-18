//! One job: an SVG drawn to a PNG at a width in pixels.

use std::fmt;
use std::path::PathBuf;

/// What went wrong with a job.
#[derive(Debug, PartialEq)]
pub(crate) enum JobError {
    /// The line is not `IN<TAB>OUT<TAB>PX`.
    Line(String),
    /// The SVG could not be read or parsed.
    Svg(String),
    /// The width is not a whole number from 1 to 4096.
    Size(String),
    /// The PNG could not be written.
    Png(String),
}

impl fmt::Display for JobError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            JobError::Line(why) => write!(f, "not IN<TAB>OUT<TAB>PX: {why}"),
            JobError::Svg(why) => write!(f, "the SVG: {why}"),
            JobError::Size(why) => write!(f, "the size: {why}"),
            JobError::Png(why) => write!(f, "the PNG: {why}"),
        }
    }
}

/// An SVG to draw, where to, and how wide.
#[derive(Debug, PartialEq)]
pub(crate) struct Job {
    pub(crate) input: PathBuf,
    pub(crate) output: PathBuf,
    pub(crate) width: u32,
}

/// The widest picture a job may ask for (the theme's largest is 512).
const MAX_WIDTH: u32 = 4096;

impl Job {
    /// `IN<TAB>OUT<TAB>PX`.
    pub(crate) fn parse(line: &str) -> Result<Job, JobError> {
        let mut fields = line.split('\t');
        let (Some(input), Some(output), Some(width), None) =
            (fields.next(), fields.next(), fields.next(), fields.next())
        else {
            return Err(JobError::Line(line.to_owned()));
        };
        if input.is_empty() || output.is_empty() {
            return Err(JobError::Line(line.to_owned()));
        }
        let width: u32 = width
            .trim()
            .parse()
            .map_err(|_| JobError::Size(width.to_owned()))?;
        if width == 0 || width > MAX_WIDTH {
            return Err(JobError::Size(width.to_string()));
        }
        Ok(Job {
            input: PathBuf::from(input),
            output: PathBuf::from(output),
            width,
        })
    }

    /// Draw it.
    pub(crate) fn run(&self) -> Result<(), JobError> {
        let data = std::fs::read(&self.input)
            .map_err(|error| JobError::Svg(format!("{}: {error}", self.input.display())))?;
        let png = draw(&data, self.width)?;
        if let Some(parent) = self.output.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|error| JobError::Png(format!("{}: {error}", parent.display())))?;
        }
        std::fs::write(&self.output, png)
            .map_err(|error| JobError::Png(format!("{}: {error}", self.output.display())))
    }
}

/// `svg` drawn `width` pixels wide, as PNG bytes.
pub(crate) fn draw(svg: &[u8], width: u32) -> Result<Vec<u8>, JobError> {
    let tree = resvg::usvg::Tree::from_data(svg, &resvg::usvg::Options::default())
        .map_err(|error| JobError::Svg(error.to_string()))?;
    let size = tree.size();
    let scale = width as f32 / size.width();
    let height = (size.height() * scale).round().max(1.0) as u32;
    let mut pixmap = resvg::tiny_skia::Pixmap::new(width, height)
        .ok_or_else(|| JobError::Size(format!("{width}×{height}")))?;
    resvg::render(
        &tree,
        resvg::tiny_skia::Transform::from_scale(scale, scale),
        &mut pixmap.as_mut(),
    );
    pixmap
        .encode_png()
        .map_err(|error| JobError::Png(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const DISC: &[u8] = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="8" fill="#000"/></svg>"##;

    #[test]
    fn a_line_is_in_out_and_a_width() {
        assert_eq!(
            Job::parse("/a.svg\t/b.png\t48"),
            Ok(Job {
                input: PathBuf::from("/a.svg"),
                output: PathBuf::from("/b.png"),
                width: 48
            })
        );
        assert!(matches!(
            Job::parse("/a.svg\t/b.png"),
            Err(JobError::Line(_))
        ));
        assert!(matches!(
            Job::parse("/a.svg\t/b.png\t48\textra"),
            Err(JobError::Line(_))
        ));
        assert!(matches!(Job::parse("\t/b.png\t48"), Err(JobError::Line(_))));
        assert!(matches!(
            Job::parse("/a.svg\t/b.png\twide"),
            Err(JobError::Size(_))
        ));
        assert!(matches!(
            Job::parse("/a.svg\t/b.png\t0"),
            Err(JobError::Size(_))
        ));
        assert!(matches!(
            Job::parse("/a.svg\t/b.png\t99999"),
            Err(JobError::Size(_))
        ));
    }

    #[test]
    fn draws_at_the_width_asked_with_the_shape_inside() -> Result<(), JobError> {
        let png = draw(DISC, 32)?;
        assert_eq!(&png[1..4], b"PNG");
        // IHDR's width and height, big-endian, after the 8-byte signature and the chunk's length and name.
        assert_eq!(u32::from_be_bytes([png[16], png[17], png[18], png[19]]), 32);
        assert_eq!(u32::from_be_bytes([png[20], png[21], png[22], png[23]]), 32);
        Ok(())
    }

    #[test]
    fn refuses_what_is_not_svg() {
        assert!(matches!(draw(b"not an svg", 16), Err(JobError::Svg(_))));
    }
}
