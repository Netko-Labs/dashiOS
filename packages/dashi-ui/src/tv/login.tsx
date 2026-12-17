/**
 * The TV's login screen and lock (docs/tv/design.md, "Signing in"; decisions.md D1702, D1712): read from three metres
 * and worked with four directions, Center and Back, or a keyboard. `Rest` is the clock and the home; any key frosts the
 * print and asks who is here; a face leads to the PIN or the password. In Dark, as the home is.
 *
 * Nothing on it has the host's focus: the whole screen hears every key (`onWindowKeyDown`) and moves one ring.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { FaceBead, FaceName } from "../sign-in/face.tsx";
import { SignInSheet } from "../sign-in/sheet.tsx";
import { Appearance, loginColors, useType, WEIGHT } from "../theme/index.ts";
import { systemItems, type TvControl, useTvLogin } from "./lib/control.ts";
import type { EntryState } from "./lib/entry.ts";
import { tvPoint } from "./lib/measures.ts";
import { EntryPanel } from "./lib/panel.tsx";
import { Faces } from "./lib/people.tsx";
import { Rest } from "./lib/rest.tsx";
import type { Place, RowName } from "./lib/scenes.ts";
import { SystemRow } from "./lib/system.tsx";
import { Tiles } from "./lib/tiles.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvLoginProps } from "./types.ts";

const COLORS = loginColors("dark");

export function TvLogin(props: TvLoginProps): ReactNode {
  const control = useTvLogin(props);
  const { state } = control;
  const { choices } = props.access;
  const asleep = state.scene === "rest";
  // Contrast also puts the print out of the way: across a room it is what gets between the words.
  const solid = choices.reduceTransparency || choices.increaseContrast;
  return (
    <Appearance dark>
      <TvPoints unit={props.size ? tvPoint(props.size) : 1} textSize={choices.textSize}>
        <View testID="tv-login" onWindowKeyDown={control.onKey} style={{ flex: 1 }}>
          <SignInSheet mode="dark" colors={COLORS} frosted={!asleep} solid={solid} testID="tv-sheet">
            {asleep ? (
              <Rest
                day={props.day}
                time={props.time}
                display={props.display}
                tiles={props.home.tiles}
                prompt={`Press any button to ${props.submit.toLowerCase()}`}
                colors={COLORS}
              />
            ) : (
              // The sheet's wash twice: at this size the print is as big as what is read over it.
              <View style={{ flex: 1, backgroundColor: COLORS.ground }}>
                {state.scene === "people" ? <PeopleScene {...props} control={control} at={state.at} /> : null}
                {state.scene === "entry" ? <EntryScene {...props} control={control} entry={state.entry} /> : null}
                <Corner day={props.day} time={props.time} />
              </View>
            )}
          </SignInSheet>
        </View>
      </TvPoints>
    </Appearance>
  );
}

/** The clock once the screen is awake: small, in the corner. */
function Corner({ day, time }: { day: string; time: string }): ReactNode {
  const type = useType();
  const { tv } = useTv();
  return (
    <View
      testID="tv-corner"
      style={{ position: "absolute", left: tv.safe.x, right: tv.safe.x, top: tv.safe.y, flexDirection: "row", justifyContent: "space-between" }}
    >
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, color: COLORS.muted }}>{day}</Text>
      <Text style={{ fontSize: type.heading.size, lineHeight: type.heading.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>{time}</Text>
    </View>
  );
}

function PeopleScene(props: TvLoginProps & { control: TvControl; at: Place }): ReactNode {
  const { control, at, people, home, access } = props;
  const type = useType();
  const { tv, space } = useTv();
  const on = (row: RowName): number | null => (at.row === row ? at.index : null);
  const press =
    (row: RowName) =>
    (index: number): void =>
      control.onPress({ scene: "people", at: { row, index } });
  return (
    <View
      testID="tv-people-scene"
      style={{ flex: 1, paddingVertical: tv.safe.y, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: space.xl }}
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

function EntryScene(props: TvLoginProps & { control: TvControl; entry: EntryState }): ReactNode {
  const { control, entry } = props;
  const { tv, space } = useTv();
  const person = props.people.find((each) => each.key === props.chosen);
  return (
    <EntryPanel
      head={
        <View style={{ flexDirection: "column", alignItems: "center", gap: space.inset }}>
          <FaceBead name={person?.name ?? ""} picture={person?.picture} size={tv.signing.face} colors={COLORS} display={props.display} testID="tv-face" />
          <FaceName name={person?.name ?? ""} colors={COLORS} />
        </View>
      }
      entry={entry}
      ways={control.ways}
      value={props.value}
      placeholder={props.placeholder}
      secure={props.secure}
      hint={props.hint(entry.by)}
      error={props.phase === "wrong" || props.phase === "failed"}
      submit={props.submit}
      colors={COLORS}
      onPress={(next) => control.onPress({ scene: "entry", entry: next })}
    />
  );
}
