import { motion } from "motion/react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ExportFiles } from "@/api/types";
import { RiskBadge } from "@/components/badges";
import { usePreferences } from "@/state/preferences";
import { formatCompact, formatCount, formatPercent } from "@/utils/format";
import type { RiskLevel } from "@/utils/risk";
import { ChartCard, TooltipCard } from "./ChartCard";
import { AXIS, GRID, REFERENCE } from "./theme";

const LEVELS: { level: RiskLevel; color: string }[] = [
  { level: "low", color: "var(--safe)" },
  { level: "medium", color: "var(--warn)" },
  { level: "high", color: "var(--fraud)" },
];

export function RiskDistributionChart({ evaluation, className }: { evaluation: ExportFiles["evaluation"]; className?: string }) {
  const { reduced } = usePreferences();
  const { histogram, bands, rows } = evaluation.holdout;
  const threshold = evaluation.threshold * 100;
  const data = histogram.map((bin) => ({ ...bin, middle: (bin.from + bin.to) / 2, total: bin.legit + bin.fraud }));
  return (
    <ChartCard
      className={className}
      title="Fraud risk distribution"
      description={`Model scores for ${formatCount(rows)} holdout transactions.`}
      table={{ columns: ["Risk score", "Transactions", "Labeled fraud"], rows: data.map((b) => [`${b.from}–${b.to}`, formatCount(b.total), formatCount(b.fraud)]) }}
    >
      {bands && (
        <div className="mb-6">
          <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
            {LEVELS.map(({ level, color }, i) => (
              <motion.span key={level} className="h-full min-w-1.5" style={{ background: color, flexBasis: 0 }} initial={{ flexGrow: 0 }} animate={{ flexGrow: bands[level].total / rows }} transition={{ duration: 0.9, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }} />
            ))}
          </div>
          <dl className="mt-4 flex flex-wrap justify-between gap-3">
            {LEVELS.map(({ level }) => (
              <div key={level} className="flex min-w-0 flex-col items-start gap-1.5">
                <dt><RiskBadge level={level} /></dt>
                <dd className="tnum text-[13px] font-bold">{formatCount(bands[level].total)} <span className="ml-1 inline-block font-medium text-ink-2">{formatPercent(bands[level].total / rows)}</span></dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="h-48 grow">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 8, bottom: 0, left: -8 }} barCategoryGap={2}>
            <CartesianGrid {...GRID} />
            <XAxis {...AXIS} dataKey="middle" type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickMargin={8} />
            <YAxis {...AXIS} tickFormatter={formatCompact} width={52} />
            <Tooltip
              cursor={{ fill: "var(--card-2)" }}
              content={({ active, payload }) => {
                const bin = payload?.[0]?.payload as (typeof data)[number] | undefined;
                return active && bin ? (
                  <TooltipCard title={`Score ${bin.from}–${bin.to}`} rows={[{ label: "Transactions", value: formatCount(bin.total), color: "var(--chart-legit)" }, { label: "Labeled fraud", value: formatCount(bin.fraud) }, { label: "Review threshold", value: threshold.toFixed(1) }]} />
                ) : null;
              }}
            />
            <Bar dataKey="total" fill="var(--chart-legit)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={!reduced} animationDuration={900} />
            <ReferenceLine x={threshold} {...REFERENCE} label={{ value: `Review at ${threshold.toFixed(1)}`, position: "top", fontSize: 12, fill: "var(--ink-2)" }} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
