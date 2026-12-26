import { ChevronLeft, ChevronRight, Info, RotateCcw, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MAX_ALERTS, useAllAlerts } from "@/api/queries";
import type { Alert, AlertStatus } from "@/api/types";
import { STATUS_LABEL } from "@/components/badges";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { TransactionDetailDrawer } from "@/components/TransactionDetailDrawer";
import { TransactionTable, type Sort, type SortKey } from "@/components/TransactionTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass, Segmented } from "@/components/ui/controls";
import { useRiskBands } from "@/state/useRiskBands";
import { formatCount } from "@/utils/format";
import { riskLevel } from "@/utils/risk";

const PAGE_SIZE = 20;
const SCORES = { all: [0, 101], "95": [95, 101], "85": [85, 95], under: [0, 85] } as const;
type ScoreRange = keyof typeof SCORES;

function Explorer({ items, total, onOpen }: { items: Alert[]; total: number; onOpen: (id: number) => void }) {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const search = useDeferredValue(query.trim());
  const [status, setStatus] = useState<AlertStatus | "all">("all");
  const [range, setRange] = useState<ScoreRange>("all");
  const [sort, setSort] = useState<Sort>({ key: "risk_score", descending: true });
  const [page, setPage] = useState(0);
  const bands = useRiskBands();

  const rows = useMemo(() => {
    const [low, high] = SCORES[range];
    const direction = sort.descending ? -1 : 1;
    return items
      .filter((a) => (status === "all" || a.status === status) && a.risk_score >= low && a.risk_score < high && String(a.transaction_id).includes(search))
      .sort((a, b) => {
        const [x, y] = [a[sort.key], b[sort.key]];
        // Unknown amounts stay last in both directions.
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        return (x - y) * direction || a.alert_id - b.alert_id;
      });
  }, [items, status, range, sort, search]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const setQuery = (value: string) => {
    setPage(0);
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set("q", value);
      else next.delete("q");
      return next;
    }, { replace: true });
  };
  const onSort = (key: SortKey) => {
    setPage(0);
    setSort((old) => ({ key, descending: old.key === key ? !old.descending : true }));
  };
  const reset = () => {
    setQuery("");
    setStatus("all");
    setRange("all");
  };
  const filtered = Boolean(query) || status !== "all" || range !== "all";

  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex flex-wrap items-end gap-4 p-5 sm:p-6">
        <label className="relative min-w-52 flex-[1_1_14rem]">
          <span className="mb-1.5 block text-xs font-semibold text-ink-2">Transaction ID</span>
          <Search aria-hidden className="pointer-events-none absolute bottom-3.5 left-3.5 size-4 text-ink-3" />
          <input type="search" inputMode="numeric" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Full or partial ID" className={`${inputClass} pl-10`} />
        </label>
        <div className="max-w-full">
          <span className="mb-1.5 block text-xs font-semibold text-ink-2">Review status</span>
          <Segmented label="Review status" value={status} onChange={(value) => { setPage(0); setStatus(value); }} options={[{ value: "all", label: "All" }, ...(Object.keys(STATUS_LABEL) as AlertStatus[]).map((value) => ({ value, label: STATUS_LABEL[value] }))]} />
        </div>
        <div className="max-w-full">
          <span className="mb-1.5 block text-xs font-semibold text-ink-2">Risk score</span>
          <Segmented label="Risk score" value={range} onChange={(value) => { setPage(0); setRange(value); }} options={[{ value: "all", label: "All" }, { value: "95", label: "95+" }, { value: "85", label: "85–95" }, { value: "under", label: "Under 85" }]} />
        </div>
        <Button variant="ghost" onClick={reset} disabled={!filtered}><RotateCcw /> Reset</Button>
      </div>

      {rows.length ? (
        <TransactionTable key={`${current}-${sort.key}-${sort.descending}-${status}-${range}`} alerts={rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)} sort={sort} onSort={onSort} onOpen={onOpen} level={(alert) => (bands ? riskLevel(alert.risk_score / 100, bands) : "high")} />
      ) : (
        <div className="px-6 pb-6">
          <EmptyState title={items.length ? "No transactions match these filters" : "No flagged transactions"} action={filtered && <Button variant="outline" size="sm" className="mt-2" onClick={reset}>Reset filters</Button>}>
            {items.length ? "Transactions below the review threshold are not listed here." : "Run batch scoring to fill the queue."}
          </EmptyState>
        </div>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
        <p role="status" className="tnum text-[13px] text-ink-2">
          {rows.length ? `${formatCount(current * PAGE_SIZE + 1)}–${formatCount(Math.min(rows.length, (current + 1) * PAGE_SIZE))} of ${formatCount(rows.length)}` : "0 results"}
          {total > MAX_ALERTS && `, from the ${formatCount(MAX_ALERTS)} highest scores`}
        </p>
        <nav aria-label="Pages" className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft /></Button>
          <span className="tnum min-w-24 text-center text-[13px] font-semibold">Page {current + 1} of {pages}</span>
          <Button variant="outline" size="icon" aria-label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}><ChevronRight /></Button>
        </nav>
      </footer>
    </Card>
  );
}

export default function TransactionsPage() {
  const alerts = useAllAlerts();
  const [params, setParams] = useSearchParams();
  const selected = Number(params.get("alert"));
  const select = (id: number | null) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (id) next.set("alert", String(id));
      else next.delete("alert");
      return next;
    });
  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-2">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-ink" />
        <span>These are the transactions the model flagged for review. The API does not list transactions below the threshold. Time is counted from an undisclosed start date, and the dataset names no currency.</span>
      </p>
      <DataState query={alerts} skeleton={<Skeleton className="h-[640px] rounded-card" />}>{(data) => <Explorer {...data} onOpen={select} />}</DataState>
      <TransactionDetailDrawer alertId={Number.isInteger(selected) && selected > 0 ? selected : null} onClose={() => select(null)} />
    </div>
  );
}
