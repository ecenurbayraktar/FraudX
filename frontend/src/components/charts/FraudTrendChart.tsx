import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ExportFiles } from "@/api/types";
import { Segmented } from "@/components/ui/controls";
import { usePreferences } from "@/state/preferences";
import { formatCompact, formatCount } from "@/utils/format";
import { ChartCard, TooltipCard } from "./ChartCard";
import { AXIS, CURSOR, dot, GRID } from "./theme";

type Measure = "volume" | "rate";
const MEASURES = {
  volume: { key: "total_transactions", color: "var(--chart-legit)", tick: formatCompact, note: "Transactions per relative day in the labeled dataset." },
  rate: { key: "rolling_fraud_rate_7d", color: "var(--chart-fraud)", tick: (value: number) => `${value}%`, note: "Share of transactions labeled fraud, 7-day rolling average." },
} as const;

const rollingRate = (value: number | null) => (value === null ? "Too few days" : `${value.toFixed(2)}%`);

export function FraudTrendChart({ data, className }: { data: ExportFiles["daily"]; className?: string }) {
  const [measure, setMeasure] = useState<Measure>("volume");
  const { reduced } = usePreferences();
  const id = useId();
  const { key, color, tick, note } = MEASURES[measure];
  return (
    <ChartCard
      className={className}
      title="Transaction volume trends"
      description={note}
      action={<Segmented label="Measure" value={measure} onChange={setMeasure} options={[{ value: "volume", label: "Volume" }, { value: "rate", label: "Fraud rate" }]} />}
      table={{
        columns: ["Day", "Transactions", "Fraud", "7-day rate"],
        rows: data.map((d) => [d.relative_day, formatCount(d.total_transactions), formatCount(d.fraud_transactions), rollingRate(d.rolling_fraud_rate_7d)]),
      }}
    >
      <div className="h-72 min-h-0 grow">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart key={measure} data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.24} />
                <stop offset="1" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GRID} />
            <XAxis {...AXIS} dataKey="relative_day" tickFormatter={(day) => `Day ${day}`} minTickGap={52} tickMargin={10} />
            <YAxis {...AXIS} tickFormatter={tick} width={52} />
            <Tooltip
              cursor={CURSOR}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as ExportFiles["daily"][number] | undefined;
                return active && row ? (
                  <TooltipCard
                    title={`Day ${row.relative_day}`}
                    rows={[
                      { label: "Transactions", value: formatCount(row.total_transactions), color: "var(--chart-legit)" },
                      { label: "Labeled fraud", value: formatCount(row.fraud_transactions), color: "var(--chart-fraud)" },
                      { label: "7-day fraud rate", value: rollingRate(row.rolling_fraud_rate_7d) },
                    ]}
                  />
                ) : null;
              }}
            />
            <Area type="monotone" dataKey={key} stroke={color} strokeWidth={2} fill={`url(#${id})`} activeDot={dot(color)} isAnimationActive={!reduced} animationDuration={1100} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
