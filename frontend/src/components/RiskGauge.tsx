import { motion } from "motion/react";
import { useId } from "react";
import { usePreferences } from "@/state/preferences";
import { formatScore } from "@/utils/format";
import { RISK_LABEL, type RiskLevel } from "@/utils/risk";
import { AnimatedCounter } from "./AnimatedCounter";
import { cn } from "@/utils/cn";

const COLORS: Record<RiskLevel, [string, string]> = {
  low: ["#67d9e8", "#35c9a5"],
  medium: ["#f7cf7d", "#f2a03a"],
  high: ["#a78bfa", "#f16b86"],
};
const RADIUS = 84;
const SWEEP = 270;
const point = (degrees: number, radius: number) => {
  const radians = ((degrees + 135) * Math.PI) / 180;
  return [100 + radius * Math.cos(radians), 100 + radius * Math.sin(radians)];
};
const [x0, y0] = point(0, RADIUS);
const [x1, y1] = point(SWEEP, RADIUS);
const ARC = `M ${x0} ${y0} A ${RADIUS} ${RADIUS} 0 1 1 ${x1} ${y1}`;

interface Props {
  /** 0 to 100, as returned by the API. */
  score: number;
  /** Decision threshold as a probability. */
  threshold: number;
  level: RiskLevel;
  className?: string;
}

export function RiskGauge({ score, threshold, level, className }: Props) {
  const id = useId();
  const { reduced } = usePreferences();
  const [from, to] = COLORS[level];
  // The gap is longer than the arc, so no second dash cap shows at its end.
  const dash = `${Math.max(score, 0.2)} 300`;
  const [tx0, ty0] = point(threshold * SWEEP, RADIUS - 13);
  const [tx1, ty1] = point(threshold * SWEEP, RADIUS + 13);
  return (
    <div
      role="img"
      aria-label={`Risk score ${formatScore(score)} out of 100. ${RISK_LABEL[level]}. Review threshold ${(threshold * 100).toFixed(1)}.`}
      className={cn("relative aspect-square w-full max-w-60", className)}
    >
      <div className="anim-breathe absolute inset-[18%] rounded-full blur-2xl" style={{ background: to, opacity: 0.35 }} />
      <svg viewBox="0 0 200 200" className="relative size-full" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <stop stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <path d={ARC} fill="none" stroke="var(--line)" strokeWidth="13" strokeLinecap="round" />
        <motion.path
          d={ARC}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="13"
          strokeLinecap="round"
          pathLength={100}
          initial={{ strokeDasharray: reduced ? dash : "0.2 300" }}
          animate={{ strokeDasharray: dash }}
          transition={{ duration: reduced ? 0 : 1.3, ease: [0.16, 1, 0.3, 1] }}
        />
        <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <div aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
        <AnimatedCounter value={score} format={formatScore} className="text-[44px] leading-none font-extrabold tracking-tight" />
        <span className="mt-1.5 text-xs font-medium text-ink-2">out of 100</span>
      </div>
      <span aria-hidden className="absolute inset-x-0 bottom-[4%] text-center text-xs font-semibold text-ink-2">Review at {(threshold * 100).toFixed(1)}</span>
    </div>
  );
}
