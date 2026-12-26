import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import type { LocalExample } from "@/api/types";
import { ContributionChart } from "@/components/charts/ContributionChart";
import { RiskGauge } from "@/components/RiskGauge";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/controls";
import { formatSigned } from "@/utils/format";
import { riskLevel, type RiskBands } from "@/utils/risk";

const TITLES: Record<string, string> = { highest_score: "Highest score", lowest_score: "Lowest score" };
const list = new Intl.ListFormat("en-US", { type: "conjunction" });

function summarize(example: LocalExample) {
  const up = example.top_contributions_raw_score.filter((c) => c.shap_value > 0);
  const down = example.top_contributions_raw_score.filter((c) => c.shap_value < 0);
  const names = (items: typeof up) => list.format(items.slice(0, 3).map((c) => c.feature));
  const [main, other] = example.predicted_fraud ? [up, down] : [down, up];
  return {
    lead: `The model ${example.predicted_fraud ? "flagged" : "did not flag"} this transaction. ${names(main)} pushed hardest ${example.predicted_fraud ? "toward" : "away from"} fraud.`,
    counter: other.length ? `${names(other)} pushed the other way, but not enough to change the outcome.` : "None of the ten strongest features pushed the other way.",
    up,
    down,
  };
}

function Factor({ up, items }: { up: boolean; items: LocalExample["top_contributions_raw_score"] }) {
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="glass rounded-tile p-4">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold"><Icon aria-hidden className={`size-4 ${up ? "text-fraud-ink" : "text-primary-ink"}`} />{up ? "Raised the risk" : "Lowered the risk"}</h3>
      <p className="mt-2 text-2xl font-extrabold tracking-tight">{items.length} <span className="text-[13px] font-medium tracking-normal text-ink-2">of the top 10</span></p>
      {items[0] && <p className="mt-1 text-xs text-ink-2">Strongest: {items[0].feature} ({formatSigned(items[0].shap_value)})</p>}
    </div>
  );
}

export function SHAPExplanationPanel({ examples, bands }: { examples: LocalExample[]; bands: RiskBands | null }) {
  const [selected, setSelected] = useState(examples[0].example);
  const example = examples.find((item) => item.example === selected) ?? examples[0];
  const { lead, counter, up, down } = summarize(example);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <section className="flex flex-col rounded-[28px] border border-line p-6 shadow-soft sm:p-7" style={{ background: "var(--hero)" }}>
        <h2 className="text-lg font-extrabold tracking-tight">Why did it get this score?</h2>
        <p className="mt-1 mb-5 text-[13px] text-ink-2">Two validation transactions with recorded SHAP explanations.</p>
        <Segmented label="Example" className="flex" value={selected} onChange={setSelected} options={examples.map((item) => ({ value: item.example, label: TITLES[item.example] ?? item.example }))} />
        <RiskGauge key={selected} className="mx-auto my-5" score={example.predicted_score * 100} threshold={example.decision_threshold} level={riskLevel(example.predicted_score, bands ?? { highFrom: example.decision_threshold, mediumFrom: null })} />
        <div aria-live="polite" className="space-y-2 leading-relaxed">
          <p className="font-semibold">{lead}</p>
          <p className="text-ink-2">{counter} The recorded label for this transaction is {example.actual_fraud ? "fraud" : "legitimate"}.</p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2"><Factor up items={up} /><Factor up={false} items={down} /></div>
      </section>
      <Card>
        <CardHeader title="Feature contributions" description="The ten strongest of 412 features, in log-odds. These are not percentage points and do not add up to the score alone." />
        <ContributionChart key={selected} items={example.top_contributions_raw_score.map((c) => ({ feature: c.feature, value: c.shap_value }))} raises="Pushes toward fraud" lowers="Pushes away from fraud" />
      </Card>
    </div>
  );
}
