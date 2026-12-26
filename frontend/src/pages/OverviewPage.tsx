import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BellRing, Cpu, DatabaseZap, Gauge, Layers, ScanSearch, ShieldAlert, Target } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { useExport, useHealth, useModelInfo, useOverview, useTopAlerts } from "@/api/queries";
import type { Alert, Overview } from "@/api/types";
import { AnimatedGradientOrb } from "@/components/AnimatedGradientOrb";
import { SourceTag } from "@/components/badges";
import { ClassSplitChart } from "@/components/charts/ClassSplitChart";
import { FraudTrendChart } from "@/components/charts/FraudTrendChart";
import { RiskDistributionChart } from "@/components/charts/RiskDistributionChart";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { StatCard } from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { usePreferences } from "@/state/preferences";
import { cn } from "@/utils/cn";
import { formatAmount, formatCount, formatDateTime, formatPercent, formatRelativeTime, formatScore, shortVersion } from "@/utils/format";

function Hero({ overview, offline }: { overview?: Overview; offline: boolean }) {
  const { name } = usePreferences();
  const waiting = overview ? overview.open_alerts + overview.in_review_alerts : null;
  return (
    <section className="relative isolate col-span-12 overflow-hidden rounded-[28px] border border-line p-6 shadow-soft sm:p-9 xl:col-span-8" style={{ background: "var(--hero)" }}>
      <AnimatedGradientOrb className="absolute -top-8 -right-24 -z-10 w-72 opacity-40 sm:-right-6 sm:w-[300px] sm:opacity-100 xl:right-2" />
      <div className="max-w-[31rem] sm:pr-28 md:pr-0">
        <p className="text-sm font-semibold text-ink-2">Welcome back, {name.trim() || "Analyst"}</p>
        <p className="mt-3 text-[28px] leading-[1.18] font-extrabold tracking-tight text-balance sm:text-[36px]">
          {waiting === null ? (offline ? "The alert queue is offline" : "Checking the alert queue") : waiting === 0 ? "The alert queue is clear" : `${formatCount(waiting)} transactions need a closer look`}
        </p>
        <p className="mt-3 max-w-sm leading-relaxed text-ink-2">
          {overview
            ? `FraudX scored ${formatCount(overview.scored_transactions)} transactions and flagged ${overview.alert_rate === null ? "none" : formatPercent(overview.alert_rate)} for review. A flag is a reason to check, not proof of fraud.`
            : offline ? "Recorded model results stay available while the live service is away." : "Reading the latest scores from the warehouse."}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild><Link to="/transactions">Review alerts <ArrowRight /></Link></Button>
          <Button asChild variant="outline"><Link to="/prediction"><ScanSearch /> Score a transaction</Link></Button>
        </div>
      </div>
    </section>
  );
}

