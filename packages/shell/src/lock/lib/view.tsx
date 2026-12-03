/**
 * One screen of the lock, one frame of its motion (LK-1 to LK-4, LK-12; decisions.md D984 to D991). At rest:
 * the wallpaper whole (a person's photo dimmed a fifth by night), the date and the glass clock, the weather
 * beside it, the cards and the live card along the foot, you at the foot, nothing else (the battery when it is
 * low). Reaching: the sheet, the clock stepping up into ink, you rising to the middle with the field, the status
 * and power arriving. Every other screen shows the date and the clock, and frosts with the ink clock. Where each
 * part is comes from layout.ts and how far it has got from motion.ts; this only draws.
 */

import {
  AccessBead,
  type AccessChoices,
  Breath,
  figureSize,
  InkClock,
  inkClockTop,
  LOCK_CLOCK,
  LOCK_SCREEN,
  type LoginColors,
  type PowerAction,
  PowerBead,
  SignInMiddle,
  type SignInMiddleProps,
  SignInSheet,
  TYPE,
  WEIGHT,
} from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { useState } from "react";
import type { LockWidget } from "../settings.ts";
import type { CardWords, WeatherWords } from "./cards.ts";
import type { ClockGlass } from "./clock-colour.ts";
import type { LiveAct, LiveWords } from "./content.ts";
import { CardView, LiveView, WeatherView } from "./foot.tsx";
import { CLOCK_EMS, ClockUnderlay, GlassClock } from "./glass-clock.tsx";
import { type ClockPlace, clockBetween, footRow, lerp, liveTop, reachPlaces, restPlaces } from "./layout.ts";
import type { ReachFrame } from "./motion.ts";
import { type LockStatus, LowBattery, StatusRow } from "./status.tsx";

type Mode = "light" | "dark";

const { rest, reach } = LOCK_SCREEN;

export interface LockContent {
  weather: WeatherWords | null;
  cards: readonly CardWords[];
  live: LiveWords | null;
}

export interface YouProps {
  name: string;
  picture?: string | undefined;
  /** The one line at rest ("Type your password"). */
  restLine: string;
  field: SignInMiddleProps["field"];
  hint: string;
  error: boolean;
  /** The field's offset after a wrong password, and the face's nod with it. */
  shake: number;
  nod: number;
}

export interface LockViewProps {
  width: number;
  height: number;
  frame: ReachFrame;
  mode: Mode;
  colors: LoginColors;
  display: boolean;
  day: string;
  time: string;
  glass: ClockGlass;
  /** The frost's SVG behind the clock, when its plate is the photo's frost (D1254). */
  frost?: string | null;
  /** Reduce Transparency's solid clock, or none. */
  solid: string | null;
  /** A person's photo by night: dimmed a fifth (LK-1). */
  dim: boolean;
  /** A person's photo: a breath of glass behind the words (D995). */
  breath: boolean;
  /** The screen the person was on: you, the cards and the live card at rest. */
  main: boolean;
  /** The sign-in shows here while reaching. */
  signIn: boolean;
  content: LockContent;
  status: LockStatus;
  you: YouProps;
  onPower?: (what: PowerAction) => void;
  /** Accessibility's bead (D1164): what it holds, and a change. */
  access?: { choices: AccessChoices; onChange: (change: Partial<AccessChoices>) => void };
  onCard: (kind: LockWidget) => void;
  onLive: () => void;
  onAct: (act: LiveAct) => void;
}

export function LockView(props: LockViewProps) {
  const { width, height, frame, mode, colors } = props;
  const [clockWidth, setClockWidth] = useState(0);
  const clock = clockBetween(restPlaces(height).clock, reachPlaces(height).clock, frame.clock);
  const showsYou = (props.main && frame.rest > 0) || props.signIn;
  return (
    <View
      testID="lock-view"
      style={{ position: "absolute", left: 0, top: 0, width, height, backgroundColor: props.dim && !frame.frosted ? LOCK_CLOCK.dim : LOCK_CLOCK.clear }}
    >
      <SignInSheet mode={mode} colors={colors} frosted={frame.frosted} solid={props.solid !== null}>
        {frame.glass > 0 ? (
          <ClockUnderlay
            place={clock}
            width={width}
            glass={props.glass}
            mode={mode}
            solid={props.solid}
            frost={props.frost ?? null}
            figures={clockWidth}
            opacity={frame.glass}
          />
        ) : null}
        {frame.rest > 0 ? <RestDate {...props} /> : null}
        {frame.glass > 0 ? (
          <GlassClock
            time={props.time}
            place={clock}
            width={width}
            glass={props.glass}
            mode={mode}
            display={props.display}
            opacity={frame.glass}
            solid={props.solid}
            onWidth={setClockWidth}
            plate={false}
          />
        ) : null}
        {frame.ink > 0 ? (
          <InkAt day={props.day} time={props.time} place={clock} width={width} colors={colors} display={props.display} opacity={frame.ink} />
        ) : null}
        {props.main && frame.rest > 0 ? <Foot {...props} clock={clock} clockWidth={clockWidth} /> : null}
        {showsYou ? <You {...props} /> : null}
        {props.signIn && frame.arrive > 0 ? <Corners {...props} /> : null}
        {props.main && frame.rest > 0 ? (
          <View style={{ position: "absolute", right: reach.statusInset, top: reach.statusInset, opacity: frame.rest }}>
            <LowBattery battery={props.status.battery} colors={colors} />
          </View>
        ) : null}
      </SignInSheet>
    </View>
  );
}

