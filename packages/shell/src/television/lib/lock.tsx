/**
 * The lock on a TV (docs/tv/design.md, "Signing in"; decisions.md D1712): the login screen's own three scenes, with the
 * house, the PIN or the password, and what the person chose for their eyes. Another screen is only covered.
 */

import { type Home, tilesShown } from "@dashi/home";
import { isPin } from "@dashi/ui";
import { TV_TEXT_SIZE, type TvAnswer, TvLogin, type TvPhase } from "@dashi/ui/tv";
import { View } from "@mirinjs/metal";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import type { LockFace, LockLooks } from "../../lock/index.ts";
import type { PinState, SignIn } from "../../shared/accounts/index.ts";
import { formatLongDay, useClockPrefs, useMinuteClock, usesHour24 } from "../../shared/time/index.ts";
import { lockTime, useClockDisplay } from "../../widgets/index.ts";

export interface TvLockNeeds {
  home: Pick<Home, "subscribe" | "get" | "act">;
  signIn: Pick<SignIn, "unlocks">;
  /** The person's PIN, as it is now. */
  pin: () => PinState;
}

/** The lock's only person. */
const ME = "me";

/** What is typed, and what became of it. */
function useAnswer({ onSubmit, waitMs }: LockFace) {
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<TvPhase>("asking");
  const submit = async (): Promise<void> => {
    if (phase === "busy" || value === "") return;
    setPhase("busy");
    const wait = waitMs();
    if (wait > 0) await Bun.sleep(wait);
    const verdict = await onSubmit(value);
    // Busy or too soon: what was typed stays, to be tried again.
    if (verdict === "busy" || verdict === "wait") return setPhase("asking");
    setValue("");
    setPhase(verdict === "right" ? "asking" : "wrong");
  };
  const type = (text: string): void => {
    setValue(text);
    if (text !== "" && phase === "wrong") setPhase("asking");
  };
  return { value, phase, submit, type };
}

export function lockHint(phase: TvPhase, by: TvAnswer, pin: PinState): string {
  if (phase === "busy") return "Checking…";
  if (pin === "off") return "Too many wrong PINs. Use your password to turn the PIN back on.";
  const what = by === "pin" ? "PIN" : "password";
  return phase === "wrong" ? `Wrong ${what}. Try again.` : `Enter your ${what}`;
}

export function TvLock({ face, home, pin }: { face: LockFace } & TvLockNeeds): ReactNode {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const now = useMinuteClock();
  const prefs = useClockPrefs();
  const display = useClockDisplay();
  const choices = useSyncExternalStore(face.access.subscribe, face.access.get);
  const tiles = tilesShown(useSyncExternalStore(home.subscribe, home.get));
  const { value, phase, submit, type } = useAnswer(face);
  // Read again with each answer: the fifth wrong one turns it off.
  const state = pin();
  return (
    <View testID="tv-lock" onLayout={({ width, height }) => setSize({ width, height })} style={{ flex: 1 }}>
      {face.main && size ? (
        <TvLogin
          size={size}
          day={formatLongDay(now, prefs)}
          time={lockTime(now.getTime(), usesHour24(prefs))}
          display={display}
          people={[{ key: ME, name: face.name, picture: face.picture, pin: state === "set" }]}
          chosen={ME}
          onChoose={() => {}}
          value={value}
          onChangeText={type}
          onSubmit={() => void submit()}
          placeholder="Password"
          secure
          submit="Unlock"
          hint={(by) => lockHint(phase, by, state)}
          phase={phase}
          home={{ tiles, onAct: home.act }}
          onPower={face.onPower}
          access={{
            choices: { ...choices, textSize: Math.max(TV_TEXT_SIZE.least, choices.textSize) },
            onChange: face.onAccess,
            switches: ["increaseContrast"],
          }}
        />
      ) : null}
    </View>
  );
}

/** A PIN is dashi-signin's to check; a password that is right turns one that was turned off back on. */
export function tvLock(needs: TvLockNeeds): LockLooks {
  return {
    draw: (face) => <TvLock face={face} {...needs} />,
    check: async (answer, isPassword) => {
      if (isPin(answer) && needs.pin() === "set" && (await needs.signIn.unlocks(answer).catch(() => false))) return true;
      if (!(await isPassword(answer))) return false;
      if (needs.pin() === "off") void needs.signIn.unlocks(answer).catch(() => false);
      return true;
    },
  };
}
