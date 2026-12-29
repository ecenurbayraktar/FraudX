import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useAnalytics } from "@/api/queries";
import { SourceTag } from "@/components/badges";
import { DataTable } from "@/components/charts/ChartCard";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { Card, CardHeader } from "@/components/ui/card";
import { formatCount, formatPercent } from "@/utils/format";

const rate = (value: number | null) => value === null ? "Unavailable" : formatPercent(value, 2);

export function ErrorAnalysis() {
  const query = useAnalytics("errors");
  return (
    <Card>
      <CardHeader title="False alarms and missed fraud"
        description="Each labeled transaction uses its latest stored decision. The dataset selector above only changes the evaluation charts."
        action={<SourceTag live>Live warehouse</SourceTag>} />
      <DataState query={query} skeleton={<Skeleton className="h-52" />}>
        {({ total, products }) => {
          if (!products.length) return <EmptyState title="No scored transactions with labels">Run batch scoring to analyze errors.</EmptyState>;
          const outcomes = [
            { label: "False positives", count: total.fp, denominator: total.fp + total.tn, group: "legitimate",
              share: total.false_positive_rate, to: "/transactions?label=legitimate&prediction=flagged", action: "Inspect false alarms" },
            { label: "False negatives", count: total.fn, denominator: total.tp + total.fn, group: "fraudulent",
              share: total.false_negative_rate, to: "/transactions?label=fraud&prediction=not_flagged", action: "Inspect missed fraud" },
          ];
          return (
            <div className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                {outcomes.map((entry) => (
                  <Link key={entry.label} to={entry.to} className="group block rounded-tile border border-line bg-card-2 p-5 hover:border-primary">
                    <h3 className="text-sm font-bold">{entry.label}</h3>
                    <p className="tnum my-2 flex flex-wrap items-baseline gap-3">
                      <strong className="text-3xl font-extrabold">{formatCount(entry.count)}</strong>
                      <span className="text-sm font-bold text-fraud-ink">{rate(entry.share)}</span>
                    </p>
                    <p className="text-[13px] text-ink-2">Out of {formatCount(entry.denominator)} {entry.group} transactions</p>
                    <span className="mt-4 flex items-center gap-2 text-sm font-semibold text-primary-ink">
                      {entry.action} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                ))}
              </div>
              <DataTable caption="Errors by product" columns={["Product", "Scored", "False alarms", "False positive rate", "Missed fraud", "False negative rate"]}
                rows={products.map((row) => [row.product ?? "Unknown", formatCount(row.tp + row.tn + row.fp + row.fn),
                  formatCount(row.fp), rate(row.false_positive_rate), formatCount(row.fn), rate(row.false_negative_rate)])} />
            </div>
          );
        }}
      </DataState>
    </Card>
  );
}
