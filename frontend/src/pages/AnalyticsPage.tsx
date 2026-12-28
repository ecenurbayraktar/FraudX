import { Banknote, ChartNoAxesCombined, Layers, ShieldAlert } from "lucide-react";
import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAnalytics } from "@/api/queries";
import type { Analytics, Period, Segments, Summary } from "@/api/types";
import { ChartCard, TooltipCard } from "@/components/charts/ChartCard";
import { AXIS, CURSOR, dot, GRID } from "@/components/charts/theme";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { StatCard } from "@/components/StatCard";
import { inputClass, Segmented } from "@/components/ui/controls";
import { formatAmount, formatCompact, formatCount, formatPercent } from "@/utils/format";
import { usePreferences } from "@/state/preferences";

const percent = (value: number) => formatPercent(value, 2);
const rate = (value: number | null) => value === null ? "Unavailable" : percent(value);
const columns = ["Transactions", "Fraud", "Fraud rate", "Total amount", "Fraud amount"];
const cells = (row: Summary) => [
  formatCount(row.transactions), formatCount(row.fraud_count), rate(row.fraud_rate),
  formatAmount(row.total_amount), formatAmount(row.fraud_amount),
];

const measures = {
  fraud_rate: { name: "Fraud rate", color: "var(--chart-fraud)", tick: (n: number) => formatPercent(n, 1) },
  transactions: { name: "Transactions", color: "var(--chart-legit)", tick: formatCompact },
  total_amount: { name: "Total amount", color: "var(--chart-c)", tick: formatCompact },
};

function Trends({ data }: { data: Analytics["trends"] }) {
  const [interval, setIntervalKey] = useState<"daily" | "hourly">("daily");
  const [metric, setMetric] = useState<keyof typeof measures>("fraud_rate");
  const { reduced } = usePreferences();
  const id = useId();
  const { color, tick } = measures[metric];
  const rows = data[interval];
  const label = (n: number) => interval === "daily" ? `Day ${n}` : `Hour ${n}`;
  return (
    <ChartCard title="Fraud over time"
      description={interval === "daily" ? "Relative days from the dataset origin." : "Same relative hour combined across all days."}
      action={<Segmented label="Time grouping" value={interval} onChange={setIntervalKey}
        options={[{ value: "daily", label: "Daily" }, { value: "hourly", label: "Hourly" }]} />}
      table={{ columns: ["Period", ...columns], rows: rows.map((r) => [label(r.period), ...cells(r)]) }}>
      <Segmented label="Trend measure" className="mb-5 self-start" value={metric} onChange={setMetric}
        options={Object.entries(measures).map(([value, m]) => ({ value: value as keyof typeof measures, label: m.name }))} />
      {rows.every((row) => row[metric] === null) ? <EmptyState title="No recorded values" /> :
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} key={metric + interval} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
              <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.26} />
                <stop offset="1" stopColor={color} stopOpacity={0.01} />
              </linearGradient></defs>
              <CartesianGrid {...GRID} />
              <XAxis {...AXIS} dataKey="period" tickFormatter={label} minTickGap={35} tickMargin={10} />
              <YAxis {...AXIS} tickFormatter={tick} width={60} />
              <Tooltip cursor={CURSOR} content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Period | undefined;
                if (!active || !row) return null;
                const values = cells(row);
                return <TooltipCard title={label(row.period)} rows={columns.map((label, i) => ({ label, value: values[i] }))} />;
              }} />
              <Area dataKey={metric} stroke={color} strokeWidth={2} fill={`url(#${id})`} activeDot={dot(color)}
                dot={rows.length === 1 ? dot(color) : false} isAnimationActive={!reduced} animationDuration={450} />
            </AreaChart>
          </ResponsiveContainer>
        </div>}
    </ChartCard>
  );
}

const dimensions = {
  product: "Product", device: "Device", payer_domain: "Payer domain", amount: "Amount", risk: "Risk level",
};
const riskOrder = ["high", "medium", "low", "unscored"];

function Breakdown({ data, initial }: { data: Segments; initial: keyof Segments }) {
  const [dimension, setDimension] = useState(initial);
  const rows = dimension === "risk"
    ? [...data.risk].sort((a, b) => riskOrder.indexOf(a.name) - riskOrder.indexOf(b.name))
    : data[dimension];
  const max = Math.max(0, ...rows.map((row) => row.fraud_rate ?? 0));
  const title = initial === "product" ? "Fraud by segment" : "Risk and amount";
  const options = initial === "product" ? (["product", "device", "payer_domain"] as const) : (["risk", "amount"] as const);
  return (
    <ChartCard title={title} description={dimension === "risk" ? "Actual fraud rate by latest model decision." : "Actual fraud cases as a share of each group."}
      action={<select className={`${inputClass} w-auto`} aria-label={`${title} grouping`} value={dimension}
        onChange={(event) => setDimension(event.target.value as keyof Segments)}>
        {options.map((key) => <option key={key} value={key}>{dimensions[key]}</option>)}
      </select>}
      table={{ columns: [dimensions[dimension], ...columns], rows: rows.map((r) => [r.name, ...cells(r)]) }}>
      <div className="max-h-80 space-y-4 overflow-y-auto pr-2">
        {rows.map((row) => (
          <div key={row.name}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-bold break-all">{dimension === "risk" ? row.name[0].toUpperCase() + row.name.slice(1) : row.name}</span>
              <span className="tnum text-xs text-ink-2">{formatCount(row.fraud_count)} of {formatCount(row.transactions)}
                <strong className="ml-3 text-sm text-ink">{rate(row.fraud_rate)}</strong>
              </span>
            </div>
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-card-2">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-lavender"
                style={{ width: `${max ? 100 * (row.fraud_rate ?? 0) / max : 0}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-ink-3">Longest bar represents {rate(max)}. Counts show fraud cases out of labeled transactions.</p>
    </ChartCard>
  );
}

export default function AnalyticsPage() {
  const trends = useAnalytics("trends");
  const segments = useAnalytics("segments");
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-2">Only labeled transactions contribute to fraud rates. Amounts use the original dataset units.</p>
      <DataState query={trends} skeleton={<Skeleton className="h-96" />}>
        {(data) => !data.total.transactions ? <EmptyState title="No labeled transactions" /> : (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard index={0} label="Labeled transactions" icon={Layers} tone="blue" value={data.total.transactions} loading={false} format={formatCount} source="Warehouse" live />
              <StatCard index={1} label="Fraud cases" icon={ShieldAlert} tone="fraud" value={data.total.fraud_count} loading={false} format={formatCount} source="Source labels" live />
              <StatCard index={2} label="Fraud rate" icon={ChartNoAxesCombined} tone="lavender" value={data.total.fraud_rate} loading={false} format={percent} source="All labeled rows" live />
              <StatCard index={3} label="Fraud amount" icon={Banknote} tone="cyan" value={data.total.fraud_amount} loading={false} format={formatCompact} source="Recorded amounts" live />
            </div>
            <Trends data={data} />
          </div>
        )}
      </DataState>
      <DataState query={segments} skeleton={<Skeleton className="h-72" />}>
        {(data) => data.product.length ? (
          <div className="grid gap-5 xl:grid-cols-2">
            <Breakdown initial="product" data={data} />
            <Breakdown initial="risk" data={data} />
          </div>
        ) : null}
      </DataState>
    </div>
  );
}
