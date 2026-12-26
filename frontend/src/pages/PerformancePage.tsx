import { motion } from "motion/react";
import { useState } from "react";
import { useExport } from "@/api/queries";
import type { ExportFiles, SplitEvaluation } from "@/api/types";
import { CurveChart } from "@/components/charts/CurveChart";
import { ThresholdAnalysis } from "@/components/charts/ThresholdAnalysis";
import { DataState, Skeleton } from "@/components/DataState";
import { ModelMetricCard } from "@/components/ModelMetricCard";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/controls";
import { formatCount, formatPercent } from "@/utils/format";
import { rates } from "@/utils/risk";

type Split = "holdout" | "validation";
interface Counts { tp: number; fp: number; fn: number; tn: number }

function ConfusionMatrix({ counts }: { counts: Counts }) {
  const cells = [
    { label: "Correctly cleared", value: counts.tn, of: counts.tn + counts.fp, good: true },
    { label: "False alarm", value: counts.fp, of: counts.tn + counts.fp, good: false },
    { label: "Missed fraud", value: counts.fn, of: counts.fn + counts.tp, good: false },
    { label: "Fraud caught", value: counts.tp, of: counts.fn + counts.tp, good: true },
  ];
  const cell = ({ label, value, of, good }: (typeof cells)[number], i: number) => (
    <td key={label} className="p-1">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.06 }} className="flex h-32 flex-col justify-center rounded-tile px-3.5" style={{ background: `color-mix(in srgb, var(${good ? "--primary" : "--fraud"}) ${Math.round(8 + (value / of) * 22)}%, var(--card))` }}>
        <span className="tnum text-[22px] leading-none font-extrabold tracking-tight">{formatCount(value)}</span>
        <span className="mt-2 text-[13px] font-semibold">{label}</span>
        <span className="mt-0.5 text-xs text-ink-2">{formatPercent(value / of)}</span>
      </motion.div>
    </td>
  );
  return (
    <Card>
      <CardHeader title="Confusion matrix" description="Recorded label by row, model decision by column. Each row adds up to 100%." />
      <table className="w-full table-fixed text-left">
        <thead><tr className="text-xs text-ink-2"><th className="w-20"><span className="sr-only">Label</span></th><th scope="col" className="px-2 pb-1 font-semibold">Not flagged</th><th scope="col" className="px-2 pb-1 font-semibold">Flagged</th></tr></thead>
        <tbody>
          <tr><th scope="row" className="text-xs font-semibold text-ink-2">Legitimate</th>{cells.slice(0, 2).map(cell)}</tr>
          <tr><th scope="row" className="text-xs font-semibold text-ink-2">Fraud</th>{cells.slice(2).map((c, i) => cell(c, i + 2))}</tr>
        </tbody>
      </table>
    </Card>
  );
}

/** Exact counts at the trained threshold come from the recorded reports, not the 0.01-step sweep. */
function recordedCounts(split: Split, evaluation: SplitEvaluation, holdout?: ExportFiles["holdout_metrics"], policies?: ExportFiles["threshold_policies"]): Counts | null {
  if (split === "holdout") return holdout?.confusion_matrix ?? null;
  const policy = policies?.find((p) => p.policy === "F1-optimal");
  if (!policy) return null;
  const { true_positives: tp, false_positives: fp, false_negatives: fn } = policy;
  return { tp, fp, fn, tn: evaluation.rows - tp - fp - fn };
}