function ModelStatus({ version }: { version?: string }) {
  const health = useHealth();
  const model = useModelInfo();
  const metrics = useExport("holdout_metrics");
  const online = health.data?.model_loaded;
  const facts = model.data && [
    ["Input features", formatCount(model.data.feature_count)],
    ["Boosting rounds", formatCount(model.data.best_iteration)],
    ["Review threshold", (model.data.threshold * 100).toFixed(1)],
    ...(metrics.data ? [["Holdout ROC-AUC", metrics.data.roc_auc.toFixed(3)]] : []),
  ];
  return (
    <Card className="col-span-12 flex flex-col md:col-span-12 xl:col-span-4">
      <div className="mb-5 flex items-center gap-4">
        <span className="relative grid size-13 shrink-0 place-items-center rounded-tile bg-[linear-gradient(135deg,#4f61e6,#8257e0)] text-white">
          {online && <span aria-hidden className="anim-breathe absolute -inset-1.5 -z-0 rounded-[22px] border-2 border-lavender" />}
          <Cpu aria-hidden className="size-6" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight">AI model status</h2>
          <p className="mt-0.5 flex items-center gap-2 text-[13px] text-ink-2">
            <span aria-hidden className={cn("size-2 rounded-full", online ? "bg-safe" : health.error ? "bg-fraud" : "bg-line-strong")} />
            {online ? `${model.data?.model_type ?? "Model"} is ready to score` : health.error ? "Service offline" : "Checking service"}
          </p>
        </div>
      </div>
      <DataState query={model} skeleton={<Skeleton className="h-40" />}>
        {() => (
          <dl className="grid grid-cols-2 gap-2.5">
            {facts?.map(([label, value]) => (
              <div key={label} className="rounded-tile bg-card-2 px-4 py-3">
                <dt className="text-xs text-ink-2">{label}</dt>
                <dd className="mt-1 text-lg font-bold tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </DataState>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-xs text-ink-3">
        <span className="truncate" title={version}>{version ? shortVersion(version) : ""}</span>
        <Link to="/performance" className="shrink-0 font-semibold text-primary-ink hover:underline">View performance</Link>
      </div>
    </Card>
  );
}

const Meter = ({ value, marker, className }: { value: number; marker?: number; className: string }) => (
  <div aria-hidden className="relative h-2 rounded-full bg-line">
    <motion.div className={cn("h-full rounded-full", className)} initial={{ width: 0 }} animate={{ width: `${value * 100}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
    {marker !== undefined && <span className="absolute -top-1 h-4 w-0.5 rounded bg-ink" style={{ left: `${marker * 100}%` }} />}
  </div>
);

function Kpis() {
  const overview = useOverview();
  const metrics = useExport("holdout_metrics");
  const model = useModelInfo();
  const holdout = metrics.data;
  const matrix = holdout?.confusion_matrix;
  return (
    <div className="col-span-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard index={0} label="Total transactions" icon={Layers} tone="blue" value={overview.data?.total_transactions} loading={overview.isPending} format={formatCount} live source="Live warehouse">
        {overview.data && <p className="text-[13px] text-ink-2"><strong className="text-ink">{formatCount(overview.data.scored_transactions)}</strong> scored by the model</p>}
      </StatCard>
      <StatCard index={1} label="Detected fraud cases" icon={ShieldAlert} tone="fraud" value={matrix?.tp} loading={metrics.isPending} format={formatCount} source="Holdout labels">
        {matrix && <p className="text-[13px] text-ink-2">of <strong className="text-ink">{formatCount(matrix.tp + matrix.fp)}</strong> flagged. The rest were false alarms.</p>}
      </StatCard>
      <StatCard index={2} label="Fraud detection rate" icon={Target} tone="lavender" value={holdout?.recall} loading={metrics.isPending} format={(v) => formatPercent(v)} source="Holdout recall">
        {holdout && (
          <>
            <Meter value={holdout.recall} className="bg-[linear-gradient(90deg,var(--primary),var(--lavender))]" />
            <p className="mt-2.5 text-[13px] text-ink-2">{formatCount(matrix!.tp)} of {formatCount(holdout.fraud_count)} fraud cases</p>
          </>
        )}
      </StatCard>
      <StatCard index={3} label="Average risk score" icon={Gauge} tone="cyan" value={overview.data?.average_risk_score} loading={overview.isPending} format={(v) => formatScore(v)} live source="Live warehouse">
        {overview.data?.average_risk_score != null && (
          <>
            <Meter value={overview.data.average_risk_score / 100} marker={model.data?.threshold} className="bg-[linear-gradient(90deg,var(--cyan),var(--primary))]" />
            <p className="mt-2.5 text-[13px] text-ink-2">{model.data ? `Out of 100. Review starts at ${(model.data.threshold * 100).toFixed(1)}.` : "Out of 100"}</p>
          </>
        )}
      </StatCard>
    </div>
  );
}

function HighRiskList({ alerts }: { alerts: Alert[] }) {
  if (!alerts.length) return <EmptyState title="No open alerts">New alerts appear here after batch scoring.</EmptyState>;
  return (
    <ul className="-mx-2">
      {alerts.map((alert, i) => {
        const when = formatRelativeTime(alert.transaction_dt);
        return (
          <motion.li key={alert.alert_id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
            <Link to={`/transactions?alert=${alert.alert_id}`} className="flex items-center gap-3.5 rounded-tile px-2 py-3 transition-colors hover:bg-card-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-fraud/14 text-fraud-ink"><ShieldAlert aria-hidden className="size-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="tnum block text-sm font-semibold"><span className="sr-only">Transaction </span>{alert.transaction_id}</span>
                <span className="tnum block text-xs text-ink-2">{when.day}, {when.time}</span>
              </span>
              <span className="tnum hidden text-right text-sm font-semibold sm:block">{formatAmount(alert.transaction_amt)}<span className="block text-xs font-normal text-ink-2">Amount</span></span>
              <span className="tnum w-14 text-right text-sm font-bold">{formatScore(alert.risk_score)}<span className="block text-xs font-normal text-ink-2">Risk</span></span>
            </Link>
          </motion.li>
        );
      })}
    </ul>
  );
}

function Activity({ alerts, overview }: { alerts: Alert[]; overview?: Overview }) {
  const client = useQueryClient();
  const checked = client.getQueryState(["health"])?.dataUpdatedAt;
  const lead = alerts[0];
  const events = [
    checked ? { icon: Cpu, title: "Model health check passed", detail: "The service answered with the model loaded.", time: formatDateTime(new Date(checked).toISOString()) } : null,
    lead ? { icon: BellRing, title: "Highest open alert", detail: `Transaction ${lead.transaction_id} scored ${formatScore(lead.risk_score)}.`, time: formatDateTime(lead.created_at) } : null,
    overview && lead ? { icon: DatabaseZap, title: "Batch scoring opened alerts", detail: `${formatCount(overview.total_alerts)} alerts from ${formatCount(overview.total_scores)} stored scores.`, time: formatDateTime(lead.created_at) } : null,
  ].filter((event) => event !== null);
  if (!events.length) return <EmptyState title="No activity yet" />;
  return (
    <ol className="relative space-y-6 before:absolute before:top-3 before:bottom-8 before:left-5 before:w-px before:bg-line">
      {events.map(({ icon: Icon, title, detail, time }) => (
        <li key={title} className="relative flex gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-card text-primary-ink"><Icon aria-hidden className="size-[17px]" /></span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink-2">{detail}</p>
            <p className="mt-1 text-xs text-ink-3">{time}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function OverviewPage() {
  const overview = useOverview();
  const alerts = useTopAlerts(5);
  const daily = useExport("daily");
  const summary = useExport("etl_summary");
  const evaluation = useExport("evaluation");
  const placeholder = <Skeleton className="h-96 rounded-card" />;
  return (
    <div className="grid grid-cols-12 gap-5">
      <Hero overview={overview.data} offline={Boolean(overview.error)} />
      <ModelStatus version={alerts.data?.items[0]?.model_version} />
      <Kpis />
      <div className="col-span-12 grid *:h-full xl:col-span-8"><DataState query={daily} skeleton={placeholder}>{(data) => <FraudTrendChart data={data} />}</DataState></div>
      <div className="col-span-12 grid *:h-full md:col-span-6 xl:col-span-4"><DataState query={summary} skeleton={placeholder}>{(data) => <ClassSplitChart train={data.train} />}</DataState></div>
      <div className="col-span-12 grid *:h-full md:col-span-6 xl:col-span-5"><DataState query={evaluation} skeleton={placeholder}>{(data) => <RiskDistributionChart evaluation={data} />}</DataState></div>
      <Card className="col-span-12 md:col-span-7 xl:col-span-4">
        <CardHeader title="High-risk transactions" description={<SourceTag live>Open alerts, highest score first</SourceTag>} />
        <DataState query={alerts} skeleton={<Skeleton className="h-72" />}>{(page) => <HighRiskList alerts={page.items} />}</DataState>
        <Button asChild variant="outline" size="sm" className="mt-4 w-full"><Link to="/transactions">View all alerts</Link></Button>
      </Card>
      <Card className="col-span-12 md:col-span-5 xl:col-span-3">
        <CardHeader title="Detection activity" description={<SourceTag live>From the live service</SourceTag>} />
        <DataState query={alerts} skeleton={<Skeleton className="h-72" />}>{(page) => <Activity alerts={page.items} overview={overview.data} />}</DataState>
      </Card>
    </div>
  );
}
