import { CircleCheck, CircleDot, Clock3, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { AlertStatus } from "@/api/types";
import { cn } from "@/utils/cn";
import { RISK_LABEL, type RiskLevel } from "@/utils/risk";

const base = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5";

const RISK = {
  low: { icon: ShieldCheck, style: "bg-safe/14 text-safe-ink" },
  medium: { icon: TriangleAlert, style: "bg-warn/18 text-warn-ink" },
  high: { icon: ShieldAlert, style: "bg-fraud/14 text-fraud-ink" },
};
export function RiskBadge({ level }: { level: RiskLevel }) {
  const { icon: Icon, style } = RISK[level];
  return <span className={cn(base, style)}><Icon aria-hidden />{RISK_LABEL[level]}</span>;
}

export const STATUS_LABEL: Record<AlertStatus, string> = { open: "Open", in_review: "In review", closed: "Closed" };
const STATUS = {
  open: { icon: CircleDot, style: "bg-primary/12 text-primary-ink" },
  in_review: { icon: Clock3, style: "bg-warn/18 text-warn-ink" },
  closed: { icon: CircleCheck, style: "bg-card-2 text-ink-2" },
};
export function StatusBadge({ status }: { status: AlertStatus }) {
  const { icon: Icon, style } = STATUS[status];
  return <span className={cn(base, style)}><Icon aria-hidden />{STATUS_LABEL[status]}</span>;
}

/** Says where a number comes from: the live service or a recorded evaluation. */
export function SourceTag({ live, children }: { live?: boolean; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
      <span aria-hidden className={cn("size-1.5 rounded-full", live ? "bg-safe" : "bg-lavender")} />
      {children}
    </span>
  );
}
