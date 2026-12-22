import { Group, Row, SPACE, TYPE, useColors } from "@dashios/ui";
import { Text, View } from "@mirinjs/metal";
import { AppearancePreviews, CornerChoices } from "../../../settings-app/appearance.tsx";
import type { SetupContext } from "../context.ts";

/** Light, Dark, and Auto as previews, and the window corners: the same controls as Settings > Appearance. */
export function AppearancePage({ ctx }: { ctx: SetupContext }) {
  const colors = useColors();
  return (
    <>
      <Group>
        <View style={{ flexDirection: "row", height: 140, padding: SPACE.inset }}>
          <AppearancePreviews flags={ctx.flags} settings={ctx.settings} />
        </View>
      </Group>
      <Group>
        <Row stack label="Window corners" detail="How round windows are, app content included.">
          <CornerChoices settings={ctx.settings} />
        </Row>
      </Group>
      <View style={{ flexShrink: 0 }}>
        <Text style={{ fontSize: TYPE.caption.size, color: colors.textMuted }}>
          Auto turns Dark Mode on at 7 PM and off at 7 AM. The accent colour is mauve; Settings › Appearance offers nine more.
        </Text>
      </View>
    </>
  );
}
