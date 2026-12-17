/**
 * The sheet polkit's authentication agent shows: what wants to happen, who
 * will authenticate, their password or PIN, Cancel and OK. The alert frame (UI-5)
 * on its own surface, like the Wi-Fi password sheet, and like it holds the
 * keyboard until answered; Enter answers and Esc cancels (the field takes
 * both while it has the keyboard, the sheet's keys otherwise).
 */

import {
  ALERT_TILE,
  AlertSheet,
  LOCK,
  loginColors,
  MoreButton,
  PinPad,
  pinPadHeight,
  Segmented,
  SignInKeys,
  type SignInKeysControl,
  SPACE,
  signInKeysRoom,
  TextField,
  TextLink,
  TYPE,
  useColors,
  useSignInKeys,
  WEIGHT,
} from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { type ReactNode, useState } from "react";
import { sheetSurfaceWidth } from "../../menus/sheets.tsx";
import { AppIcon } from "../../shared/apps/index.ts";
import type { RemoteScreen } from "../types.ts";
import { type DetailRow, HINT, PIN_HINT, type SheetActions, type SheetState, type SheetStore, useSheet } from "./model.ts";

/** Users offered to choose from; polkitd rarely lists more than a few. */
const MAX_USERS = 4;
/** Characters of the question that fit on a line beside the tile, with room for words that wrap early. */
const LINE_CHARS = 36;
/** The rest of the sheet with room for its shadow, and what a line of the question adds (measured). */
const BASE_HEIGHT = 300;
const LINE_HEIGHT = TYPE.body.line;

/** For each detail row: a label line, and the value's lines at this many characters a line. */
const DETAIL_VALUE_CHARS = 44;
const DETAIL_GAP = SPACE.s;

/** What the open "Details" list adds to the sheet. */
export function detailsHeight(rows: readonly DetailRow[]): number {
  return rows.reduce((sum, row) => sum + TYPE.caption.line + TYPE.secondary.line * Math.ceil(row.value.length / DETAIL_VALUE_CHARS) + DETAIL_GAP, 0);
}

/**
 * The overlay's size for a request: the sheet grows a line for each line of
 * the question (`MAX_MESSAGE` keeps that bounded). The surface cannot resize,
 * so it is made as tall as the sheet gets with the digits and "Details" open; the sheet stays
 * centred in it and the rest is empty.
 */
export function sheetSize(state: Pick<SheetState, "message" | "details" | "pin">): { width: number; height: number } {
  const lines = Math.max(1, Math.ceil(state.message.length / LINE_CHARS));
  return { width: sheetSurfaceWidth(), height: BASE_HEIGHT + LINE_HEIGHT * lines + detailsHeight(state.details) + (state.pin ? pinPadHeight() : 0) };
}

/** Who to authenticate as, when more than one person may: one of a few (R3). */
function Users({ users, chosen, onPick }: { users: SheetState["users"]; chosen: SheetState["user"]; onPick: SheetActions["pick"] }) {
  const shown = users.slice(0, MAX_USERS);
  return (
    <Segmented
      testID="polkit-users"
      options={shown.map((user) => ({ value: user.uid, label: user.label }))}
      value={chosen ?? shown[0]?.uid ?? 0}
      onChange={onPick}
    />
  );
}

function Details({ rows }: { rows: SheetState["details"] }) {
  const colors = useColors();
  return (
    <View testID="polkit-details" style={{ flexDirection: "column", gap: DETAIL_GAP }}>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "column" }}>
          <Text style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, color: colors.textMuted }}>{row.label}</Text>
          <Text style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, color: colors.text }}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

interface AnswerProps {
  state: SheetState;
  byPin: boolean;
  typed: string;
  onType: (text: string) => void;
  onAnswer: (answer: string) => void;
  onCancel: () => void;
  /** On a TV the screen has the keyboard, not the field: the keys on it type. */
  byKeys: boolean;
}