function Comparison({ evaluation, holdout, policies }: { evaluation: ExportFiles["evaluation"]; holdout?: ExportFiles["holdout_metrics"]; policies?: ExportFiles["threshold_policies"] }) {
  const rows = (["validation", "holdout"] as const).map((split) => {
    const counts = recordedCounts(split, evaluation[split], holdout, policies);
    const r = counts && rates(counts);
    return { split, values: [evaluation[split].pr_auc, evaluation[split].roc_auc, r?.precision, r?.recall, r?.f1] };
  });
  return (
    <Card>
      <CardHeader title="Model comparison" description="LightGBM is the model in service. The project also trains a Logistic Regression baseline, but its script prints results without saving them." />
      <div className="overflow-x-auto">
        <table className="tnum w-full min-w-[640px] text-sm">
          <thead><tr className="border-b border-line text-right text-[13px] text-ink-2">{["Model", "Data", "PR-AUC", "ROC-AUC", "Precision", "Recall", "F1"].map((h, i) => <th key={h} scope="col" className={`px-3 py-3 font-semibold ${i < 2 ? "text-left" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ split, values }) => (
              <tr key={split} className="border-b border-line text-right">
                <th scope="row" className="px-3 py-3.5 text-left font-semibold">LightGBM</th>
                <td className="px-3 text-left capitalize">{split}</td>
                {values.map((value, i) => <td key={i} className="px-3 font-semibold">{value?.toFixed(3) ?? "–"}</td>)}
              </tr>
            ))}
            <tr><th scope="row" className="px-3 py-3.5 text-left font-semibold">Logistic Regression</th><td className="px-3 text-left">Validation</td><td colSpan={5} className="px-3 text-left text-ink-2 sm:text-right">Not recorded. Run <code className="rounded bg-card-2 px-1.5 py-0.5 text-xs">python -m src.models.train_logistic</code> to see it.</td></tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Performance({ evaluation }: { evaluation: ExportFiles["evaluation"] }) {
  const [split, setSplit] = useState<Split>("holdout");
  const holdout = useExport("holdout_metrics");
  const policies = useExport("threshold_policies");
  const data = evaluation[split];
  const counts = recordedCounts(split, data, holdout.data, policies.data);
  const base = data.fraud / data.rows;
  const result = counts && rates(counts);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-ink-2">
          {split === "holdout" ? "Holdout is the most recent 15% of labeled transactions. It was kept out of training and threshold selection, so it is the fairest estimate." : "Validation guided training and the choice of threshold, so these results look better than new data would."}
          {" "}{formatCount(data.rows)} transactions, {formatCount(data.fraud)} labeled fraud.
        </p>
        <Segmented label="Dataset" value={split} onChange={setSplit} options={[{ value: "holdout", label: "Holdout" }, { value: "validation", label: "Validation" }]} />
      </div>
      <div className="grid grid-cols-1 gap-4 min-[440px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <ModelMetricCard index={0} label="PR-AUC" value={data.pr_auc} help={`Random guessing would score ${base.toFixed(3)}.`} />
        <ModelMetricCard index={1} label="ROC-AUC" value={data.roc_auc} help="Random guessing would score 0.500." />
        {result && <>
          <ModelMetricCard index={2} label="Precision" value={result.precision} help="Share of flagged transactions that were fraud." />
          <ModelMetricCard index={3} label="Recall" value={result.recall} help="Share of all fraud that was flagged." />
          <ModelMetricCard index={4} label="F1 score" value={result.f1} help="Balance of precision and recall." />
        </>}
      </div>
      {counts && result && (
        <div className="grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
          <CurveChart key={`pr-${split}`} title="Precision–recall curve" description="Precision at each level of recall." x="Recall" y="Precision" points={data.pr_curve} operating={[result.recall, result.precision]} chance={{ from: [0, base], to: [1, base], label: `Random guess ${formatPercent(base)}` }} />
          <CurveChart key={`roc-${split}`} title="ROC curve" description="Fraud caught against false alarms." x="False positive rate" y="True positive rate" points={data.roc_curve} operating={[counts.fp / (counts.fp + counts.tn), result.recall]} chance={{ from: [0, 0], to: [1, 1], label: "Random guess" }} />
          <div className="grid *:h-full md:col-span-2 xl:col-span-1"><ConfusionMatrix key={split} counts={counts} /></div>
        </div>
      )}
      {counts && <ThresholdAnalysis key={split} evaluation={data} current={counts} threshold={evaluation.threshold} policies={policies.data ?? []} split={split} />}
      <Comparison evaluation={evaluation} holdout={holdout.data} policies={policies.data} />
    </div>
  );
}

export default function PerformancePage() {
  const evaluation = useExport("evaluation");
  return <DataState query={evaluation} skeleton={<div className="space-y-5"><Skeleton className="h-36 rounded-card" /><Skeleton className="h-96 rounded-card" /></div>}>{(data) => <Performance evaluation={data} />}</DataState>;
}
