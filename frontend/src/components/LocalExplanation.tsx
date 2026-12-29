import { ChevronDown, Sparkles } from "lucide-react";
import { useState } from "react";
import { useExplanation } from "@/api/queries";
import type { Explanation } from "@/api/types";
import { ContributionChart } from "@/components/charts/ContributionChart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/DataState";
import { formatSigned, shortVersion } from "@/utils/format";

export function LocalExplanation({ result }: { result: Explanation }) {
  const [expanded, setExpanded] = useState(false);
  const visible = result.contributions.slice(0, expanded ? 10 : 5);
  const subtotal = visible.reduce((sum, item) => sum + item.shap_value, 0);
  const rest = result.contributions.slice(visible.length)
    .reduce((sum, item) => sum + item.shap_value, result.other_contributions);
  const leading = visible[0];
  return (
    <section className="min-w-0 space-y-4">
      <div>
        <h3 className="font-bold">SHAP explanation</h3>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
          {leading ? <><strong className="text-ink">{leading.feature}</strong> had the largest effect, pushing the prediction {leading.shap_value > 0 ? "toward" : "away from"} fraud.</> : "No feature shifted the model from its baseline."}
          {" "}These contributions describe the model’s decision in log-odds. They do not establish cause.
        </p>
      </div>
      {leading && <ContributionChart items={visible.map((c) => ({ feature: c.feature, value: c.shap_value }))}
        digits={3} raises="Toward fraud" lowers="Away from fraud" />}
      {result.contributions.length > 5 &&
        <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show top 5" : `Show top ${result.contributions.length}`} <ChevronDown className={expanded ? "rotate-180" : ""} />
        </Button>}
      <dl className="tnum space-y-2 rounded-tile bg-card-2 p-4 text-[13px]">
        {[
          ["Baseline", result.base_value], ["Shown features", subtotal], ["Remaining features", rest],
        ].map(([label, value]) => <div key={label} className="flex justify-between gap-2">
          <dt className="text-ink-2">{label}</dt><dd>{formatSigned(Number(value), 4)}</dd>
        </div>)}
        <div className="flex justify-between gap-2 border-t border-line pt-2 font-bold">
          <dt>Final log-odds</dt><dd>{formatSigned(result.raw_score, 4)}</dd>
        </div>
      </dl>
      <p className="text-xs text-ink-2" title={result.model_version}>TreeSHAP · {shortVersion(result.model_version)} · Values rounded for display</p>
    </section>
  );
}

export function StoredExplanation({ id, version }: { id: number; version: string }) {
  const [open, setOpen] = useState(false);
  const query = useExplanation(id, version, open);
  return (
    <div className="space-y-4">
      <Button variant="outline" className="w-full" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Sparkles /> {open ? "Hide explanation" : "Explain this score"}
      </Button>
      {open && (query.isPending ? <Skeleton className="h-64" /> : query.error ?
        <div role="status" className="rounded-tile bg-card-2 p-4 text-sm">
          <p className="font-semibold">Explanation unavailable</p>
          <p className="mt-1 text-ink-2">{query.error.message}</p>
          <Button variant="ghost" size="sm" disabled={query.isFetching} onClick={() => query.refetch()}>Try again</Button>
        </div> : <LocalExplanation result={query.data} />)}
    </div>
  );
}
