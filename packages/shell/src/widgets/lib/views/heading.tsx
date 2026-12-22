/** A system app's v2 tile on Paper, rendered at the current scale and appearance. */
import { SPACE } from "@dashios/ui";
import { View } from "@mirinjs/metal";
import type { ReactNode } from "react";
import { DashiIcon } from "../../../shared/icons/index.ts";
import { Title } from "../../parts.tsx";

const ICON = 23;

export function WidgetHeading({ app, title, end }: { app?: "calendar" | "activity-monitor" | "timer" | "notes" | "agents"; title: string; end?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", height: SPACE.xl, gap: SPACE.s }}>
      {app && (
        <View style={{ width: ICON, height: ICON, flexShrink: 0 }}>
          <DashiIcon name={app} host="dock" size={ICON} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
        <Title max={app === "calendar" ? 22 : 14}>{title}</Title>
      </View>
      {end}
    </View>
  );
}
