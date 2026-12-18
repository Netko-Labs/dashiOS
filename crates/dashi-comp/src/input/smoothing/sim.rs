//! A steady swipe, simulated: a mouse's reports at its rate, a screen's frames
//! at its refresh, the pointer drawn each frame as before (at the last report)
//! and with the trail. `cargo test -p dashi-comp smoothing -- --nocapture`
//! prints the table decisions.md D1661 quotes.

use std::time::Duration;

use smithay::utils::Point;

use super::trail::{Source, Trail};

/// A small fixed random sequence (an LCG), so runs repeat.
pub(super) struct Dice(u64);

impl Dice {
    pub(super) fn new(seed: u64) -> Self {
        Dice(seed)
    }

    /// A number in [-1, 1).
    pub(super) fn roll(&mut self) -> f64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        ((self.0 >> 11) as f64 / (1u64 << 53) as f64) * 2.0 - 1.0
    }
}

/// One swipe's setting.
#[derive(Clone, Copy)]
pub(super) struct Swipe {
    /// Reports a second.
    pub rate: f64,
    /// Each report's time moves by up to this much (µs), either way.
    pub report_jitter: f64,
    /// The screen's refresh (Hz).
    pub refresh: f64,
    /// Each frame starts up to this much (µs) off its pace, either way.
    pub draw_jitter: f64,
    /// Points a second.
    pub speed: f64,
}

/// What a swipe drew: each frame's step, and how far behind the true place.
pub(super) struct Drawn {
    pub steps: Vec<f64>,
    pub behind_ms: f64,
    pub delay: Option<Duration>,
}

impl Drawn {
    pub(super) fn mean(&self) -> f64 {
        self.steps.iter().sum::<f64>() / self.steps.len() as f64
    }

    /// The steps' spread: their standard deviation over their mean.
    pub(super) fn spread(&self) -> f64 {
        let mean = self.mean();
        let var =
            self.steps.iter().map(|s| (s - mean).powi(2)).sum::<f64>() / self.steps.len() as f64;
        var.sqrt() / mean
    }

    pub(super) fn min(&self) -> f64 {
        self.steps.iter().copied().fold(f64::INFINITY, f64::min)
    }

    pub(super) fn max(&self) -> f64 {
        self.steps.iter().copied().fold(0.0, f64::max)
    }
}

/// Two seconds of `swipe`, drawn with the trail or without it.
pub(super) fn run(swipe: Swipe, smooth: bool) -> Drawn {
    let source = Source {
        device: "mouse".into(),
        screen: Some("DP-1".into()),
    };
    let mut dice = Dice::new(7);
    let frame = 1.0e6 / swipe.refresh;
    let gap = 1.0e6 / swipe.rate;
    // Reports' times (µs from the start); the pointer is at speed × time.
    let mut reports = Vec::new();
    let mut t = 1_000_000.0;
    while t < 3_200_000.0 {
        reports.push(t);
        t += gap + dice.roll() * swipe.report_jitter;
    }
    let place = |t: f64| Point::from((swipe.speed * t / 1.0e6, 0.0));
    let mut trail = Trail::default();
    let mut next = 0;
    let mut last = Point::from((0.0, 0.0));
    let (mut drawn, mut behind) = (Vec::new(), Vec::new());
    for n in 0.. {
        let draw = 1_000_000.0 + (f64::from(n) + 0.6) * frame + dice.roll() * swipe.draw_jitter;
        if draw > 3_000_000.0 {
            break;
        }
        while next < reports.len() && reports[next] <= draw {
            let to = place(reports[next]);
            trail.report(
                Duration::from_nanos((reports[next] * 1e3) as u64),
                last,
                to,
                &source,
            );
            last = to;
            next += 1;
        }
        let now = Duration::from_nanos((draw * 1e3) as u64);
        let at = if smooth { trail.place(now, last) } else { last };
        drawn.push(at.x);
        behind.push((swipe.speed * draw / 1.0e6 - at.x) / swipe.speed * 1e3);
    }
    // The first tenth of a second measures the rate.
    let kept = &drawn[drawn.len() / 20..];
    Drawn {
        steps: kept.windows(2).map(|w| w[1] - w[0]).collect(),
        behind_ms: behind.iter().sum::<f64>() / behind.len() as f64,
        delay: if smooth { trail.delay() } else { None },
    }
}

/// The owner's mouse (133 a second, 7–8 ms apart) at the speed of the
/// filmed swipe, on the ROG (75 Hz), the laptop (120 Hz) and 60 Hz.
pub(super) fn owners(refresh: f64) -> Swipe {
    Swipe {
        rate: 133.0,
        report_jitter: 500.0,
        refresh,
        draw_jitter: 300.0,
        speed: 5_300.0,
    }
}
