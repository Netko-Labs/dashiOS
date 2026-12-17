/**
 * The lock on one screen (LK-1 to LK-5, MS-6; decisions.md D988): the scene every screen shares, drawn here in
 * this screen's size and the person's mode. Any key reaches and types (the first key is kept), as does a click;
 * Esc goes back; the sign-in comes where the person reached. On the screen the person was on, you, the cards and
 * the live card show at rest, and untouched for a while it rests into Glance. A press on a card or the live card
 * asks for the password and then opens it; the live card's buttons work without it.
 */

import { type AccessChoices, LOCK_CLOCK, loginColors, type PowerAction, SignInKeys, useDark, useSignInKeys } from "@dashi/ui";
import { View, type WindowKeyInfo } from "@mirinjs/metal";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatLongDay, useClockPrefs, useMinuteClock, usesHour24 } from "../../shared/time/index.ts";
import { lockActions, lockOpenerOf, lockTime, useClockDisplay, useLockSources, widgetHub, widgetInfo } from "../../widgets/index.ts";
import { type LockWidget, lockWidgets, showsDetails, showsLive } from "../settings.ts";
import type { Verdict } from "./attempts.ts";
import { eventCard, nextEvent, weatherWords } from "./cards.ts";
import { type ClockColours, useScreenGlass } from "./colours.ts";
import { cardsFor, type LiveAct, liveThings, liveWords } from "./content.ts";
import { useReachFrame } from "./frames.ts";
import { Glance } from "./glance.tsx";
import { pickLive, type Shown } from "./live.ts";
import { useResting } from "./rest.ts";
import type { LockScene } from "./scene.ts";
import { type SignIn, useSignIn } from "./sign-in.ts";
import type { LockStatus } from "./status.tsx";
import { type LockContent, LockView, type YouProps } from "./view.tsx";

/** What the lock reads from settings and the system, shared by every screen (controller.tsx). */
export interface LockLookState {
  lockScreen: Parameters<typeof lockWidgets>[0];
  reduceMotion: boolean;
  reduceTransparency: boolean;
  /** A person's photo behind the lock (dimmed a fifth by night). */
  photo: boolean;
  status: Omit<LockStatus, "battery">;
  /** What the Accessibility bead holds: the person's own settings (D1164). */
  access: AccessChoices;
}

export interface LockLook {
  subscribe(listener: () => void): () => void;
  getSnapshot(): LockLookState;
}

export interface LockScreenProps {
  /** This screen's host. */
  host: string;
  /** The screen the person was on: you, the cards and the live card at rest, and Glance. */
  main: boolean;
  scene: LockScene;
  look: LockLook;
  colours: ClockColours | null;
  name: string;
  picture?: string | undefined;
  onSubmit: (password: string) => Promise<Verdict>;
  waitMs: () => number;
  onPower?: (what: PowerAction) => void;
  /** The Accessibility bead changed one of the person's settings (D1164). */
  onAccess?: (change: Partial<AccessChoices>) => void;
  /** On a TV: a remote signs in with keys on the screen (@dashi/ui's SignInKeys). */
  keys?: boolean;
}

/** A key that types: one character, not a control. */
const typed = (key: WindowKeyInfo): string => (key.text && key.text.length === 1 && key.text >= " " && !key.ctrl && !key.meta ? key.text : "");

export function LockScreen(props: LockScreenProps) {
  const {
    scene,
    look,
    size,
    setSize,
    mode,
    minute,
    prefs,
    hour24,
    display,
    frame,
    signIn,
    sources,
    content,
    screen,
    resting,
    here,
    reach,
    onKey,
    press,
    rest,
    keys,
  } = useLockScreen(props);
  const day = formatLongDay(new Date(minute), prefs);
  const time = lockTime(minute, hour24);
  return (
    <View
      testID="lock-screen"
      onLayout={(bounds) => setSize({ width: bounds.width, height: bounds.height })}
      onPress={() => reach()}
      onWindowKeyDown={onKey}
      accessibilityLabel={`Locked. ${time}, ${day}. ${props.name}. ${signIn.hint}.`}
      style={{ flex: 1 }}
    >
      {size.width > 0 && screen ? (
        <LockView
          {...size}
          frame={frame}
          mode={mode}
          colors={loginColors(mode)}
          display={display}
          day={day}
          time={time}
          glass={screen.glass}
          frost={screen.frost}
          solid={look.reduceTransparency ? LOCK_CLOCK.solid[screen.light ? "black" : "milk"] : null}
          dim={look.photo && mode === "dark"}
          main={props.main}
          signIn={here}
          content={content.shown}
          status={{ ...look.status, battery: sources.battery }}
          you={youOf(props, signIn, keys.show)}
          {...(props.onPower ? { onPower: props.onPower } : {})}
          {...(props.onAccess ? { access: { choices: look.access, onChange: props.onAccess } } : {})}
          onCard={(kind) => press(widgetInfo(kind)?.name ?? "it", openerFor(kind))}
          onLive={() => content.live && press(content.live.title, liveOpener(content.live.thing.key))}
          onAct={act}
        />
      ) : null}
      {here && keys.shown ? <SignInKeys control={keys} colors={loginColors(mode)} screen={size.height} submit="Unlock" /> : null}
      {resting && props.main && scene.phase === "rest" && size.width > 0 ? (
        <Glance {...size} now={minute} day={day} time={time} display={display} next={content.glanceNext} counts={content.counts} onWake={rest} />
      ) : null}
    </View>
  );
}

