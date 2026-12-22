/** One minute of real CPU samples, taken by SystemLoad only while visible. */
import { SPACE } from "@dashios/ui";
import { Svg, View } from "@mirinjs/metal";
import { span } from "../../layout.ts";
import { useCard } from "../../look.tsx";
import { Grow, Meta, Num, Title } from "../../parts.tsx";
import type { SystemNumbers } from "../sources/system.ts";
import { WidgetHeading } from "./heading.tsx";

const WIDTH = span(2) - 2 * SPACE.button;
const HEIGHT = 38;

export function cpuPlot(history: readonly number[]): string {
  const samples = history.slice(-30);
  const points = samples.map((v, i) => {
    const x = WIDTH * (1 - (samples.length - 1 - i) / 29);
    const y = HEIGHT - 2 - Math.max(0, Math.min(v, 1)) * (HEIGHT - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const path = points.join(" ");
  const start = points[0]?.split(",")[0] ?? 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs><linearGradient id="area" x2="0" y2="1"><stop stop-opacity=".46"/><stop offset="1" stop-opacity=".05"/></linearGradient></defs>
  <polygon points="${start},${HEIGHT} ${path} ${WIDTH},${HEIGHT}" fill="url(#area)"/>
  <polyline points="${path}" fill="none" stroke="black" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}

export function Activity({ load }: { load: SystemNumbers }) {
  const c = useCard();
  return (
    <>
      <WidgetHeading app="activity-monitor" title="Activity" />
      <Grow />
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: SPACE.s }}>
        <Num value={String(load.processor)} unit="%" size={40} />
        <Meta>CPU</Meta>
      </View>
      <Grow />
      {load.history.length > 1 ? <Svg markup={cpuPlot(load.history)} color={c.mark} width={WIDTH} height={HEIGHT} /> : <Meta>{`${load.cores} cores`}</Meta>}
      <Grow />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Meta>Memory</Meta>
        <Title size={11.5}>{`${load.memoryUsed} / ${load.memoryTotal} GB`}</Title>
      </View>
    </>
  );
}
