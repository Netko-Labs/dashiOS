/**
 * The chooser's rows around the listing: Back and Up, the folder pop-up and
 * the search in the toolbar, the name field of a save, and the foot with the
 * file types, the app's choices, Cancel and Open or Save; and the question
 * a save that would replace a file asks.
 */

import { AlertSheet, Button, glyphs, PopUpButton, SPACE, Switch, TextField, ToolbarButton, useColors, useTextScale } from "@dashi/ui";
import { Text, View } from "@mirinjs/metal";
import { filterExtension, withExtension } from "../../../files/index.ts";
import { type ChooserModel, folderName } from "../../chooser-model.ts";
import { BACK, FOLDER_PLUS } from "../../glyphs.ts";
import { Omnibox } from "../../omnibox-view.tsx";
import { ViewPicker } from "../../toolbar.tsx";
import type { ChooserInput } from "./use-chooser-input.ts";
import type { OmniboxState } from "./use-omnibox.ts";

const UP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 13V3.6M3.8 7.6L8 3.4l4.2 4.2" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function ChooserLeading({ model, input }: { model: ChooserModel; input: ChooserInput }) {
  const { store } = model;
  const { files } = input;
  return (
    <>
      <ToolbarButton testID="chooser:back" glyph={BACK} tooltip="Back" disabled={!files.canBack} onPress={() => store.goBack()} />
      <ToolbarButton
        testID="chooser:up"
        glyph={UP}
        tooltip="Enclosing folder"
        disabled={files.location.kind === "folder" && files.location.path === "/"}
        onPress={() => store.goUp()}
      />
    </>
  );
}

/** The toolbar's end: the view switch, and New Folder when saving. */
export function ChooserTools({ model }: { model: ChooserModel }) {
  return (
    <>
      <ViewPicker />
      {model.canMakeFolder() && <ToolbarButton testID="chooser:new-folder" glyph={FOLDER_PLUS} tooltip="New folder" onPress={() => void model.newFolder()} />}
    </>
  );
}

/**
 * Files' omnibox in the title's place (R7, VS-8): the path as crumbs, a typed path, a search, so the
 * chooser and Files read as one browser. Its suggestions hang in the overlay.
 */
export function ChooserOmnibox({ omnibox, refocus }: { omnibox: OmniboxState; refocus: () => void }) {
  return (
    <Omnibox
      editing={omnibox.editing}
      session={omnibox.session}
      onEdit={omnibox.edit}
      onDone={() => {
        omnibox.edit(null);
        refocus();
      }}
      onSuggest={omnibox.setSuggestions}
    />
  );
}

/** A save's name field, over the listing. */
export function NameRow({ model, input }: { model: ChooserModel; input: ChooserInput }) {
  const colors = useColors();
  const { type } = useTextScale();
  // The folder the file goes to, as Save will take it (a search or Recents shows no folder of its own).
  const folder = model.saveFolder();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.m, flexShrink: 0 }}>
      <View style={{ flexShrink: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: type.body.size, color: colors.text }}>
          Save as
        </Text>
      </View>
      {/* The field takes the row's room, never less than a name's worth (it collapsed to a sliver in a row of fixed parts). */}
      <View testID="chooser:name-box" style={{ flex: 1, minWidth: 160, flexDirection: "row" }}>
        <TextField
          testID="chooser:name"
          value={input.state.name}
          autoFocus
          onChangeText={(text) => model.setName(text)}
          onSubmit={input.go}
          onKeyPress={input.fieldKeys}
        />
      </View>
      <Text
        numberOfLines={1}
        style={{ fontSize: type.secondary.size, color: colors.textMuted }}
      >{`in ${folderName(folder, model.home)}`}</Text>
    </View>
  );
}

/** What is wrong with what was typed or chosen: a line in red's ink over the listing (PA-6, CO-7). */
export function ProblemNote({ problem }: { problem: string }) {
  const colors = useColors();
  const { type } = useTextScale();
  return (
    <View testID="chooser:problem" accessibilityRole="alert">
      <Text style={{ fontSize: type.secondary.size, color: colors.error }}>{problem}</Text>
    </View>
  );
}

export function ChooserFooter({ model, input, cancel }: { model: ChooserModel; input: ChooserInput; cancel: () => void }) {
  const colors = useColors();
  const { request } = model;
  const { state } = input;
  const saving = request.mode === "save";
  const acceptLabel = request.acceptLabel ?? (request.mode === "open" ? (request.directory ? "Choose" : "Open") : "Save");
  const filterOptions = request.filters.map((filter, index) => ({ value: index, label: filter.name }));
  const { type } = useTextScale();
  const filterIndex = state.filter ? Math.max(0, request.filters.indexOf(state.filter)) : 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.inset, flexShrink: 0, minWidth: 0 }}>
      {filterOptions.length > 1 && (
        // File types are a list of unknown length: a pop-up button (UI-2).
        <PopUpButton
          testID="chooser:filter"
          options={filterOptions}
          value={filterIndex}
          onChange={(index) => {
            const filter = request.filters[index] ?? null;
            model.setFilter(filter);
            if (saving && state.name !== "") model.setName(withExtension(state.name, filterExtension(filter)));
          }}
        />
      )}
      {request.choices.map((choice) =>
        choice.options.length === 0 ? (
          <View key={choice.id} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.s, flexShrink: 0 }}>
            <Switch
              testID={`chooser:choice:${choice.id}`}
              on={state.choices[choice.id] === "true"}
              onChange={(on) => model.setChoice(choice.id, on ? "true" : "false")}
            />
            <Text style={{ fontSize: type.secondary.size, color: colors.text }}>{choice.label}</Text>
          </View>
        ) : (
          <PopUpButton
            key={choice.id}
            testID={`chooser:choice:${choice.id}`}
            options={choice.options.map((option) => ({ value: option.id, label: option.label }))}
            value={state.choices[choice.id] ?? choice.initial}
            onChange={(value) => model.setChoice(choice.id, value)}
          />
        ),
      )}
      <View style={{ flex: 1 }} />
      <Button label="Cancel" testID="chooser:cancel" onPress={cancel} />
      <Button label={acceptLabel} testID="chooser:accept" primary onPress={input.go} />
    </View>
  );
}

/** Replacing is a question, with the safe answer the default and Replace in ume (UI-6). */
export function ReplaceQuestion({ model, input, path }: { model: ChooserModel; input: ChooserInput; path: string }) {
  return (
    <AlertSheet
      testID="chooser:replace"
      glyph={glyphs.WARNING}
      tone="danger"
      question={`“${path.split("/").pop()}” already exists in ${folderName(path.slice(0, path.lastIndexOf("/")) || "/", model.home)}.`}
      message="Replacing it overwrites what’s in it."
      buttons={[
        { label: "Cancel", testID: "chooser:replace:cancel", onPress: () => model.dismiss(), cancel: true, isDefault: true },
        {
          label: "Replace",
          testID: "chooser:replace:ok",
          kind: "danger",
          onPress: () => {
            model.confirmReplace();
            input.go();
          },
        },
      ]}
    />
  );
}
