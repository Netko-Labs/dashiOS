/**
 * The login screen's second step (LK-13, decisions.md D1832), over the sheet: the day and the time in the top corners,
 * who signs in over the field in the middle, Back at the bottom left, Accessibility and power at the bottom right. Tab
 * goes from the field to its eye, Accessibility, power, Back, then the others (LK-5): the tree is in that order.
 */

import { Text, View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { CHEVRON_LEFT } from "../glyphs.ts";
import { LoginChip } from "../login-parts.tsx";
import { LOGIN_SCREEN, type LoginColors, pill, WEIGHT } from "../theme/index.ts";
import { AccessBead } from "./access.tsx";
import { type BeadMenu, GlassBead } from "./bead.tsx";
import { SignInField } from "./field.tsx";
import { RingContext, useRingHolder, useRingReport } from "./lib/ring.ts";
import type { LoginUnit } from "./lib/unit.ts";
import { UserPicker } from "./picker.tsx";
import { PowerBead } from "./power.tsx";
import type { LoginScreenProps } from "./types.ts";

const { signIn } = LOGIN_SCREEN;

export type LoginMenu = "access" | "power";

interface AskProps extends LoginScreenProps {
  colors: LoginColors;
  unit: LoginUnit;
  screen: { width: number; height: number };
  opacity: number;
  /** Which bead's menu is open: one at a time. */
  menu: LoginMenu | null;
  onMenu: (menu: LoginMenu | null) => void;
  onEscape: () => void;
}

/** The middle block's parts, from its top (it stands in the screen's middle). */
function blockTops(unit: LoginUnit, height: number): { picker: number; field: number } {
  const picker = Math.max(0, (height - unit.at(signIn.block)) / 2);
  return { picker, field: picker + unit.at(signIn.picker + signIn.fieldAbove) };
}

export function LoginAsk(props: AskProps): ReactNode {
  const { colors, unit, screen } = props;
  const tops = blockTops(unit, screen.height);
  const { holder, heard } = useRingHolder();
  return (
    <RingContext value={heard}>
      <View testID="login-ask" style={{ position: "absolute", left: 0, top: 0, width: screen.width, height: screen.height, opacity: props.opacity }}>
        <Corners {...props} />
        <Middle {...props} top={tops.field} ringElsewhere={holder !== null || props.menu !== null} />
        {props.menu ? (
          <View
            testID="login-menu-away"
            onPress={() => props.onMenu(null)}
            style={{ position: "absolute", left: 0, top: 0, width: screen.width, height: screen.height }}
          />
        ) : null}
        <Beads {...props} />
        <UserPicker
          people={props.people}
          chosen={props.chosen}
          onChoose={props.onChoose}
          colors={colors}
          display={props.display}
          unit={unit}
          width={screen.width}
          top={tops.picker}
          still={props.still ?? false}
        />
      </View>
    </RingContext>
  );
}

function Corners({ day, time, colors, unit }: AskProps) {
  const words = unit.words(signIn.corner);
  return (
    <View
      style={{
        position: "absolute",
        left: unit.at(signIn.side),
        right: unit.at(signIn.side),
        top: unit.at(signIn.edge),
        flexDirection: "row",
        justifyContent: "space-between",
      }}
    >
      <Text style={{ ...words, color: colors.muted }}>{day}</Text>
      <Text style={{ ...words, fontWeight: WEIGHT.semibold, color: colors.ink }}>{time}</Text>
    </View>
  );
}

/** The field, the line under it, and under that the session to start. */
function Middle({ colors, unit, top, ringElsewhere, ...props }: AskProps & { top: number; ringElsewhere: boolean }) {
  const { field } = signIn;
  const error = props.error ?? false;
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top, flexDirection: "column", alignItems: "center" }}>
      <SignInField
        value={props.value}
        onChangeText={props.onChangeText}
        onSubmit={props.onSubmit}
        onEscape={props.onEscape}
        colors={colors}
        placeholder={props.placeholder ?? "Password"}
        secure={props.secure ?? true}
        wrong={error}
        checking={props.checking ?? false}
        waiting={props.value === ""}
        ringElsewhere={ringElsewhere}
        action="Log in"
        width={unit.at(field.width)}
        size={{
          height: unit.grown(field.height),
          radius: pill(unit.grown(field.height)),
          padding: unit.at(field.padding),
          words: unit.grown(field.words),
          go: unit.grown(field.go),
          arrow: unit.grown(field.glyph),
          eye: unit.grown(field.glyph),
          ring: unit.at(field.ring),
        }}
      />
      <View
        testID="login-hint"
        accessibilityLiveRegion={error ? "assertive" : "polite"}
        style={{ marginTop: unit.at(signIn.hintAbove), flexDirection: "column", alignItems: "center" }}
      >
        <Text style={{ ...unit.words(signIn.hint), color: error ? colors.wrong : colors.muted }}>{props.hint}</Text>
        {props.session ? <SessionChip {...props.session} colors={colors} unit={unit} /> : null}
      </View>
    </View>
  );
}

function SessionChip({ name, onNext, colors, unit }: { name: string; onNext: () => void; colors: LoginColors; unit: LoginUnit }) {
  const { height, padding, words } = signIn.chip;
  const ring = useRingReport("login-session");
  return (
    <View style={{ marginTop: unit.at(signIn.chipAbove) }}>
      <LoginChip
        testID="login-session"
        {...ring}
        label={name}
        accessibilityLabel={`Session: ${name}`}
        onPress={onNext}
        colors={colors}
        size={{ height: unit.grown(height), padding: unit.grown(padding), above: 0, ...unit.words(words) }}
      />
    </View>
  );
}

function Beads({ colors, unit, access, onPower, onBack, menu, onMenu }: AskProps) {
  const opened = (which: LoginMenu): BeadMenu => ({ isOpen: menu === which, onToggle: () => onMenu(menu === which ? null : which) });
  const size = { bead: unit.at(signIn.bead), glyph: unit.at(signIn.beadGlyph), ground: colors.button };
  const side = unit.at(signIn.side);
  const bottom = unit.at(signIn.edge);
  return (
    <>
      <View style={{ position: "absolute", right: side, bottom, flexDirection: "row", alignItems: "flex-end", gap: unit.at(signIn.beadGap) }}>
        {access ? <AccessBead choices={access.choices} onChange={access.onChange} colors={colors} size={size} menu={opened("access")} /> : null}
        {onPower ? <PowerBead onPower={onPower} colors={colors} size={size} menu={opened("power")} /> : null}
      </View>
      <View style={{ position: "absolute", left: side, bottom }}>
        <GlassBead testID="login-back" glyph={CHEVRON_LEFT} label="Back" onPress={onBack} colors={colors} size={size} />
      </View>
    </>
  );
}
