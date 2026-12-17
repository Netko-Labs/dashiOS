//! Inks, curves, brush strokes and gradients shared by the illustrations.
use crate::{HEIGHT, WIDTH};
pub use std::f32::consts::{PI, TAU};
use std::ops::{Add, Mul, Sub};
use tiny_skia::{
    Color, FillRule, GradientStop, LineCap, LineJoin, LinearGradient, Paint, Path, PathBuilder,
    Pixmap, Point, RadialGradient, Rect, SpreadMode, Stroke, Transform,
};

#[derive(Clone, Copy, Default)]
pub struct V(pub f32, pub f32);
impl Add for V {
    type Output = Self;
    fn add(self, b: V) -> V {
        V(self.0 + b.0, self.1 + b.1)
    }
}
impl Sub for V {
    type Output = Self;
    fn sub(self, b: V) -> V {
        V(self.0 - b.0, self.1 - b.1)
    }
}
impl Mul<f32> for V {
    type Output = Self;
    fn mul(self, k: f32) -> V {
        V(self.0 * k, self.1 * k)
    }
}
impl V {
    pub fn normal(self) -> V {
        V(-self.1, self.0)
    }
    pub fn unit(self) -> V {
        self * (1. / self.0.hypot(self.1).max(0.001))
    }
    pub fn xy(self, x: f32, y: f32) -> V {
        self + V(x, y)
    }
    pub fn point(self) -> Point {
        Point::from_xy(self.0, self.1)
    }
}
pub fn polar(a: f32) -> V {
    V(a.cos(), a.sin())
}
pub fn oval(a: f32, w: f32, h: f32) -> V {
    V(w * a.cos(), h * a.sin())
}
pub fn hash(mut n: u32) -> u32 {
    n ^= n >> 16;
    n = n.wrapping_mul(0x7feb352d);
    n ^= n >> 15;
    n = n.wrapping_mul(0x846ca68b);
    n ^ (n >> 16)
}
pub fn rand(i: u32) -> f32 {
    hash(i) as f32 / u32::MAX as f32
}
pub fn points<const N: usize>(f: impl Fn(f32) -> V) -> [V; N] {
    std::array::from_fn(|i| f(i as f32 / (N - 1) as f32))
}

// Hex inks are opaque RGB. The high byte records transparency.
pub fn ink(c: u32, opacity: f32) -> u32 {
    (c & 0xffffff) | (((1. - opacity.clamp(0., 1.)) * 255.).round() as u32) << 24
}
pub fn mix(a: u32, b: u32, k: f32) -> u32 {
    let ch = |s: u32| {
        let x = ((a >> s) & 255) as f32;
        let y = ((b >> s) & 255) as f32;
        (x + (y - x) * k.clamp(0., 1.)) as u32
    };
    (ch(16) << 16) | (ch(8) << 8) | ch(0)
}
fn color(c: u32) -> Color {
    Color::from_rgba8(
        (c >> 16) as u8,
        (c >> 8) as u8,
        c as u8,
        255 - (c >> 24) as u8,
    )
}
fn brush(c: u32) -> Paint<'static> {
    let mut p = Paint::default();
    p.set_color(color(c));
    p
}
fn stops(colors: &[u32]) -> Vec<GradientStop> {
    colors
        .iter()
        .enumerate()
        .map(|(i, c)| GradientStop::new(i as f32 / (colors.len() - 1) as f32, color(*c)))
        .collect()
}
fn scale() -> Transform {
    Transform::from_scale(WIDTH as f32 / 1600., HEIGHT as f32 / 900.)
}

pub struct Curve(PathBuilder);
pub fn start(p: V) -> Curve {
    let mut b = PathBuilder::new();
    b.move_to(p.0, p.1);
    Curve(b)
}
impl Curve {
    pub fn to(mut self, p: V) -> Self {
        self.0.line_to(p.0, p.1);
        self
    }
    pub fn q(mut self, a: V, p: V) -> Self {
        self.0.quad_to(a.0, a.1, p.0, p.1);
        self
    }
    pub fn c(mut self, a: V, b: V, p: V) -> Self {
        self.0.cubic_to(a.0, a.1, b.0, b.1, p.0, p.1);
        self
    }
    pub fn path(self) -> Path {
        self.0.finish().expect("a drawing has at least two points")
    }
}
pub fn chain(points: &[V]) -> Path {
    let mut curve = start(points[0]);
    for &p in &points[1..] {
        curve = curve.to(p);
    }
    curve.path()
}
pub fn ellipse(p: V, w: f32, h: f32) -> Path {
    PathBuilder::from_oval(
        Rect::from_xywh(p.0 - w, p.1 - h, w * 2., h * 2.).expect("nonempty ellipse"),
    )
    .expect("ellipse")
}
#[derive(Clone)]
pub struct Sheet {
    pub canvas: Pixmap,
    pub night: bool,
}
impl Sheet {
    pub fn new(night: bool) -> Self {
        Self {
            canvas: Pixmap::new(WIDTH, HEIGHT).expect("full HD"),
            night,
        }
    }
    pub fn pick(&self, day: u32, night: u32) -> u32 {
        if self.night { night } else { day }
    }
    fn paint(&mut self, path: &Path, paint: &Paint<'_>) {
        self.canvas
            .fill_path(path, paint, FillRule::Winding, scale(), None)
    }
    pub fn fill(&mut self, path: &Path, c: u32) {
        self.paint(path, &brush(c))
    }
    pub fn poly(&mut self, p: &[V], c: u32) {
        self.fill(&chain(p), c)
    }
    pub fn disk(&mut self, p: V, w: f32, h: f32, c: u32) {
        if w > 0. && h > 0. {
            self.fill(&ellipse(p, w, h), c)
        }
    }
    pub fn stroke(&mut self, path: &Path, width: f32, c: u32) {
        let s = Stroke {
            width,
            line_cap: LineCap::Round,
            line_join: LineJoin::Round,
            ..Stroke::default()
        };
        self.canvas.stroke_path(path, &brush(c), &s, scale(), None)
    }
    pub fn line(&mut self, p: &[V], width: f32, c: u32) {
        self.stroke(&chain(p), width, c)
    }
    pub fn grad(&mut self, path: &Path, from: V, to: V, colors: &[u32]) {
        if let Some(shader) = LinearGradient::new(
            from.point(),
            to.point(),
            stops(colors),
            SpreadMode::Pad,
            Transform::identity(),
        ) {
            self.paint(
                path,
                &Paint {
                    shader,
                    ..Paint::default()
                },
            );
        }
    }
    pub fn wash(&mut self, colors: &[u32]) {
        let rect = PathBuilder::from_rect(Rect::from_xywh(-1., -1., 1602., 902.).expect("page"));
        self.grad(&rect, V(0., 0.), V(0., 900.), colors)
    }
    pub fn glow(&mut self, p: V, w: f32, h: f32, c: u32, strength: f32) {
        let shader = RadialGradient::new(
            p.point(),
            p.point(),
            w,
            stops(&[
                ink(c, strength),
                ink(c, strength * 0.48),
                ink(c, strength * 0.11),
                ink(c, 0.),
            ]),
            SpreadMode::Pad,
            Transform::from_row(1., 0., 0., h / w, 0., p.1 * (1. - h / w)),
        );
        if let Some(shader) = shader {
            self.paint(
                &ellipse(p, w, h),
                &Paint {
                    shader,
                    ..Paint::default()
                },
            )
        }
    }
}