/** The date at rest, `dateAbove` over the clock (Inter SemiBold 18 / 22). */
function RestDate({ width, height, frame, colors, day, breath }: LockViewProps) {
  return (
    <View
      style={{ position: "absolute", left: 0, width, top: restPlaces(height).date - (breath ? rest.breath.y : 0), alignItems: "center", opacity: frame.rest }}
    >
      <Breath on={breath} testID="lock-breath-date">
        <Text style={{ fontSize: TYPE.panel.title.size, lineHeight: TYPE.panel.title.line, fontWeight: WEIGHT.semibold, color: colors.ink }}>{day}</Text>
      </Breath>
    </View>
  );
}

/** The clock as ink, at the clock's place this frame. */
function InkAt({
  day,
  time,
  place,
  width,
  colors,
  display,
  opacity,
}: {
  day: string;
  time: string;
  place: ClockPlace;
  width: number;
  colors: LoginColors;
  display: boolean;
  opacity: number;
}) {
  return (
    <View style={{ position: "absolute", left: 0, width, top: inkClockTop(place.top, place.height), alignItems: "center", opacity }}>
      <InkClock day={day} time={time} height={place.height} color={colors.ink} display={display} />
    </View>
  );
}

/** The weather beside the clock and the foot's row: the cards with the live card in their middle. */
function Foot(props: LockViewProps & { clock: ClockPlace; clockWidth: number }) {
  const { width, height, frame, mode, colors, content, clock } = props;
  const places = restPlaces(height);
  const row = footRow(width, content.cards.length, content.live !== null);
  // The figures' width as measured; until then, as wide as Inter's figures usually are.
  const figures = props.clockWidth || figureSize(clock.height) * CLOCK_EMS * 0.75;
  const weatherHeight = TYPE.figure.line + TYPE.widget.body.line + TYPE.secondary.line;
  return (
    <>
      {content.weather ? (
        <View
          style={{
            position: "absolute",
            left: width / 2 + figures / 2 + rest.weatherGap,
            top: clock.top + clock.height / 2 - weatherHeight / 2,
            opacity: frame.rest,
          }}
        >
          <Breath on={props.breath} testID="lock-breath-weather">
            <WeatherView words={content.weather} colors={colors} mode={mode} face={props.display} />
          </Breath>
        </View>
      ) : null}
      {content.cards.map((card, index) => (
        <View key={card.kind} style={{ position: "absolute", left: row.cards[index] ?? 0, top: places.cards, opacity: frame.rest }}>
          <CardView words={card} colors={colors} mode={mode} face={props.display} onPress={() => props.onCard(card.kind)} />
        </View>
      ))}
      {content.live && row.live !== null ? (
        <View style={{ position: "absolute", left: row.live, top: liveTop(places.cards), opacity: frame.rest }}>
          <LiveView words={content.live} colors={colors} mode={mode} onPress={props.onLive} onAct={props.onAct} />
        </View>
      ) : null}
    </>
  );
}

/**
 * You: at the foot at rest (the face 40, the name, one line), rising to the middle with the field. Over a person's
 * photo, at rest, the name and the line share one breath; reaching, the frost is behind them and the line fades alone.
 */
function You({ width, height, frame, colors, display, you, signIn, breath }: LockViewProps) {
  const t = signIn ? frame.you : 0;
  const face = lerp(rest.face, reach.face, t);
  const top = lerp(restPlaces(height).face, reachPlaces(height).face, t);
  const nameGap = lerp(rest.nameGap, reach.nameGap, t);
  const lineTop = top + face + nameGap + TYPE.heading.line + rest.lineGap;
  const plate = breath && !frame.frosted;
  const line = <Text style={{ fontSize: TYPE.body.size, lineHeight: TYPE.body.line, color: colors.ink, textAlign: "center" }}>{you.restLine}</Text>;
  return (
    <>
      <View style={{ position: "absolute", left: 0, width, top, alignItems: "center", opacity: frame.youOpacity }}>
        <SignInMiddle
          name={you.name}
          picture={you.picture}
          display={display}
          colors={colors}
          face={face}
          nameGap={nameGap}
          field={you.field}
          hint={you.hint}
          error={you.error}
          fieldOpacity={signIn ? frame.field : 0}
          fieldWidth={reach.field.width * frame.fieldGrow}
          shake={you.shake}
          nod={you.nod}
          lineOpacity={frame.arrive}
          nameBreath={plate}
          nameLine={plate && frame.rest > 0 ? line : undefined}
        />
      </View>
      {frame.rest > 0 && !plate ? (
        <View style={{ position: "absolute", left: 0, width, top: lineTop, alignItems: "center", opacity: frame.rest }}>{line}</View>
      ) : null}
    </>
  );
}

/** Reaching: the status at the top right, and Accessibility and power at the bottom right, arriving (LK-4, D1164). */
function Corners({ frame, colors, status, onPower, access }: LockViewProps) {
  return (
    <>
      <View style={{ position: "absolute", right: reach.statusInset, top: reach.statusInset }}>
        <StatusRow status={status} colors={colors} opacity={frame.arrive} />
      </View>
      {onPower || access ? (
        <View
          style={{ position: "absolute", right: reach.beadInset, bottom: reach.beadInset, flexDirection: "row", alignItems: "flex-end", gap: reach.beadGap }}
        >
          {access ? <AccessBead choices={access.choices} onChange={access.onChange} colors={colors} opacity={frame.arrive} /> : null}
          {onPower ? <PowerBead onPower={onPower} colors={colors} opacity={frame.arrive} /> : null}
        </View>
      ) : null}
    </>
  );
}
