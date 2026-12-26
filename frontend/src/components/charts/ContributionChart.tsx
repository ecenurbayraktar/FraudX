import { motion } from "motion/react";
import { featureFamily } from "@/utils/features";
import { formatSigned } from "@/utils/format";
import { Legend } from "./ChartCard";

export interface Contribution { feature: string; value: number; detail?: string }

/** Diverging bars around zero. Direction, sign and color all say the same thing. */
export function ContributionChart({ items, digits = 2, raises = "Raises the score", lowers = "Lowers the score" }: { items: Contribution[]; digits?: number; raises?: string; lowers?: string }) {
  const max = Math.max(...items.map((item) => Math.abs(item.value)), Number.EPSILON);
  return (
    <div>
      <Legend items={[{ label: lowers, color: "var(--chart-legit)" }, { label: raises, color: "var(--chart-fraud)" }]} />
      <ul className="mt-5 space-y-1">
        {items.map(({ feature, value, detail }, i) => {
          const up = value > 0;
          return (
            <li key={feature} className="grid grid-cols-[minmax(0,8.5rem)_1fr_3.5rem] items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-card-2 sm:grid-cols-[minmax(0,12rem)_1fr_4rem]">
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold" title={feature}>{feature}</span>
                <span className="block truncate text-xs text-ink-2" title={detail ?? featureFamily(feature)}>{detail ?? featureFamily(feature)}</span>
              </span>
              <span aria-hidden className="relative h-4">
                <span className="absolute -inset-y-2 left-1/2 w-px bg-line-strong" />
                <motion.span
                  className="absolute inset-y-0"
                  style={{ background: up ? "var(--chart-fraud)" : "var(--chart-legit)", borderRadius: up ? "0 4px 4px 0" : "4px 0 0 4px", ...(up ? { left: "calc(50% + 1px)" } : { right: "calc(50% + 1px)" }) }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(Math.abs(value) / max) * 49}%` }}
                  transition={{ duration: 0.7, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
                />
              </span>
              <span className="tnum text-right text-[13px] font-bold">{formatSigned(value, digits)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
