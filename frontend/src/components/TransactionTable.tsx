import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { motion } from "motion/react";
import type { Alert } from "@/api/types";
import { cn } from "@/utils/cn";
import { formatAmount, formatRelativeTime, formatScore } from "@/utils/format";
import type { RiskLevel } from "@/utils/risk";
import { RiskBadge, StatusBadge } from "./badges";

export type SortKey = "transaction_id" | "transaction_amt" | "transaction_dt" | "risk_score";
export interface Sort { key: SortKey; descending: boolean }

const COLUMNS: { label: string; key?: SortKey; className?: string }[] = [
  { label: "Transaction", key: "transaction_id" },
  { label: "Amount", key: "transaction_amt", className: "text-right" },
  { label: "Relative time", key: "transaction_dt" },
  { label: "Fraud probability", key: "risk_score" },
  { label: "Risk category" },
  { label: "Prediction" },
  { label: "Review" },
];

export function ScoreBar({ score }: { score: number }) {
  return (
    <span className="flex items-center gap-3">
      <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-fraud/18">
        <span className="block h-full rounded-full bg-[linear-gradient(90deg,var(--lavender),var(--fraud))]" style={{ width: `${score}%` }} />
      </span>
      <span className="tnum font-bold">{formatScore(score)}%</span>
    </span>
  );
}

interface Props {
  alerts: Alert[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  onOpen: (id: number) => void;
  level: (alert: Alert) => RiskLevel;
}

export function TransactionTable({ alerts, sort, onSort, onOpen, level }: Props) {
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
            </tr>
          </thead>
          <tbody>
            {alerts.map((alert, i) => {
              const when = formatRelativeTime(alert.transaction_dt);
              return (
                <motion.tr key={alert.alert_id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: Math.min(i, 12) * 0.018 }} onClick={() => onOpen(alert.alert_id)} className="cursor-pointer border-b border-line transition-colors last:border-0 hover:bg-card-2">
                  <td className="py-3 pr-3 pl-6">
                    <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(alert.alert_id); }} className="tnum rounded font-semibold text-primary-ink hover:underline" aria-label={`Open transaction ${alert.transaction_id}`}>{alert.transaction_id}</button>
                  </td>
                  <td className="tnum px-3 text-right font-semibold">{formatAmount(alert.transaction_amt)}</td>
                  <td className="tnum px-3 whitespace-nowrap">{when.day}<span className="ml-2 text-ink-2">{when.time}</span></td>
                  <td className="px-3"><ScoreBar score={alert.risk_score} /></td>
                  <td className="px-3"><RiskBadge level={level(alert)} /></td>
                  <td className="px-3 whitespace-nowrap">Suspected fraud</td>
                  <td className="py-3 pr-6 pl-3"><StatusBadge status={alert.status} /></td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line border-t border-line lg:hidden">
        {alerts.map((alert) => {
          const when = formatRelativeTime(alert.transaction_dt);
          return (
            <li key={alert.alert_id}>
              <button type="button" onClick={() => onOpen(alert.alert_id)} className="w-full px-5 py-4 text-left transition-colors hover:bg-card-2">
                <span className="flex items-center justify-between gap-3">
                  <span className="tnum font-bold">{alert.transaction_id}</span>
                  <ScoreBar score={alert.risk_score} />
                </span>
                <span className="tnum mt-1.5 flex justify-between gap-3 text-[13px] text-ink-2">
                  <span>{when.day}, {when.time}</span>
                  <span>Amount {formatAmount(alert.transaction_amt)}</span>
                </span>
                <span className="mt-3 flex flex-wrap gap-2"><RiskBadge level={level(alert)} /><StatusBadge status={alert.status} /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
