/** The small timer keeps transport controls in reach. Its menu also starts another timer. */
import { GlyphButton, glyphs, SPACE } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import { useState } from "react";
import { REFRESH } from "../../../shared/settings/index.ts";
import { useSecondTick } from "../../../shared/time/index.ts";
import { countdownText } from "../../../tally/index.ts";
import { useWidgetEnv } from "../../env.tsx";
import { span } from "../../layout.ts";
import { useCard } from "../../look.tsx";
import { Btn, Grow, Meta, Num } from "../../parts.tsx";
import { type Timer, timeLeft } from "../sources/timer.ts";
import { WidgetHeading } from "./heading.tsx";

const MINUTES = [
  [5, 10],
  [25, 45],
];
const TICKS = 36;
const WIDTH = span(2) - SPACE.button * 2;

function Remaining({ fraction }: { fraction: number }) {
  const { mark } = useCard();
  const bars = Array.from({ length: TICKS }, (_, i) => {
    const h = i % 5 ? 9 : 14;
    return `<path d="M${i * 4 + 2} ${8 - h / 2}v${h}" opacity="${i < TICKS * fraction ? 1 : 0.22}"/>`;
  });
  return (
    <Svg
      markup={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 16"><g stroke="black" stroke-width="2" stroke-linecap="round">${bars.join("")}</g></svg>`}
      width={WIDTH}
      height={SPACE.page}
      color={mark}
    />
  );
}

export function SmallTimer({ timer }: { timer: Timer | undefined }) {
  const { hub } = useWidgetEnv();
  const timers = hub?.timers;
  const [menu, setMenu] = useState(false);
  const now = useSecondTick(!!timer && timer.endsAt !== null);
  const left = timer ? timeLeft(timer, now) : 0;
  const paused = timer?.endsAt === null;
  const done = left === 0 && !paused;
  const label = done ? "Stop" : paused ? (left === timer?.total ? "Start" : "Resume") : "Pause";
  const text = countdownText(now + left, now);
  const head = (
    <WidgetHeading
      app="timer"
      title={timer?.label || "Timer"}
      end={
        timer && (
          <GlyphButton
            testID="timer-options"
            label={menu ? "Back to timer" : "Timer options"}
            glyph={menu ? glyphs.CLOSE : glyphs.MORE}
            onPress={() => setMenu(!menu)}
          />
        )
      }
    />
  );
  if (!timer || menu)
    return (
      <>
        {head}
        <TimerOptions timer={timer} close={() => setMenu(false)} />
      </>
    );
  const press = () => (done ? timers?.stop(timer.id) : paused ? timers?.resume(timer.id) : timers?.pause(timer.id));
  return (
    <>
      {head}
      <Grow />
      <Num value={text} size={text.length > 6 ? 28 : 40} />
      <Grow />
      <Remaining fraction={timer.total > 0 ? left / timer.total : 0} />
      <Grow />
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s }}>
        <Btn
          grow
          fill="ink"
          label={label}
          {...(done ? {} : { icon: paused ? "play" : "pause" })}
          testID={done ? "timer-stop" : "timer-pause"}
          onPress={press}
        />
        <GlyphButton testID="timer-reset" glyph={REFRESH} label="Reset timer" filled size="large" onPress={() => timers?.reset(timer.id)} />
      </View>
    </>
  );
}

function TimerOptions({ timer, close }: { timer: Timer | undefined; close: () => void }) {
  const timers = useWidgetEnv().hub?.timers;
  return (
    <>
      <Grow />
      {timer ? (
        <View style={{ flexDirection: "row", gap: SPACE.xs }}>
          <Btn
            grow
            label="+1 min"
            onPress={() => {
              timers?.addMinute(timer.id);
              close();
            }}
            testID="timer-more"
          />
          <Btn
            grow
            label="Stop"
            onPress={() => {
              timers?.stop(timer.id);
              close();
            }}
            testID="timer-stop"
          />
        </View>
      ) : (
        <Meta>Start one</Meta>
      )}
      {MINUTES.map((row) => (
        <View key={row[0]} style={{ marginTop: SPACE.s, flexDirection: "row", gap: SPACE.s }}>
          {row.map((minutes) => (
            <Btn
              key={minutes}
              label={`${minutes} min`}
              grow
              testID={`timer-start:${minutes}`}
              onPress={() => {
                timers?.start("Timer", minutes);
                close();
              }}
            />
          ))}
        </View>
      ))}
    </>
  );
}
