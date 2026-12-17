/**
 * The login screen on a TV (docs/tv/design.md, "Signing in"; decisions.md D1702): three scenes over one print, worked
 * with a remote's four directions, Center and Back, or a keyboard. `Rest` is the clock and the home; any key frosts the
 * print and asks who is here; a face leads to the keys. In Dark, as the desktop's: nobody has chosen a mode yet.
 *
 * Nothing on it has the host's focus: the whole screen hears every key (`onWindowKeyDown`) and moves one ring.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { FaceBead, FaceName } from "../sign-in/face.tsx";
import { SignInSheet } from "../sign-in/sheet.tsx";
import { Appearance, type LoginColors, loginColors, SPACE, useType, WEIGHT } from "../theme/index.ts";
import { systemItems, type TvControl, useTvLogin } from "./lib/control.ts";
import { TvField } from "./lib/field.tsx";
import { Keys } from "./lib/keys.tsx";
import type { KeysState } from "./lib/keys-grid.ts";
import { TV } from "./lib/measures.ts";
import { Faces } from "./lib/people.tsx";
import { Rest } from "./lib/rest.tsx";
import type { Place, RowName } from "./lib/scenes.ts";
import { SystemRow } from "./lib/system.tsx";
import { Tiles } from "./lib/tiles.tsx";
import type { TvLoginProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvLogin(props: TvLoginProps): ReactNode {
  const control = useTvLogin(props);
  const { state } = control;
  const asleep = state.scene === "rest";
  return (
    <Appearance dark>
      <View testID="tv-login" onWindowKeyDown={control.onKey} style={{ flex: 1 }}>
        <SignInSheet mode="dark" colors={COLORS} frosted={!asleep} solid={props.access.choices.reduceTransparency} testID="tv-sheet">
          {asleep ? <Rest day={props.day} time={props.time} display={props.display} tiles={props.home.tiles} colors={COLORS} /> : null}
          {asleep ? null : (
            // The sheet's wash twice: at this size the print is as big as what is read over it.
            <View style={{ flex: 1, backgroundColor: COLORS.ground }}>
              {state.scene === "people" ? <PeopleScene {...props} control={control} at={state.at} /> : null}
              {state.scene === "keys" ? <KeysScene {...props} control={control} keys={state.keys} /> : null}
              <Corner day={props.day} time={props.time} />
            </View>
          )}
        </SignInSheet>
      </View>
    </Appearance>
  );
}

/** The clock once the screen is awake: small, in the corner. */
function Corner({ day, time }: { day: string; time: string }): ReactNode {
  const type = useType();
  return (
    <View
      testID="tv-corner"
      style={{ position: "absolute", left: TV.safe.x, right: TV.safe.x, top: TV.safe.y, flexDirection: "row", justifyContent: "space-between" }}
    >
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, color: COLORS.muted }}>{day}</Text>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>{time}</Text>
    </View>
  );
}

function PeopleScene(props: TvLoginProps & { control: TvControl; at: Place }): ReactNode {
  const { control, at, people, home, access } = props;
  const type = useType();
  const on = (row: RowName): number | null => (at.row === row ? at.index : null);
  const press =
    (row: RowName) =>
    (index: number): void =>
      control.onPress({ scene: "people", at: { row, index } });
  return (
    <View
      testID="tv-people-scene"
      style={{ flex: 1, paddingVertical: TV.safe.y, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: SPACE.xl }}
    >
      <Text style={{ fontSize: type.figure.size, lineHeight: type.figure.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
        {people.length > 0 ? "Welcome home" : "Nobody has an account here"}
      </Text>
      <Faces people={people} centre={control.person} at={on("people")} colors={COLORS} display={props.display} onPress={press("people")} />
      <Tiles tiles={home.tiles} at={on("home")} colors={COLORS} onPress={press("home")} />
      <SystemRow
        items={systemItems(access.switches)}
        choices={access.choices}
        armed={control.armed}
        at={on("system")}
        colors={COLORS}
        onPress={press("system")}
      />
    </View>
  );
}

function KeysScene(props: TvLoginProps & { control: TvControl; keys: KeysState }): ReactNode {
  const { control, keys } = props;
  const person = props.people.find((each) => each.key === props.chosen);
  return (
    <View
      testID="tv-keys-scene"
      style={{ flex: 1, paddingHorizontal: TV.safe.x, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.xl }}
    >
      <View style={{ flex: 1, flexDirection: "column", alignItems: "center", gap: SPACE.page }}>
        <FaceBead name={person?.name ?? ""} picture={person?.picture} size={TV.signing.face} colors={COLORS} display={props.display} testID="tv-face" />
        <FaceName name={person?.name ?? ""} colors={COLORS} />
        <TvField value={props.value} placeholder={props.placeholder} secure={props.secure} wrong={props.phase === "wrong"} colors={COLORS} />
        <Hint words={props.hint} error={props.phase === "wrong" || props.phase === "failed"} colors={COLORS} />
      </View>
      <Keys state={keys} colors={COLORS} onPress={(row, column) => control.onPress({ scene: "keys", keys: { ...keys, row, column } })} />
    </View>
  );
}

function Hint({ words, error, colors }: { words: string; error: boolean; colors: LoginColors }): ReactNode {
  const type = useType();
  return (
    <View testID="tv-hint" accessibilityLiveRegion={error ? "assertive" : "polite"} style={{ width: TV.signing.width, minHeight: type.heading.line * 2 }}>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, textAlign: "center", color: error ? colors.wrong : colors.muted }}>
        {words}
      </Text>
    </View>
  );
}
