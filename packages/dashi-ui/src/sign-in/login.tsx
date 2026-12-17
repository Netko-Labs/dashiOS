/**
 * The login screen (LK-3, decisions.md D986): the lock's reach state with everyone in the people list, in Dark
 * (nobody has signed in to choose a mode), over the wallpaper. The ink clock and the date at the top, the person
 * signing in and the field in the middle, the people at the bottom left, power at the bottom right; the other
 * screens show the sheet and the clock alone (`LoginBackdrop`). It only shows: greetd's questions and power
 * are the greeter's.
 */

import { View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { Appearance, LOCK_SCREEN, type LoginColors, loginColors } from "../theme/index.ts";
import { AccessBead, type AccessChoices, type AccessSwitch } from "./access.tsx";
import { InkClock, inkClockTop } from "./clock.tsx";
import { SIGN_IN_KEYS, SignInKeys, useSignInKeys } from "./lib/keys.tsx";
import { SignInMiddle } from "./middle.tsx";
import { PeopleList, type Person } from "./people.tsx";
import { type PowerAction, PowerBead } from "./power.tsx";
import { SignInSheet } from "./sheet.tsx";

export interface LoginScreenProps {
  /** The clock, formatted by the host ("Tuesday, December 1", "9:41"). */
  day: string;
  time: string;
  /** The host draws Inter Display. */
  display: boolean;
  /** Who is signing in. */
  name: string;
  picture?: string | undefined;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  /** Hide what is typed (a password); default true. */
  secure?: boolean;
  /** The line under the field; `error` paints it in red's ink. */
  hint: string;
  error?: boolean;
  /** Under the line: the session to start. */
  below?: ReactNode;
  /** Everyone who can sign in, at the bottom left (shown with two or more). */
  people?: readonly Person[];
  chosen?: string | null;
  onChoose?: (key: string) => void;
  onPower?: (what: PowerAction) => void;
  /** Accessibility's bead (D1164): what it holds now, a change to it, and the switches that act here; the host decides what a change does. */
  access?: { choices: AccessChoices; onChange: (change: Partial<AccessChoices>) => void; switches?: readonly AccessSwitch[] };
  /** Reduce Transparency: the sheet solid (LK-12). */
  solid?: boolean;
  mode?: "light" | "dark";
  /** Keys on the screen, for a remote: directions, a button and Back are enough to sign in (lib/keys.tsx). */
  keys?: boolean;
}

const { reach } = LOCK_SCREEN;

/** The screen's size, measured: where everything goes. */
function useMeasured(): [{ width: number; height: number }, (bounds: { width: number; height: number }) => void] {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return [size, (bounds) => setSize({ width: bounds.width, height: bounds.height })];
}

export function LoginScreen(props: LoginScreenProps): ReactNode {
  const mode = props.mode ?? "dark";
  const colors = loginColors(mode);
  const [size, measure] = useMeasured();
  const field = {
    value: props.value,
    onChangeText: props.onChangeText,
    onSubmit: props.onSubmit,
    placeholder: props.placeholder ?? "Password",
    secure: props.secure ?? true,
    wrong: props.error ?? false,
    // The keys on screen type for it: they keep the keyboard, so the directions reach them.
    autoFocus: props.keys !== true,
  };
  const keys = useSignInKeys({ ...props, people: props.people ?? [], chosen: props.chosen ?? null });
  return (
    <Appearance dark={mode === "dark"}>
      <View testID="login-screen" onLayout={measure} style={{ flex: 1 }}>
        <SignInSheet mode={mode} colors={colors} frosted solid={props.solid === true}>
          {size.height > 0 ? (
            <>
              <View style={{ position: "absolute", left: 0, right: 0, top: inkClockTop(reach.clockTop * size.height), alignItems: "center" }}>
                <InkClock day={props.day} time={props.time} height={reach.clock} color={colors.ink} display={props.display} />
              </View>
              <View style={{ position: "absolute", left: 0, right: 0, top: reach.faceTop * size.height, alignItems: "center" }}>
                <SignInMiddle
                  name={props.name}
                  picture={props.picture}
                  display={props.display}
                  colors={colors}
                  field={field}
                  hint={props.hint}
                  error={props.error ?? false}
                  below={props.below}
                />
              </View>
              {/* Tab goes from the field to Accessibility, power, then the people (LK-5): the tree is in that order. */}
              <Beads {...props} colors={colors} />
              {props.people && props.onChoose ? (
                <View style={{ position: "absolute", left: reach.beadInset, bottom: reach.beadInset }}>
                  <PeopleList
                    people={props.people}
                    chosen={props.chosen ?? null}
                    onChoose={props.onChoose}
                    colors={colors}
                    display={props.display}
                    ringed={props.keys ? keys.state.person : null}
                  />
                </View>
              ) : null}
              {props.keys ? (
                <View style={{ position: "absolute", left: 0, right: 0, bottom: SIGN_IN_KEYS.foot * size.height, alignItems: "center" }}>
                  <SignInKeys control={keys} colors={colors} />
                </View>
              ) : null}
            </>
          ) : null}
        </SignInSheet>
      </View>
    </Appearance>
  );
}

/** Accessibility and power, at the bottom right. */
function Beads({ onPower, access, colors }: Pick<LoginScreenProps, "onPower" | "access"> & { colors: LoginColors }): ReactNode {
  if (!onPower && !access) return null;
  return (
    <View
      style={{
        position: "absolute",
        right: reach.beadInset,
        bottom: reach.beadInset,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: reach.beadGap,
      }}
    >
      {access ? (
        <AccessBead choices={access.choices} onChange={access.onChange} colors={colors} {...(access.switches ? { switches: access.switches } : {})} />
      ) : null}
      {onPower ? <PowerBead onPower={onPower} colors={colors} /> : null}
    </View>
  );
}

/** Every other screen of the login screen: the sheet and the ink clock, at the same place (LK-3, MS-6). */
export function LoginBackdrop({ day, time, display, testID = "login-backdrop" }: { day: string; time: string; display: boolean; testID?: string }): ReactNode {
  const colors = loginColors("dark");
  const [size, measure] = useMeasured();
  return (
    <Appearance dark>
      <View testID={testID} onLayout={measure} style={{ flex: 1 }}>
        <SignInSheet mode="dark" colors={colors} frosted>
          {size.height > 0 ? (
            <View style={{ position: "absolute", left: 0, right: 0, top: inkClockTop(reach.clockTop * size.height), alignItems: "center" }}>
              <InkClock day={day} time={time} height={reach.clock} color={colors.ink} display={display} />
            </View>
          ) : null}
        </SignInSheet>
      </View>
    </Appearance>
  );
}
