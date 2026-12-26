import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SplitEvaluation, SweepPoint, ThresholdPolicy } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/controls";
import { usePreferences } from "@/state/preferences";
import { formatCount, formatPercent } from "@/utils/format";
import { rates } from "@/utils/risk";
import { ChartCard, Legend, TooltipCard } from "./ChartCard";
import { AXIS, CURSOR, dot, GRID, REFERENCE } from "./theme";

const SERIES = [
  { key: "precision", label: "Precision", color: "var(--chart-a)" },
  { key: "recall", label: "Recall", color: "var(--chart-b)" },
  { key: "f1", label: "F1", color: "var(--chart-c)" },
] as const;

export function ThresholdAnalysis({ evaluation, current, threshold, policies, split }: { evaluation: SplitEvaluation; current: Omit<SweepPoint, "threshold">; threshold: number; policies: ThresholdPolicy[]; split: string }) {
  const { reduced } = usePreferences();
  const start = Math.round(threshold * 100);
  const [step, setStep] = useState(start);
  const data = useMemo(() => evaluation.sweep.map((point) => ({ ...point, ...rates(point) })), [evaluation]);
  // The sweep moves in steps of 0.01. The service threshold uses its exact recorded counts.
  const point = step === start ? { threshold, ...current, ...rates(current) } : data[step - 1];
  const label = point.threshold.toFixed(step === start ? 3 : 2);
  const flagged = point.tp + point.fp;
  const stats = [
    ["Sent to review", formatCount(flagged), `${formatPercent(flagged / evaluation.rows)} of transactions`],
    ["Fraud caught", formatCount(point.tp), `${formatPercent(point.recall)} of all fraud`],
    ["False alarms", formatCount(point.fp), `${formatPercent(1 - point.precision)} of reviews`],
    ["Fraud missed", formatCount(point.fn), `${formatPercent(1 - point.recall)} of all fraud`],
  ];
  return (
    <ChartCard
      title="Threshold analysis"
      description={`Move the threshold to see the tradeoff on ${split} data. This does not change the model or the API.`}
      table={{ columns: ["Threshold", "Precision", "Recall", "F1"], rows: data.filter((_, i) => i % 5 === 4).map((p) => [p.threshold.toFixed(2), formatPercent(p.precision), formatPercent(p.recall), formatPercent(p.f1)]) }}
    >
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Legend items={SERIES.map((s) => ({ label: s.label, color: s.color, value: formatPercent(point[s.key]) }))} />
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 22, right: 14, bottom: 0, left: -6 }}>
                <CartesianGrid {...GRID} />
                <XAxis {...AXIS} type="number" dataKey="threshold" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickMargin={8} />
                <YAxis {...AXIS} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={(v: number) => `${v * 100}%`} width={52} />
                <Tooltip cursor={CURSOR} content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  return active && row ? <TooltipCard title={`Threshold ${row.threshold.toFixed(2)}`} rows={SERIES.map((s) => ({ label: s.label, value: formatPercent(row[s.key]), color: s.color }))} /> : null;
                }} />
                {SERIES.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} dot={false} activeDot={dot(s.color)} isAnimationActive={!reduced} animationDuration={900} />)}
                <ReferenceLine x={point.threshold} {...REFERENCE} label={{ value: label, position: "top", fontSize: 12, fill: "var(--ink-2)" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">Threshold <strong className="tnum ml-1 text-lg">{label}</strong></span>
            <Button variant="ghost" size="sm" disabled={step === start} onClick={() => setStep(start)}>Back to current</Button>
          </div>
          <Slider label="Threshold" min={1} max={99} step={1} value={[step]} onValueChange={([value]) => setStep(value)} />
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {stats.map(([label, value, note]) => (
              <div key={label} className="rounded-tile bg-card-2 p-4"><dt className="text-xs text-ink-2">{label}</dt><dd className="tnum mt-1 text-xl font-extrabold tracking-tight">{value}</dd><dd className="mt-0.5 text-xs text-ink-2">{note}</dd></div>
            ))}
          </dl>
          {policies.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-xs font-semibold text-ink-2">Recorded policies, chosen on validation data</h3>
              <div className="flex flex-wrap gap-2">
                {policies.map((policy) => <Button key={policy.policy} variant="outline" size="sm" onClick={() => setStep(Math.round(policy.threshold * 100))}>{policy.policy.replace(">=", "≥")} <span className="tnum font-medium text-ink-2">{policy.threshold.toFixed(2)}</span></Button>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </ChartCard>
  );
}
