/**
 * The TV's home (docs/tv/design.md, "The home screen"; decisions.md D1708): once someone has signed in, what a remote
 * starts from. The house on top, then what plays, the apps and the screen's buttons; Back leaves a picture and a clock.
 *
 * It is clear where the wallpaper shows: the compositor draws that under it, moving or still, and none of the apps'
 * windows it covers (IPC `curtain`; decisions.md D1714). As on the login screen nothing has the host's focus: the
 * whole screen hears every key and moves one ring.
 */

import { Svg, Text, useHostProtocol, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { HOUSE, RESTART, SHUT_DOWN, SLIDERS } from "../glyphs.ts";
import { FaceBead } from "../sign-in/face.tsx";
import { Appearance, CLEAR, loginColors, MOTION, pill, useType, WEIGHT } from "../theme/index.ts";
import { Apps } from "./lib/apps.tsx";
import { TvButton } from "./lib/button.tsx";
import { HOME_BUTTONS, type TvHomeControl, useTvHome } from "./lib/home-control.ts";
import type { HomePlace, HomeRow } from "./lib/home-scenes.ts";
import { SHOWN, tvPoint } from "./lib/measures.ts";
import { Player } from "./lib/player.tsx";
import { Rest } from "./lib/rest.tsx";
import { Settings } from "./lib/settings.tsx";
import { Tiles } from "./lib/tiles.tsx";
import { TvPoints, useTv } from "./lib/unit.tsx";
import type { TvHomeButton, TvHomeProps } from "./types.ts";

const COLORS = loginColors("dark");

const BUTTONS: Readonly<Record<TvHomeButton, { glyph: string; words: string }>> = {
  settings: { glyph: SLIDERS, words: "Settings" },
  restart: { glyph: RESTART, words: "Restart" },
  shutdown: { glyph: SHUT_DOWN, words: "Shut Down" },
};

export function TvHome(props: TvHomeProps): ReactNode {
  const control = useTvHome(props);
  const { state } = control;
  return (
    <Appearance dark>
      <TvPoints unit={tvPoint(props.size)} textSize={props.textSize}>
        <View testID="tv-home-screen" onWindowKeyDown={control.onKey} style={{ flex: 1 }}>
          {state.scene === "rest" ? (
            <Rest day={props.day} time={props.time} display={props.display} tiles={props.home.tiles} prompt="" colors={COLORS} />
          ) : null}
          {state.scene === "home" ? <Board {...props} control={control} at={state.at} /> : null}
          {state.scene === "settings" ? (
            // The wash twice, as under the login's keys: a list is read line by line, and a bright print gets between.
            <View style={{ flex: 1, backgroundColor: COLORS.ground }}>
              <Settings sections={props.settings} at={state.at} time={props.time} colors={COLORS} onSection={control.onSection} onLine={control.onLine} />
            </View>
          ) : null}
        </View>
      </TvPoints>
    </Appearance>
  );
}

function Board(props: TvHomeProps & { control: TvHomeControl; at: HomePlace }): ReactNode {
  const { control, at, home, playing } = props;
  const { tv, space } = useTv();
  const eases = useHostProtocol()?.motion === true;
  const on = (row: HomeRow): number | null => (at.row === row ? at.index : null);
  const press =
    (row: HomeRow) =>
    (index: number): void =>
      control.onPress({ row, index });
  return (
    <View
      testID="tv-board"
      style={{ flex: 1, paddingVertical: tv.safe.y, flexDirection: "row", alignItems: "stretch", justifyContent: "center", backgroundColor: COLORS.ground }}
    >
      <View style={{ width: tv.row, flexDirection: "column", justifyContent: "space-between" }}>
        <Header {...props} />
        <View style={{ flexDirection: "column", gap: playing ? space.page : space.xl }}>
          {home.tiles.length > 0 ? (
            <View style={{ flexDirection: "column", gap: tv.tile.gap }}>
              <Tiles tiles={home.tiles} at={on("home")} colors={COLORS} onPress={press("home")} />
              <Tiles tiles={home.tiles} first={SHOWN.tiles} at={on("more")} colors={COLORS} onPress={press("more")} />
            </View>
          ) : (
            <NoHome />
          )}
          {playing ? <Player playing={playing} at={on("player")} colors={COLORS} onPress={press("player")} /> : null}
          <Apps
            apps={props.apps}
            first={control.firstApp}
            at={on("apps")}
            closing={on("close")}
            colors={COLORS}
            onPress={press("apps")}
            onClose={press("close")}
          />
        </View>
        <View
          testID={props.listening ? "tv-buttons-away" : "tv-buttons"}
          style={{
            flexDirection: "row",
            gap: tv.tile.gap,
            opacity: props.listening ? 0 : 1,
            top: props.listening ? tv.safe.y : 0,
            ...(eases ? { transitionMs: MOTION.base } : {}),
          }}
        >
          {HOME_BUTTONS.map((button, index) => (
            <TvButton
              key={button}
              testID={`tv-button-${button}`}
              glyph={BUTTONS[button].glyph}
              words={control.armed === button ? "Press again" : BUTTONS[button].words}
              lit={on("buttons") === index}
              colors={COLORS}
              onPress={() => press("buttons")(index)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function Header({ greeting, day, time, display, person }: TvHomeProps): ReactNode {
  const type = useType();
  const { tv, space } = useTv();
  return (
    <View testID="tv-header" style={{ flexDirection: "row", alignItems: "center", gap: space.page }}>
      <FaceBead name={person.name} picture={person.picture} size={tv.person} colors={COLORS} display={display} testID="tv-face" />
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text numberOfLines={1} style={{ fontSize: type.title.size, lineHeight: type.title.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>
          {greeting}
        </Text>
        <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted }}>{day}</Text>
      </View>
      <Text
        style={{
          fontSize: type.figure.size,
          lineHeight: type.figure.line,
          color: COLORS.ink,
          ...(display ? { fontFamily: "display" } : {}),
        }}
      >
        {time}
      </Text>
    </View>
  );
}

/** The house's place before one is connected. */
function NoHome(): ReactNode {
  const type = useType();
  const { tv, tall } = useTv();
  return (
    <View testID="tv-no-home" style={{ height: tall(tv.tile.height), flexDirection: "row", alignItems: "center", gap: tv.tile.gap, backgroundColor: CLEAR }}>
      <View
        style={{
          width: tv.tile.disc,
          height: tv.tile.disc,
          borderRadius: pill(tv.tile.disc),
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: COLORS.button,
        }}
      >
        <Svg markup={HOUSE} size={tv.tile.glyph} color={COLORS.ink} />
      </View>
      <View style={{ flex: 1, flexDirection: "column" }}>
        <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, fontWeight: WEIGHT.semibold, color: COLORS.ink }}>No home connected yet</Text>
        <Text style={{ fontSize: type.body.size, lineHeight: type.body.line, color: COLORS.muted }}>
          Lights, plugs, doors and the heating show here once Home Assistant is set up on this computer.
        </Text>
      </View>
    </View>
  );
}