/** You and the field, as this screen's sign-in has them. */
function youOf(props: LockScreenProps, signIn: SignIn, showKeys: () => void): YouProps {
  return {
    name: props.name,
    picture: props.picture,
    restLine: "Type your password",
    field: {
      value: signIn.password,
      onChangeText: signIn.type,
      onSubmit: () => void signIn.submit(),
      onEscape: () => props.scene.rest(),
      placeholder: "Password",
      secure: true,
      wrong: signIn.status === "wrong",
      checking: signIn.status === "checking",
      autoFocus: true,
      ...(props.keys ? { onTouch: showKeys } : {}),
    },
    hint: signIn.hint,
    error: signIn.status === "wrong",
    shake: signIn.shake,
    nod: signIn.nod,
  };
}

/** Everything one screen of the lock follows: the scene, the look, the time, the motion, the sign-in, the content, the keys. */
function useLockScreen(props: LockScreenProps) {
  const scene = useSyncExternalStore(props.scene.subscribe, props.scene.getSnapshot);
  const look = useSyncExternalStore(props.look.subscribe, props.look.getSnapshot);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const mode: "light" | "dark" = useDark() ? "dark" : "light";
  const minute = useMinuteClock().getTime();
  const prefs = useClockPrefs();
  const hour24 = usesHour24(prefs);
  const display = useClockDisplay();
  const frame = useReachFrame(scene, look.reduceMotion);
  const signIn = useSignIn({ scene: props.scene, onSubmit: props.onSubmit, waitMs: props.waitMs, reduced: look.reduceMotion });
  const sources = useLockSources(minute);
  const content = useLockContent(sources, look, minute, hour24);
  const screen = useScreenGlass(props.colours, size.width, size.height, mode);
  const [touched, setTouched] = useState(0);
  // Untouched for a while at rest it rests into Glance; going back to rest counts as a touch.
  const [resting, wake] = useResting(`${touched}:${scene.since}`);
  const keys = useSignInKeys({ value: signIn.password, onChangeText: signIn.type, onSubmit: () => void signIn.submit() });
  const here = scene.phase === "reach" && scene.at === props.host;
  // Back at rest the field forgets what was typed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the phase turning to rest clears it
  useEffect(() => {
    if (scene.phase !== "rest") return;
    signIn.clear();
    keys.hide();
  }, [scene.phase]);
  const reach = (first = ""): void => {
    setTouched((n) => n + 1);
    wake();
    props.scene.reach(props.host);
    if (first) signIn.type(signIn.password + first);
  };
  /** On a TV the screen keeps the keyboard, and what isn't a character brings the keys up. */
  const onRemoteKey = (key: WindowKeyInfo): void => {
    if (here) return keys.onKey(key) ? props.scene.touch() : props.scene.rest();
    if (key.key === "escape") return wake();
    reach(typed(key));
    if (!typed(key)) keys.show();
  };
  const onKey = (key: WindowKeyInfo): void => {
    if (props.keys) return onRemoteKey(key);
    if (key.key === "escape") return props.scene.rest();
    if (here && key.key === "enter") return void signIn.submit();
    reach(typed(key));
  };
  const press = (label: string, run: () => void): void => {
    reach();
    signIn.setPending({ label, run });
  };
  /** A press on Glance: back to rest as it was. */
  const rest = (): void => {
    setTouched((n) => n + 1);
    wake();
  };
  return {
    scene,
    look,
    size,
    setSize,
    mode,
    minute,
    prefs,
    hour24,
    display,
    frame,
    signIn,
    sources,
    content,
    screen,
    resting,
    here,
    reach,
    onKey,
    press,
    rest,
    keys,
  };
}

/** What the lock shows from its sources: the cards, the weather, the one live thing (kept 10 s), Glance's words. */
function useLockContent(sources: ReturnType<typeof useLockSources>, look: LockLookState, now: number, hour24: boolean) {
  const [shown, setShown] = useState<Shown | null>(null);
  const details = showsDetails(look.lockScreen);
  const chosen = showsLive(look.lockScreen) ? pickLive(liveThings(sources), shown, Date.now()) : null;
  useEffect(() => {
    if (chosen && chosen.key !== shown?.key) setShown({ key: chosen.key, at: Date.now() });
  }, [chosen, shown]);
  const live = chosen ? liveWords(chosen, sources, Date.now(), hour24, details) : null;
  const widgets = lockWidgets(look.lockScreen);
  const next = eventCard(nextEvent(sources.occurrences, now), now, hour24, details);
  const counts = [
    sources.notifications > 0 ? `${sources.notifications} notification${sources.notifications === 1 ? "" : "s"}` : null,
    sources.playing?.title ?? null,
  ]
    .filter(Boolean)
    .join(" · ");
  const shownContent: LockContent = {
    weather: widgets.weather ? weatherWords(sources.weather) : null,
    cards: cardsFor(widgets.cards, sources, now, hour24, details, chosen?.kind ?? null),
    live,
  };
  return { shown: shownContent, live, glanceNext: next ? { figure: next.figure, words: next.line } : null, counts: counts || null };
}

/** A card's app, once the password is in (the notification area for a card with none). */
const openerFor = (kind: LockWidget): (() => void) => lockOpenerOf({ kind }, () => widgetHub()?.openArea()).run;

/** The live thing's place, once the password is in: what asks, the player, else the notification area. */
function liveOpener(key: string): () => void {
  const hub = widgetHub();
  if (key.startsWith("ask:")) return () => hub?.openAsk(key.slice("ask:".length));
  if (key === "music") return () => void hub?.media.raise().catch(() => {});
  return () => hub?.openArea();
}

/** The live card's buttons: they work without signing in (LK-6). */
function act(action: LiveAct): void {
  if (action.kind === "playPause") lockActions.playPause();
  else if (action.kind === "next") lockActions.next();
  else if (action.kind === "pause") lockActions.pauseTimer(action.id);
  else lockActions.resumeTimer(action.id);
}