/** What is typed: a PIN's digits, or the password in a field (or whatever else PAM asks for). */
function Answer({ state, byPin, byKeys, typed, onType, onAnswer, onCancel }: AnswerProps) {
  const colors = useColors();
  // The line under it keeps its place when there is nothing to say, so the sheet does not jump.
  const status = state.phase === "checking" ? "Checking…" : (state.notice?.text ?? " ");
  const failed = state.notice?.kind === "error" && state.phase !== "checking";
  if (!byPin) {
    return (
      <TextField
        testID="polkit-password"
        value={typed}
        autoFocus={!byKeys}
        secure={!state.echo}
        placeholder={state.prompt}
        onChangeText={onType}
        onSubmit={() => onAnswer(typed)}
        onKeyPress={(key) => key === "Escape" && onCancel()}
        message={status}
        invalid={failed}
      />
    );
  }
  return (
    <View style={{ flexDirection: "column", alignItems: "center", gap: SPACE.m }}>
      <PinPad testID="polkit-pin" value={typed} busy={state.phase !== "prompt"} onChangeValue={onType} onSubmit={onAnswer} onCancel={onCancel} />
      <View testID="polkit-pin-status">
        <Text style={{ fontSize: TYPE.caption.size, lineHeight: TYPE.caption.line, color: failed ? colors.error : colors.textMuted }}>{status}</Text>
      </View>
    </View>
  );
}

export interface PolkitSheetProps {
  store: SheetStore;
  actions: SheetActions;
  /** On a TV: the screen the sheet's surface covers, with the keys a remote types with at its foot. */
  remote?: Pick<RemoteScreen, "height">;
}

export function PolkitSheet({ store, actions, remote }: PolkitSheetProps) {
  const state = useSheet(store);
  const [typed, setTyped] = useState("");
  const [byPassword, setByPassword] = useState(false);
  const current = state.users.find((user) => user.uid === state.user);
  // A question that isn't for a secret (a one-time code) has no PIN.
  const byPin = state.pin && !state.echo && !byPassword;
  const canAnswer = state.phase === "prompt" && typed !== "";
  const answer = (text: string) => {
    if (state.phase !== "prompt" || text === "") return;
    actions.submit(text);
    setTyped("");
  };
  const other = () => {
    setTyped("");
    setByPassword(byPin);
  };
  const keys = useSignInKeys({ value: typed, onChangeText: setTyped, onSubmit: () => answer(typed), always: true });
  const byKeys = remote !== undefined && !byPin;
  const sheet = (
    <AlertSheet
      testID="polkit-sheet"
      place="screen"
      question={state.message}
      message={byPin ? PIN_HINT : HINT}
      glyph={LOCK}
      // The digits take Return and Esc themselves, and so do a remote's keys.
      keys={!byPin && !byKeys}
      {...(state.icon ? { icon: <AppIcon source={state.icon} style={{ width: ALERT_TILE.size, height: ALERT_TILE.size }} /> } : {})}
      {...(state.pin ? { footer: <TextLink testID="polkit-other" label={byPin ? "Use password" : "Use PIN"} onPress={other} /> } : {})}
      buttons={[
        { label: "Cancel", testID: "polkit-cancel", onPress: actions.cancel, cancel: true },
        // The digits have an OK of their own.
        ...(byPin ? [] : [{ label: "OK", testID: "polkit-ok", onPress: () => answer(typed), kind: "primary" as const, disabled: !canAnswer }]),
      ]}
    >
      {state.users.length > 1 ? (
        <Users users={state.users} chosen={state.user} onPick={actions.pick} />
      ) : (
        <View testID="polkit-user">
          <UserName name={current?.label ?? ""} />
        </View>
      )}
      <Answer state={state} byPin={byPin} byKeys={byKeys} typed={typed} onType={setTyped} onAnswer={answer} onCancel={actions.cancel} />
      <MoreButton testID="polkit-details-toggle" open={state.detailsOpen} more="Details" less="Hide details" onPress={actions.toggleDetails} />
      {state.detailsOpen && <Details rows={state.details} />}
    </AlertSheet>
  );
  if (!byKeys) return sheet;
  return (
    <RemoteFrame control={keys} height={remote.height} onCancel={actions.cancel}>
      {sheet}
    </RemoteFrame>
  );
}

function UserName({ name }: { name: string }) {
  const colors = useColors();
  return <Text style={{ fontSize: TYPE.secondary.size, lineHeight: TYPE.secondary.line, fontWeight: WEIGHT.semibold, color: colors.text }}>{name}</Text>;
}

/** The sheet over a remote's keys: the screen hears the remote, and Back with nothing typed cancels. */
function RemoteFrame({ control, height, onCancel, children }: { control: SignInKeysControl; height: number; onCancel: () => void; children: ReactNode }) {
  const colors = loginColors("dark");
  return (
    <View testID="polkit-remote" onWindowKeyDown={(key) => void (control.onKey(key) || onCancel())} style={{ flex: 1, backgroundColor: colors.ground }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: height - signInKeysRoom(height) }}>{children}</View>
      <SignInKeys control={control} colors={colors} screen={height} submit="OK" />
    </View>
  );
}
