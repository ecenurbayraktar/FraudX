import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, RotateCcw, Search } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useRecords } from "@/api/queries";
import { DataState, EmptyState, Skeleton } from "@/components/DataState";
import { TransactionDetailDrawer } from "@/components/TransactionDetailDrawer";
import { TransactionTable } from "@/components/TransactionTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { inputClass } from "@/components/ui/controls";
import { formatCount } from "@/utils/format";
import { PAGE_SIZE, recordQuery, SORT_LABELS, type SortKey } from "@/utils/records";

export default function TransactionsPage({ alerts = false }: { alerts?: boolean }) {
  const [params, setParams] = useSearchParams();
  // Preserve links from notifications created before Alerts had its own route.
  if (!alerts && params.has("alert")) return <Navigate replace to={`/alerts?${params}`} />;
  const idKey = alerts ? "alert" : "id";
  const id = Number(params.get(idKey));
  function change(values: Record<string, string>, replace = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (!value || value === "all") next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace });
  }
  const filter = (values: Record<string, string>) => change({ ...values, page: "" }, true);
  const { q, fields, sort, page, search } = recordQuery(params, alerts);
  const onSort = (key: SortKey) =>
    filter({ sort_by: key, order: sort.key === key && sort.descending ? "asc" : "desc" });
  const Direction = sort.descending ? ArrowDown : ArrowUp;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2">
        <p>{alerts ? "Review flagged transactions across all model versions." : "All warehouse transactions, with the latest score for each ID."}</p>
        {alerts ? <Link className="font-semibold text-primary-ink hover:underline" to="/transactions">Browse all transactions</Link> :
          <Button asChild variant="outline" size="sm"><Link to="/transactions?label=fraud&prediction=not_flagged">Show missed fraud</Link></Button>}
      </div>
      <Card className="overflow-hidden p-0 sm:p-0">
        <div className="flex flex-wrap items-end gap-3 p-5 sm:p-6">
          <label className="relative min-w-44 flex-[2_1_12rem]">
            <span className="mb-1.5 block text-xs font-semibold text-ink-2">Transaction ID</span>
            <Search aria-hidden className="pointer-events-none absolute bottom-3.5 left-3.5 size-4 text-ink-3" />
            <input type="search" inputMode="numeric" value={q} maxLength={19} onChange={(event) => filter({ q: event.target.value.replace(/\D/g, "") })} placeholder="Full or partial ID" className={`${inputClass} pl-10`} />
          </label>
          {fields.map(({ key, label, options, value }) => (
            <label key={key} className="min-w-36 flex-1">
              <span className="mb-1.5 block text-xs font-semibold text-ink-2">{label}</span>
              <select className={inputClass} value={value} onChange={(event) => filter({ [key]: event.target.value })}>
                {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          ))}
          <div className="flex gap-2 lg:hidden">
            <select className={inputClass} aria-label="Sort by" value={sort.key} onChange={(event) => onSort(event.target.value as SortKey)}>
              {Object.entries(SORT_LABELS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
            <Button variant="outline" size="icon" aria-label={sort.descending ? "Sort ascending" : "Sort descending"} onClick={() => onSort(sort.key)}><Direction /></Button>
          </div>
          <Button variant="ghost" onClick={() => setParams({})} disabled={!params.size}><RotateCcw /> Reset</Button>
        </div>
        {q && !/^\d{1,19}$/.test(q) ? <EmptyState title="Enter a numeric transaction ID" /> :
          <Results alerts={alerts} search={search} page={page} sort={sort} onSort={onSort}
            onOpen={(value) => change({ [idKey]: String(value) })}
            go={(value) => change({ page: String(value) })} />}
      </Card>
      <p className="text-xs leading-relaxed text-ink-2">Time is relative to the dataset start. The source does not specify a currency.</p>
      <TransactionDetailDrawer alerts={alerts} id={Number.isSafeInteger(id) && id > 0 ? id : null} onClose={() => change({ [idKey]: "" }, true)} />
    </div>
  );
}

interface ResultsProps {
  alerts: boolean;
  search: string;
  page: number;
  sort: ReturnType<typeof recordQuery>["sort"];
  onSort: (key: SortKey) => void;
  onOpen: (id: number) => void;
  go: (page: number) => void;
}

function Results({ alerts, search, page, sort, onSort, onOpen, go }: ResultsProps) {
  const query = useRecords(alerts ? "alerts" : "transactions", search);
  return (
    <DataState query={query} skeleton={<Skeleton className="h-[560px]" />}>
      {({ items, total, offset }) => {
        const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        if (!items.length) return (
          <EmptyState title={total ? "This page is empty" : `No matching ${alerts ? "alerts" : "transactions"}`}
            action={page > 1 && <Button variant="outline" size="sm" onClick={() => go(1)}>First page</Button>}>
            Try a different ID or reset the filters.
          </EmptyState>
        );
        return (
          <>
            <TransactionTable rows={items} alerts={alerts} sort={sort} onSort={onSort} onOpen={onOpen} />
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-6">
              <p role="status" className="tnum text-[13px] text-ink-2">
                {formatCount(offset + 1)}–{formatCount(offset + items.length)} of {formatCount(total)}
              </p>
              <nav aria-label="Pages" className="flex items-center gap-2">
                <Button variant="outline" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft /></Button>
                <span className="tnum min-w-24 text-center text-[13px] font-semibold">Page {formatCount(page)} of {formatCount(pages)}</span>
                <Button variant="outline" size="icon" aria-label="Next page" disabled={page >= pages} onClick={() => go(page + 1)}><ChevronRight /></Button>
              </nav>
            </footer>
          </>
        );
      }}
    </DataState>
  );
}
