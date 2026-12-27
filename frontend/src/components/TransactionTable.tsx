import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { motion } from "motion/react";
import type { Alert, Transaction } from "@/api/types";
import { cn } from "@/utils/cn";
import { formatAmount, formatRelativeTime, formatScore } from "@/utils/format";
import { actualLabel, prediction, type Sort, type SortKey } from "@/utils/records";
import { RiskBadge, StatusBadge } from "./badges";

type Row = Alert | Transaction;

const rowId = (row: Row) => "alert_id" in row ? row.alert_id : row.transaction_id;

function Risk({ row }: { row: Row }) {
  const level = "risk_level" in row ? row.risk_level : "high";
  return level === "unscored"
    ? <span className="rounded-full bg-card-2 px-3 py-1 text-xs font-semibold text-ink-2">Unscored</span>
    : <RiskBadge level={level} />;
}

function Outcome({ row }: { row: Row }) {
  if ("status" in row) return <StatusBadge status={row.status} />;
  return <span className={row.is_fraud ? "font-semibold text-fraud-ink" : "text-ink-2"}>{actualLabel(row.is_fraud)}</span>;
}

const COLUMNS: { label: string; key?: SortKey; className?: string }[] = [
  { label: "Transaction", key: "transaction_id" },
  { label: "Amount", key: "transaction_amt", className: "text-right" },
  { label: "Relative time", key: "transaction_dt" },
  { label: "Risk score", key: "risk_score" },
  { label: "Risk category" },
  { label: "Prediction" },
];

function ScoreBar({ score }: { score: number | null }) {
  if (score === null) return <span className="text-ink-3" aria-label="No score">&mdash;</span>;
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-fraud/18">
        <span className="block h-full rounded-full bg-[linear-gradient(90deg,var(--lavender),var(--fraud))]" style={{ width: `${score}%` }} />
      </span>
      <span className="tnum font-bold">{formatScore(score)}</span>
    </span>
  );
}

interface Props {
  rows: Row[];
  alerts: boolean;
  sort: Sort;
  onSort: (key: SortKey) => void;
  onOpen: (id: number) => void;
}

export function TransactionTable({ rows, alerts, sort, onSort, onOpen }: Props) {
  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="border-y border-line text-left text-[13px] text-ink-2">
              {COLUMNS.map(({ label, key, className }) => {
                const active = key === sort.key;
                const Icon = active ? (sort.descending ? ArrowDown : ArrowUp) : ChevronsUpDown;
                return (
                  <th key={label} scope="col" aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined} className={cn("px-3 py-1.5 font-semibold first:pl-6 last:pr-6", className)}>
                    {key ? (
                      <button type="button" onClick={() => onSort(key)} className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg hover:text-ink", active && "text-ink")}>
                        {label} <Icon aria-hidden className="size-3.5" />
                      </button>
                    ) : label}
                  </th>
                );
              })}
              <th scope="col" className="px-3 pr-6 font-semibold">{alerts ? "Review" : "Actual label"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const when = formatRelativeTime(row.transaction_dt);
              return (
                <motion.tr key={rowId(row)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: Math.min(i, 12) * 0.018 }} onClick={() => onOpen(rowId(row))} className="cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-card-2">
                  <td className="py-3 pr-3 pl-6">
                    <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(rowId(row)); }} className="tnum rounded font-semibold text-primary-ink hover:underline" aria-label={`Open transaction ${row.transaction_id}`}>{row.transaction_id}</button>
                  </td>
                  <td className="tnum px-3 text-right font-semibold">{formatAmount(row.transaction_amt)}</td>
                  <td className="tnum px-3 whitespace-nowrap">{when.day}<span className="ml-2 text-ink-2">{when.time}</span></td>
                  <td className="px-3"><ScoreBar score={row.risk_score} /></td>
                  <td className="px-3"><Risk row={row} /></td>
                  <td className="px-3 whitespace-nowrap">{"is_flagged" in row ? prediction(row.is_flagged) : "Flagged"}</td>
                  <td className="py-3 pr-6 pl-3"><Outcome row={row} /></td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line border-t border-line lg:hidden">
        {rows.map((row) => {
          const when = formatRelativeTime(row.transaction_dt);
          return (
            <li key={rowId(row)}>
              <button type="button" onClick={() => onOpen(rowId(row))} className="w-full px-5 py-4 text-left transition-colors hover:bg-card-2">
                <span className="flex items-center justify-between gap-3">
                  <span className="tnum font-bold">{row.transaction_id}</span>
                  <ScoreBar score={row.risk_score} />
                </span>
                <span className="tnum mt-1.5 flex justify-between gap-3 text-[13px] text-ink-2">
                  <span>{when.day}, {when.time}</span>
                  <span>Amount {formatAmount(row.transaction_amt)}</span>
                </span>
                <span className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <Risk row={row} />
                  {"is_flagged" in row && row.is_flagged !== null && <span>{prediction(row.is_flagged)}</span>}
                  {"is_fraud" in row && <span className="text-ink-2">Actual label</span>}
                  <Outcome row={row} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
