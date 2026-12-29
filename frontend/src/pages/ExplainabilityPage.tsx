import { Lightbulb } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useExport } from "@/api/queries";
import type { ExportFiles } from "@/api/types";
import { ChartCard } from "@/components/charts/ChartCard";
import { DataState, Skeleton } from "@/components/DataState";
import { SHAPExplanationPanel } from "@/components/SHAPExplanationPanel";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/controls";
import { useRiskBands } from "@/state/useRiskBands";
import { cn } from "@/utils/cn";
import { featureFamily } from "@/utils/features";

type Method = "shap" | "gain";
const SHOWN = 12;

function GlobalImportance({ shap, gain }: { shap: ExportFiles["shap_global"]; gain: ExportFiles["gain_importance"] }) {
  const [method, setMethod] = useState<Method>("shap");
  const ranked = method === "shap" ? shap.map((r) => ({ feature: r.feature, value: r.mean_abs_shap })) : gain.map((r) => ({ feature: r.feature, value: r.importance_percent }));
  const top = ranked.slice(0, SHOWN);
  const [selected, setSelected] = useState(shap[0].feature);
  const format = (value: number) => (method === "shap" ? value.toFixed(3) : `${value.toFixed(1)}%`);
  const shapRank = shap.findIndex((r) => r.feature === selected) + 1;
  const gainRank = gain.findIndex((r) => r.feature === selected) + 1;
  return (
    <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
      <ChartCard
        title="What the model relies on overall"
        description={method === "shap" ? "Average size of each feature's push on the score, across 1,000 sampled validation transactions." : "Share of the total split gain across all trees in training."}
        action={<Segmented label="Importance method" value={method} onChange={setMethod} options={[{ value: "shap", label: "SHAP" }, { value: "gain", label: "Gain" }]} />}
        table={{ columns: ["Feature", method === "shap" ? "Mean |SHAP|" : "Gain share"], rows: ranked.slice(0, 50).map((r) => [r.feature, format(r.value)]) }}
      >
        <ul>
          {top.map(({ feature, value }, i) => (
            <li key={feature}>
              <button type="button" aria-pressed={selected === feature} onClick={() => setSelected(feature)} className={cn("grid w-full grid-cols-[1.5rem_7.5rem_1fr_3.2rem] items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors sm:grid-cols-[1.5rem_9.5rem_1fr_3.2rem]", selected === feature ? "bg-primary/10" : "hover:bg-card-2")}>
                <span className="tnum text-xs text-ink-3">{i + 1}</span>
                <span className="truncate text-[13px] font-semibold">{feature}</span>
                <span aria-hidden className="h-4">
                  <motion.span key={method} className="block h-full rounded-r-[4px] bg-chart-legit" initial={{ width: 0 }} animate={{ width: `${(value / top[0].value) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.03, ease: [0.16, 1, 0.3, 1] }} />
                </span>
                <span className="tnum text-right text-[13px] font-bold">{format(value)}</span>
              </button>
            </li>
          ))}
        </ul>
      </ChartCard>

      <Card className="flex flex-col">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={selected} aria-live="polite" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }}>
            <p className="text-xs font-semibold text-ink-2">Selected feature</p>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight break-words">{selected}</h2>
            <p className="mt-1 text-sm text-ink-2">{featureFamily(selected)}</p>
            <dl className="mt-6 grid grid-cols-2 gap-3">
              {([["SHAP rank", shapRank], ["Gain rank", gainRank]] as const).map(([label, rank]) => (
                <div key={label} className="rounded-tile bg-card-2 p-4"><dt className="text-xs text-ink-2">{label}</dt><dd className="mt-1 text-2xl font-extrabold tracking-tight">{rank || "–"}<span className="ml-1.5 text-xs font-medium tracking-normal text-ink-2">of {shap.length}</span></dd></div>
              ))}
            </dl>
            <p className="mt-5 text-[13px] leading-relaxed text-ink-2">
              {Math.abs(shapRank - gainRank) <= 5
                ? "Both methods place this feature close together, so its importance does not depend on how it is measured."
                : shapRank < gainRank
                  ? "SHAP ranks it higher than gain. It shifts many individual scores, even though its splits separated fraud less strongly in training."
                  : "Gain ranks it higher than SHAP. Its splits separated fraud strongly in training, yet it moves typical scores less."}
            </p>
          </motion.div>
        </AnimatePresence>
        <div className="mt-auto flex gap-3 pt-6 text-[13px] leading-relaxed text-ink-2">
          <Lightbulb aria-hidden className="mt-0.5 size-4 shrink-0 text-warn-ink" />
          <p>Importance shows what the model uses. It does not show what causes fraud.</p>
        </div>
      </Card>
    </div>
  );
}

export default function ExplainabilityPage() {
  const local = useExport("shap_local");
  const shap = useExport("shap_global");
  const gain = useExport("gain_importance");
  const bands = useRiskBands();
  const placeholder = <Skeleton className="h-[480px] rounded-card" />;
  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-ink-2">
        For a live SHAP explanation, open a <Link className="font-semibold text-primary-ink underline" to="/transactions?risk=scored">scored transaction</Link> and select
        {" "}<strong>Explain this score</strong>, or <Link className="font-semibold text-primary-ink underline" to="/prediction">score a new transaction</Link>.
      </p>
      <DataState query={local} skeleton={placeholder}>{(examples) => <SHAPExplanationPanel examples={examples} bands={bands} />}</DataState>
      <DataState query={shap} skeleton={placeholder}>{(rows) => <DataState query={gain} skeleton={placeholder}>{(gains) => <GlobalImportance shap={rows} gain={gains} />}</DataState>}</DataState>
      {shap.data && (
        <Card>
          <CardHeader title="How feature values push the score" description="The recorded SHAP beeswarm. Each dot is one sampled transaction. Dots to the right pushed toward fraud, and color shows whether the feature value was high or low." />
          <div className="overflow-x-auto rounded-tile bg-white p-3 sm:p-6">
            <img src="/data/shap_global_beeswarm.png" alt="SHAP beeswarm plot of the 20 most important features. The table view above lists the exact averages." className="mx-auto w-full max-w-xl min-w-[440px]" width={1403} height={1691} loading="lazy" />
          </div>
        </Card>
      )}
    </div>
  );
}
