/** Go to Page…, from a PDF page's right-click menu: a page number, the document's last page at most. A form sheet (UI-15), as Text Editor's Go to line. */

import { FormSheet, TextField, TYPE, useColors } from "@dashios/ui";
import { Text } from "@mirinjs/metal";
import { useState } from "react";

const GO_TO_PAGE_WIDTH = 300;

export function GoToPageSheet({ pages, onGo, onCancel }: { pages: number; onGo: (page: number) => void; onCancel: () => void }) {
  const colors = useColors();
  const [input, setInput] = useState("");
  const page = /^\s*\d+\s*$/.test(input) ? Number(input) : null;
  const valid = page !== null && page >= 1;
  const go = (): void => {
    if (page !== null && valid) onGo(Math.min(page, pages));
  };
  return (
    <FormSheet
      testID="go-to-page"
      title="Go to page"
      width={GO_TO_PAGE_WIDTH}
      keys={false}
      buttons={[
        { label: "Cancel", testID: "go-to-page:cancel", cancel: true, onPress: onCancel },
        { label: "Go", testID: "go-to-page:ok", kind: "primary", disabled: !valid, onPress: go },
      ]}
    >
      <Text style={{ fontSize: TYPE.secondary.size, color: colors.textMuted }}>{`A page from 1 to ${pages.toLocaleString("en-US")}.`}</Text>
      <TextField testID="go-to-page:page" value={input} onChangeText={setInput} autoFocus onSubmit={go} onKeyPress={(key) => key === "Escape" && onCancel()} />
    </FormSheet>
  );
}
