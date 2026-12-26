import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { ExportFiles } from "@/api/types";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { usePreferences } from "@/state/preferences";
import { formatCount, formatPercent } from "@/utils/format";
import { ChartCard, Legend, TooltipCard } from "./ChartCard";

export function ClassSplitChart({ train, className }: { train: ExportFiles["etl_summary"]["train"]; className?: string }) {
  const { reduced } = usePreferences();
  const fraud = train.fraud_count ?? 0;
  const slices = [
    { label: "Fraud", value: fraud, color: "var(--chart-fraud)" },
    { label: "Legitimate", value: train.rows - fraud, color: "var(--chart-legit)" },
  ];
  return (
    <ChartCard
      className={className}
      title="Fraud vs legitimate"
      description="Recorded labels across the labeled dataset."
      table={{ columns: ["Class", "Transactions", "Share"], rows: slices.map((s) => [s.label, formatCount(s.value), formatPercent(s.value / train.rows, 2)]) }}
    >
      <div className="relative mx-auto my-auto aspect-square w-full max-w-56">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              content={({ active, payload }) => {
                const slice = payload?.[0]?.payload as (typeof slices)[number] | undefined;
                return active && slice ? <TooltipCard title={slice.label} rows={[{ label: "Transactions", value: formatCount(slice.value), color: slice.color }, { label: "Share", value: formatPercent(slice.value / train.rows, 2) }]} /> : null;
              }}
              wrapperStyle={{ zIndex: 10 }}
            />
            <Pie data={slices} dataKey="value" nameKey="label" innerRadius="76%" outerRadius="100%" startAngle={90} endAngle={-270} cornerRadius={5} paddingAngle={2} stroke="none" isAnimationActive={!reduced} animationDuration={1000}>
              {slices.map((slice) => <Cell key={slice.label} fill={slice.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <AnimatedCounter value={fraud / train.rows} format={(v) => formatPercent(v, 2)} className="text-3xl font-extrabold tracking-tight" />
          <span className="mt-1 text-xs text-ink-2">labeled fraud</span>
        </div>
      </div>
      <div className="mt-6"><Legend items={slices.map((s) => ({ label: s.label, color: s.color, value: formatCount(s.value) }))} /></div>
    </ChartCard>
  );
}
