use std::time::Duration;

use smithay::utils::{Logical, Point};

use super::sim::{Swipe, owners, run};
use super::trail::{FAST_GAP, MOST_DELAY, Source, Trail};

fn ms(ms: f64) -> Duration {
    Duration::from_secs_f64(ms / 1000.0)
}

fn at(x: f64) -> Point<f64, Logical> {
    Point::from((x, 0.0))
}

fn mouse() -> Source {
    Source {
        device: "mouse".into(),
        screen: Some("DP-1".into()),
    }
}

/// A trail fed `n` reports 7.5 ms apart, 40 points each, from 0; the last place.
fn moving(trail: &mut Trail, n: u32) -> f64 {
    let mut x = 0.0;
    for i in 1..=n {
        trail.report(ms(f64::from(i) * 7.5), at(x), at(x + 40.0), &mouse());
        x += 40.0;
    }
    x
}

#[test]
fn the_owners_mouse_steps_evenly_at_75_120_and_60_hz() {
    println!(
        "rate  refresh  before: min..max spread  after: min..max spread  delay  behind before/after"
    );
    for refresh in [75.0, 120.0, 60.0] {
        let swipe = owners(refresh);
        let (before, after) = (run(swipe, false), run(swipe, true));
        let delay = after.delay.expect("a slow mouse is drawn late");
        println!(
            "{:>4}  {:>4} Hz  {:>5.1}..{:>5.1} {:>5.1}%   {:>5.1}..{:>5.1} {:>5.1}%   {:.1} ms  {:.1}/{:.1} ms",
            swipe.rate,
            refresh,
            before.min(),
            before.max(),
            before.spread() * 100.0,
            after.min(),
            after.max(),
            after.spread() * 100.0,
            delay.as_secs_f64() * 1e3,
            before.behind_ms,
            after.behind_ms,
        );
        assert!(before.spread() > 0.15, "{refresh} Hz was uneven before");
        assert!(after.spread() < 0.06, "{refresh} Hz is even now");
        assert!(delay <= ms(7.6) && delay <= MOST_DELAY);
        assert!(after.behind_ms - before.behind_ms <= 10.0);
    }
}

#[test]
fn fast_mice_are_drawn_as_before() {
    println!("rate  refresh  before spread  with the trail  delay");
    for rate in [250.0, 500.0, 1000.0] {
        for refresh in [60.0, 75.0, 120.0, 144.0] {
            let swipe = Swipe {
                rate,
                report_jitter: 100.0,
                ..owners(refresh)
            };
            let (before, after) = (run(swipe, false), run(swipe, true));
            let delay = after.delay.map_or(0.0, |d| d.as_secs_f64() * 1e3);
            println!(
                "{rate:>4}  {refresh:>4} Hz  {:>5.1}%  {:>5.1}%  {delay:.1} ms",
                before.spread() * 100.0,
                after.spread() * 100.0
            );
            if 1.0e6 / rate <= FAST_GAP.as_micros() as f64 {
                // 1000 a second: the trail is not used at all.
                assert!(after.delay.is_none());
                assert_eq!(before.steps, after.steps);
            } else {
                // Slower: the trail at least halves the spread, a gap late.
                assert!(after.spread() < before.spread() / 2.0);
                assert!(delay <= 1.0e3 / rate + 0.1);
            }
        }
    }
}

#[test]
fn a_stop_settles_on_the_true_place_and_never_passes_it() {
    let mut trail = Trail::default();
    let end = moving(&mut trail, 20);
    let last = ms(20.0 * 7.5);
    let delay = trail.delay().expect("measured");
    let mut now = last;
    while now < last + ms(40.0) {
        let x = trail.place(now, at(end)).x;
        assert!(x <= end, "passed the stop: {x}");
        if now >= last + delay {
            assert_eq!(x, end);
        }
        now += ms(0.5);
    }
}

#[test]
fn a_turn_is_never_overshot() {
    let mut trail = Trail::default();
    let mut x = 0.0;
    let (mut near, mut far) = (0.0_f64, 0.0_f64);
    for i in 1..200 {
        // Right, then back left: 50 reports a way.
        let step = if (i / 50) % 2 == 0 { 30.0 } else { -30.0 };
        trail.report(ms(f64::from(i) * 7.5), at(x), at(x + step), &mouse());
        x += step;
        far = far.max(x);
        near = near.min(x);
        for k in 0..15 {
            let now = ms(f64::from(i) * 7.5 + f64::from(k) * 0.5);
            let drawn = trail.place(now, at(x)).x;
            // Never past either turning point the reports reached.
            assert!(
                drawn <= far + 1e-9 && drawn >= near - 1e-9,
                "overshot: {drawn}"
            );
        }
    }
}

#[test]
fn a_warp_is_drawn_where_it_lands_and_starts_afresh() {
    let mut trail = Trail::default();
    let end = moving(&mut trail, 20);
    let now = ms(20.0 * 7.5 + 1.0);
    // Something else put the pointer at 900 (a warp, the agent's hand): drawn there.
    assert_eq!(trail.place(now, at(900.0)), at(900.0));
    // The mouse moves on from there: no glide back from `end`.
    trail.report(ms(20.0 * 7.5 + 2.0), at(900.0), at(910.0), &mouse());
    assert_eq!(trail.place(now + ms(2.0), at(910.0)), at(910.0));
    assert!(end < 900.0);
}

