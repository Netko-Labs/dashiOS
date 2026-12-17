/** Seven equal day targets on a widget's paper. The caller supplies local dates and the calendar's disc colour. */
import { Text, View } from "@mirinjs/metal";
import { useControlState } from "./control-state.tsx";
import { CLEAR, RADIUS, SPACE, useColors, useTextScale, WEIGHT } from "./theme/index.ts";

export interface WeekDay {
  id: string;
  label: string;
  weekday: string;
  date: string;
  today: boolean;
}

interface WeekProps {
  days: readonly WeekDay[];
  selected: string;
  disc: string;
  onDisc: string;
  onSelect?: (id: string) => void;
}

const DAY_HEIGHT = 46;

function Day({ day, selected, disc, onDisc, onSelect }: { day: WeekDay } & Omit<WeekProps, "days">) {
  const colors = useColors();
  const { type } = useTextScale();
  const state = useControlState({ disabled: !onSelect });
  const active = day.id === selected;
  return (
    <View
      testID={`week:${day.id}`}
      accessibilityLabel={day.label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      focusable={!!onSelect}
      data-focused={state.focused}
      onPress={onSelect ? () => onSelect(day.id) : undefined}
      onPointer={onSelect ? state.onPointer : undefined}
      style={{
        flex: 1,
        height: DAY_HEIGHT,
        borderRadius: RADIUS.card,
        alignItems: "center",
        justifyContent: "center",
        gap: SPACE.xxs,
        backgroundColor: active ? disc : state.pressed ? colors.pressed : CLEAR,
        hoverBackgroundColor: active ? disc : colors.button,
        focusRingColor: colors.focusRing,
      }}
    >
      <Text style={{ textAlign: "center", fontSize: type.panel.micro.size, fontWeight: WEIGHT.semibold, color: active ? onDisc : colors.textMuted }}>
        {day.weekday}
      </Text>
      <Text style={{ fontSize: type.body.size, fontWeight: WEIGHT.semibold, color: active ? onDisc : day.today ? disc : colors.text }}>{day.date}</Text>
    </View>
  );
}

export function WeekStrip({ days, ...props }: WeekProps) {
  return (
    <View style={{ flexDirection: "row", alignSelf: "stretch", gap: SPACE.xs }}>
      {days.map((day) => (
        <Day key={day.id} day={day} {...props} />
      ))}
    </View>
  );
}
