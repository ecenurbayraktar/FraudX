import { useQuery } from "@tanstack/react-query";
import { FlaskConical, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { predict, useExport } from "@/api/queries";
import type { Prediction } from "@/api/types";
import { AnimatedGradientOrb } from "@/components/AnimatedGradientOrb";
import { RiskBadge } from "@/components/badges";
import { ContributionChart } from "@/components/charts/ContributionChart";
import { DataState, Skeleton } from "@/components/DataState";
import { RiskGauge } from "@/components/RiskGauge";
import { Card, CardHeader } from "@/components/ui/card";
import { usePreferences } from "@/state/preferences";
import { useRiskBands } from "@/state/useRiskBands";
import { withDerived, type FeatureVector } from "@/utils/features";
import { formatProbability } from "@/utils/format";
import { riskLevel } from "@/utils/risk";

export interface Scored { id: number; features: FeatureVector; prediction: Prediction; edited: string[] }

const CHECKS = 14;

/** Rescore with one feature marked unknown at a time. Uses only the existing /predict endpoint. */
async function measureInfluence({ features, prediction }: Scored, candidates: string[]) {
  const results: { feature: string; value: number }[] = [];
  for (let i = 0; i < candidates.length; i += 4) {
    results.push(...await Promise.all(candidates.slice(i, i + 4).map(async (feature) => {
      const without = await predict(withDerived({ ...features, [feature]: null }));
      return { feature, value: prediction.risk_score - without.risk_score };
    })));
  }
  return results.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

function Influence({ scored }: { scored: Scored }) {
  const shap = useExport("shap_global");
  const checks = useQuery({
    queryKey: ["influence", scored.id],
    enabled: !shap.isPending,
    staleTime: Infinity,
    queryFn: () => {
      const order = [...scored.edited, ...(shap.data ?? []).map((row) => row.feature)];
      const candidates = [...new Set(order)].filter((name) => name !== "TransactionAmt_log" && scored.features[name] != null).slice(0, CHECKS);
      return measureInfluence(scored, candidates);
    },
  });
  return (
    <Card>
      <CardHeader title="What influenced this score" description="Each row rescored the transaction with that one value marked unknown. The number is the difference in score points." />
      <DataState query={checks} skeleton={<Skeleton className="h-72" />}>
        {(items) => {
          const moved = items.filter((item) => Math.abs(item.value) >= 0.005).slice(0, 8);
          const lead = moved[0];
          return (
            <>
              <p className="mb-5 rounded-tile bg-card-2 p-4 text-sm leading-relaxed">
                {lead
                  ? <>The largest effect came from <strong>{lead.feature}</strong>. Its value {lead.value > 0 ? "raised" : "lowered"} the score by <strong>{Math.abs(lead.value).toFixed(2)} points</strong> compared with leaving it unknown.</>
                  : "None of the checked values moved the score by a visible amount."}
              </p>
              {lead && <ContributionChart items={moved} />}
              <p className="mt-5 text-xs leading-relaxed text-ink-2">Checked {items.length} features: the ones you changed, then the model's strongest overall. This is a sensitivity check, not SHAP. The API does not return SHAP values for new predictions, and effects do not add up to the score.</p>
            </>
          );
        }}
      </DataState>
    </Card>
  );
}

export function PredictionResult({ scored, pending, stale }: { scored: Scored | null; pending: boolean; stale: boolean }) {
  const bands = useRiskBands();
  const { reduced } = usePreferences();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pending || !panel.current) return;
    // The submit button sits below a long form, so the result can be off screen.
    const { top, bottom } = panel.current.getBoundingClientRect();
    if (top < 64 || bottom > window.innerHeight) panel.current.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [pending, reduced]);
  const state = pending ? "pending" : scored ? `result-${scored.id}` : "idle";
  const level = scored && riskLevel(scored.prediction.fraud_probability, bands ?? { highFrom: scored.prediction.threshold, mediumFrom: null });
  return (
    <div className="min-w-0 space-y-5">
      <section ref={panel} aria-live="polite" className="relative scroll-mt-24 overflow-hidden rounded-card border border-line p-6 shadow-soft" style={{ background: "var(--hero)" }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={state} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }} className="flex min-h-[25rem] flex-col items-center justify-center text-center">
            {pending ? (
              <>
                <span className="relative grid size-40 place-items-center"><span className="anim-breathe absolute inset-4 rounded-full bg-lavender blur-2xl" /><LoaderCircle className="relative size-16 animate-spin text-primary" strokeWidth={1.6} /></span>
                <p className="mt-3 font-bold">Scoring the transaction</p>
              </>
            ) : scored && level ? (
              <>
                <RiskGauge score={scored.prediction.risk_score} threshold={scored.prediction.threshold} level={level} />
                <RiskBadge level={level} />
                <h2 className="mt-3 text-xl font-extrabold tracking-tight">{scored.prediction.is_fraud ? "Suspected fraud" : "Below the review threshold"}</h2>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-ink-2">
                  {scored.prediction.is_fraud ? "The model would send this transaction to an analyst." : "The model would not flag this transaction."} The score is an estimate, not a finding.
                </p>
                <dl className="mt-5 grid w-full max-w-sm grid-cols-2 gap-3">
                  <div className="glass rounded-tile p-3"><dt className="text-xs text-ink-2">Fraud probability</dt><dd className="mt-0.5 text-lg font-bold">{formatProbability(scored.prediction.fraud_probability)}</dd></div>
                  <div className="glass rounded-tile p-3"><dt className="text-xs text-ink-2">Threshold</dt><dd className="mt-0.5 text-lg font-bold">{scored.prediction.threshold.toFixed(4)}</dd></div>
                </dl>
                {stale && <p className="mt-4 rounded-full bg-warn/18 px-3.5 py-1.5 text-xs font-semibold text-warn-ink">Inputs changed since this score</p>}
              </>
            ) : (
              <>
                <AnimatedGradientOrb className="w-52" />
                <p className="mt-2 text-lg font-bold tracking-tight">Ready to score</p>
                <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-ink-2">Adjust the inputs and run the model. Nothing you enter is stored.</p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
      {scored && !pending ? <Influence key={scored.id} scored={scored} /> : (
        <Card className="flex gap-4">
          <FlaskConical aria-hidden className="size-5 shrink-0 text-primary-ink" />
          <p className="text-[13px] leading-relaxed text-ink-2">After scoring, FraudX tests which inputs moved the result and shows them here.</p>
        </Card>
      )}
    </div>
  );
}