#[test]
fn another_screen_or_device_starts_afresh() {
    let mut trail = Trail::default();
    let end = moving(&mut trail, 20);
    let other = Source {
        screen: Some("eDP-1".into()),
        ..mouse()
    };
    let t = ms(21.0 * 7.5);
    trail.report(t, at(end), at(end + 40.0), &other);
    assert_eq!(trail.place(t + ms(1.0), at(end + 40.0)), at(end + 40.0));
    // A touchpad's reports are measured anew: drawn as they come until then.
    let pad = Source {
        device: "touchpad".into(),
        ..other
    };
    trail.report(t + ms(7.5), at(end + 40.0), at(end + 50.0), &pad);
    assert_eq!(trail.delay(), None);
    // An absolute device or a lock: afresh, the rate kept.
    let mut trail = Trail::default();
    let end = moving(&mut trail, 20);
    trail.afresh();
    assert!(trail.delay().is_some());
    trail.report(ms(21.0 * 7.5), at(end), at(end + 40.0), &mouse());
    assert_eq!(trail.place(ms(21.0 * 7.5), at(end + 40.0)), at(end + 40.0));
}

#[test]
fn after_a_pause_it_starts_from_where_it_rested() {
    let mut trail = Trail::default();
    let end = moving(&mut trail, 20);
    // A second still, then a report: never a glide over that second.
    let t = ms(20.0 * 7.5 + 1000.0);
    trail.report(t, at(end), at(end + 40.0), &mouse());
    let drawn = trail.place(t + ms(1.0), at(end + 40.0)).x;
    assert!(drawn >= end && drawn < end + 10.0, "drawn {drawn}");
    // One gap on, it is there.
    let gap = trail.gap().expect("measured");
    assert_eq!(trail.place(t + gap, at(end + 40.0)), at(end + 40.0));
}

#[test]
fn jittered_reports_and_draw_times_stay_even() {
    for refresh in [75.0, 120.0] {
        let swipe = Swipe {
            report_jitter: 1_500.0,
            draw_jitter: 700.0,
            ..owners(refresh)
        };
        let (before, after) = (run(swipe, false), run(swipe, true));
        println!(
            "jittered {refresh} Hz: before {:.1}%, after {:.1}%",
            before.spread() * 100.0,
            after.spread() * 100.0
        );
        assert!(after.spread() < before.spread() / 2.0);
    }
}

#[test]
fn not_yet_measured_is_drawn_as_it_comes() {
    let mut trail = Trail::default();
    let end = moving(&mut trail, 3);
    assert_eq!(trail.delay(), None);
    assert_eq!(trail.place(ms(23.0), at(end)), at(end));
}

#[test]
fn a_sweep_changes_contrast_only_until_the_mouse_stops() {
    let mut trail = Trail::default();
    let end = at(moving(&mut trail, 20));
    trail.measure_contrast(true);
    let last = ms(150.0);
    for refresh in [80.0, 120.0, 300.0, 320.0] {
        let next = last + ms(1000.0 / refresh);
        let before = trail.place(next, end);
        assert_eq!(trail.opacity(next, end), 0.7);
        assert_eq!(trail.place(next, end), before);
    }
    assert_eq!(trail.opacity(last + ms(18.0), end), 0.8);
    assert_eq!(trail.opacity(last + ms(22.0), end), 0.9);
    assert_eq!(trail.opacity(last + ms(25.0), end), 1.0);
    assert_eq!(trail.opacity(last, at(end.x + 1.0)), 1.0);
    trail.measure_contrast(false);
    assert_eq!(trail.opacity(last, end), 1.0);
    trail.measure_contrast(true);
    trail.report(ms(200.0), end, at(end.x + 60.0), &mouse());
    trail.measure_contrast(true);
    assert_eq!(trail.opacity(ms(200.0), at(end.x + 60.0)), 1.0);
}

#[test]
fn contrast_follows_speed_across_report_rates_and_resets_between_devices() {
    for gap in [1.0, 7.5, 8.0] {
        for (speed, opacity) in [(700.0, 1.0), (1500.0, 0.9), (2500.0, 0.8), (4000.0, 0.7)] {
            let mut trail = Trail::default();
            let step = speed * gap / 1000.0;
            for i in 1..=8 {
                let i = f64::from(i);
                trail.report(ms(i * gap), at((i - 1.0) * step), at(i * step), &mouse());
            }
            trail.measure_contrast(true);
            let end = at(8.0 * step);
            assert_eq!(trail.opacity(ms(8.0 * gap), end), opacity);
            let next = at(9.0 * step);
            trail.report(ms(9.0 * gap), end, next, &Source::default());
            trail.measure_contrast(true);
            assert_eq!(trail.opacity(ms(9.0 * gap), next), 1.0);
            trail.afresh();
            assert_eq!(trail.opacity(ms(9.0 * gap), next), 1.0);
        }
    }
}

#[test]
fn a_fast_screen_still_gets_distinct_positions_between_reports() {
    for hz in [120.0, 300.0, 320.0] {
        let drawn = run(owners(hz), true);
        assert!(drawn.min() > 0.0);
        assert!((drawn.mean() - owners(hz).speed / hz).abs() < 0.1);
    }
}

#[test]
fn a_sweep_near_a_threshold_does_not_flicker() {
    let mut trail = Trail::default();
    let (mut t, mut x) = (0.0, 0.0);
    for (step, opacity) in [(10.0, 0.9), (9.0, 0.9), (10.0, 0.9), (7.0, 1.0), (9.0, 1.0)] {
        for _ in 0..6 {
            t += 8.0;
            trail.report(ms(t), at(x), at(x + step), &mouse());
            trail.measure_contrast(true);
            x += step;
        }
        assert_eq!(trail.opacity(ms(t), at(x)), opacity);
    }
}
