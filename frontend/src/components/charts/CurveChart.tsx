import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePreferences } from "@/state/preferences";
import { formatPercent } from "@/utils/format";
import { ChartCard, TooltipCard } from "./ChartCard";
import { AXIS, CURSOR, dot, GRID, REFERENCE } from "./theme";

interface Props {
  title: string;
  description: string;
  points: [number, number][];
  x: string;
  y: string;
  operating: [number, number];
  /** Score of a model that guesses at random. */
  chance: { from: [number, number]; to: [number, number]; label: string };
}
const percent = (v: number) => `${Math.round(v * 100)}%`;

export function CurveChart({ title, description, points, x, y, operating, chance }: Props) {
  const { reduced } = usePreferences();
  const data = points.map(([a, b]) => ({ x: a, y: b }));
  return (
    <ChartCard title={title} description={description} table={{ columns: [x, y], rows: data.filter((_, i) => i % 8 === 0).map((p) => [formatPercent(p.x), formatPercent(p.y)]) }}>
      <div className="h-72 grow">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 14, bottom: 18, left: -6 }}>
            <CartesianGrid {...GRID} />
            <XAxis {...AXIS} type="number" dataKey="x" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={percent} tickMargin={8} label={{ value: x, position: "insideBottom", offset: -14, fontSize: 12, fill: "var(--ink-2)" }} />
            <YAxis {...AXIS} type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={percent} width={52} />
            <ReferenceLine {...REFERENCE} segment={[{ x: chance.from[0], y: chance.from[1] }, { x: chance.to[0], y: chance.to[1] }]} />
            <Tooltip cursor={CURSOR} content={({ active, payload }) => {
              const point = payload?.[0]?.payload as { x: number; y: number } | undefined;
              return active && point ? <TooltipCard title={title} rows={[{ label: x, value: formatPercent(point.x) }, { label: y, value: formatPercent(point.y), color: "var(--chart-a)" }]} /> : null;
            }} />
            <Line type="linear" dataKey="y" stroke="var(--chart-a)" strokeWidth={2} dot={false} activeDot={dot("var(--chart-a)")} isAnimationActive={!reduced} animationDuration={1000} />
            <ReferenceDot x={operating[0]} y={operating[1]} r={6} fill="var(--chart-fraud)" stroke="var(--card)" strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
        <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-chart-fraud" />In service: {formatPercent(operating[1])} {y.toLowerCase()} at {formatPercent(operating[0])} {x.toLowerCase()}</li>
        <li className="flex items-center gap-2"><span aria-hidden className="w-4 border-t-2 border-dashed border-ink-2" />{chance.label}</li>
      </ul>
    </ChartCard>
  );
}
