import { CopyCheck, Database, FileCheck2, UsersRound } from "lucide-react";
import { useState } from "react";
import { useAnalytics, useExport } from "@/api/queries";
import type { Analytics, SplitQuality } from "@/api/types";
import { ChartCard, DataTable } from "@/components/charts/ChartCard";
import { SourceTag } from "@/components/badges";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { StatCard } from "@/components/StatCard";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/controls";
import { formatCount, formatDateTime, formatPercent } from "@/utils/format";
import { summarizeQuality } from "@/utils/quality";

function LoadHistory({ data }: { data: Analytics["quality"] }) {
  const { loads, matches_last_load: matches } = data;
  return (
    <Card>
      <CardHeader title="Warehouse loads" description="The last five committed ETL runs. Failed attempts are not logged."
        action={<SourceTag live>PostgreSQL</SourceTag>} />
      {!loads.length ? <EmptyState title="No load history">There is no committed run to compare with the warehouse.</EmptyState> :
        <>
          <p role="status" className={`mb-4 rounded-tile px-4 py-3 text-sm font-semibold ${matches ? "bg-safe/10 text-safe-ink" : "bg-warn/15 text-warn-ink"}`}>
            {matches ? "Both split counts match the latest load." : "Warehouse counts differ from the latest load. Check the train and test totals."}
          </p>
          <DataTable caption="Warehouse loads" columns={["Run", "Loaded", "Train rows", "Test rows"]}
            rows={loads.map((load) => [load.run_id, formatDateTime(load.loaded_at), formatCount(load.train_rows), formatCount(load.test_rows)])} />
        </>}
    </Card>
  );
}

function Coverage({ rows }: { rows: SplitQuality[] }) {
  return (
    <ChartCard title="Identity coverage" description="Transactions linked to a matching identity record."
      table={{ columns: ["Split", "Matched", "Unmatched", "Coverage"], rows: rows.map((row) => [
        row.split, formatCount(row.identity_matches), formatCount(row.transactions - row.identity_matches),
        formatPercent(row.identity_matches / row.transactions, 2),
      ]) }}>
      <div className="space-y-6">
        {rows.map((row) => {
          const share = row.identity_matches / row.transactions;
          return (
            <div key={row.split}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <strong className="capitalize">{row.split}</strong>
                <span className="tnum text-sm font-bold">{formatPercent(share, 2)}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-card-2">
                <div aria-hidden className="h-full rounded-full bg-primary" style={{ width: `${100 * share}%` }} />
              </div>
              <p className="tnum mt-2 text-xs text-ink-2">{formatCount(row.identity_matches)} matched out of {formatCount(row.transactions)}</p>
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
}

function Warehouse({ data }: { data: Analytics["quality"] }) {
  const [split, setSplit] = useState<"all" | "train" | "test">("all");
  const rows = data.splits.filter((row) => split === "all" || row.split === split);
  const stats = summarizeQuality(rows);
  const source = split === "all" ? "Both splits" : split === "train" ? "Train split" : "Test split";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">Warehouse checks by dataset split. Test transactions have no fraud labels.</p>
        <Segmented label="Dataset split" value={split} onChange={setSplit}
          options={[{ value: "all", label: "All" }, { value: "train", label: "Train" }, { value: "test", label: "Test" }]} />
      </div>
      {!stats.count ? <EmptyState title="No warehouse transactions in this selection" /> :
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard index={0} label="Transactions" icon={Database} tone="blue" value={stats.count} format={formatCount} loading={false} source={source} live />
            <StatCard index={1} label="Identity coverage" icon={UsersRound} tone="cyan" value={stats.coverage} format={(v) => formatPercent(v, 2)} loading={false} source={source} live />
            <StatCard index={2} label="Labeled rows" icon={FileCheck2} tone="lavender" value={stats.labeled} format={formatCount} loading={false} source={source} live />
            <StatCard index={3} label="Duplicate IDs" icon={CopyCheck} tone={stats.duplicates ? "fraud" : "blue"} value={stats.duplicates} format={formatCount} loading={false} source={source} live />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Coverage rows={rows} />
            <ChartCard title="Missing values" description="Share of selected transactions without each field."
              table={{ columns: ["Field", "Missing", "Share"], rows: stats.missing.map((field) =>
                [field.name, formatCount(field.count), formatPercent(field.fraction ?? 0, 2)]) }}>
              <div className="space-y-4">
                {stats.missing.map((field) => (
                  <div key={field.name}>
                    <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold">{field.name}</span>
                      <span className="tnum text-ink-2">{formatCount(field.count)} <strong className="ml-2 text-ink">{formatPercent(field.fraction ?? 0, 2)}</strong></span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-card-2">
                      <div aria-hidden className="h-full rounded-full bg-warn" style={{ width: `${100 * (field.fraction ?? 0)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </ChartCard>
          </div>
        </>}
      <LoadHistory data={data} />
    </>
  );
}

function SourceAudit() {
  const audit = useExport("source_quality");
  return (
    <Card>
      <CardHeader title="Source file checks" description="Original CSVs before ETL. These counts cover all source files regardless of the split selected above."
        action={<SourceTag>Exported report</SourceTag>} />
      <DataState query={audit} skeleton={<Skeleton className="h-40" />}>
        {(rows) => rows.length ? (
          <DataTable caption="Source file checks" columns={["File", "Rows", "Missing IDs", "Duplicate IDs", "Columns with gaps", "Over 50% missing"]}
            rows={rows.map((row) => [row.dataset, formatCount(row.total_records), formatCount(row.missing_ids), formatCount(row.duplicate_ids),
              `${row.columns_with_missing} of ${row.total_columns}`, formatCount(row.columns_above_50_percent)])} />
        ) : <EmptyState title="No source file checks available" />}
      </DataState>
    </Card>
  );
}

export default function DataInsightsPage() {
  const quality = useAnalytics("quality");
  return (
    <div className="space-y-5">
      <DataState query={quality} skeleton={<Skeleton className="h-96" />}>{(data) => <Warehouse data={data} />}</DataState>
      <SourceAudit />
    </div>
  );
}
