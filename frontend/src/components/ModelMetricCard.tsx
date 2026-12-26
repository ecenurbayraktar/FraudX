import { motion } from "motion/react";
import { AnimatedCounter } from "./AnimatedCounter";

export function ModelMetricCard({ label, value, help, index }: { label: string; value: number; help: string; index: number }) {
  return (
    <motion.article initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }} className="min-w-0 rounded-card border border-line bg-card p-5 shadow-soft">
      <h2 className="text-[13px] font-semibold text-ink-2">{label}</h2>
      <AnimatedCounter value={value} format={(v) => v.toFixed(3)} className="mt-2 block text-[28px] leading-none font-extrabold tracking-tight" />
      <div aria-hidden className="mt-4 h-1.5 overflow-hidden rounded-full bg-primary/15">
        <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--lavender))]" initial={{ width: 0 }} animate={{ width: `${value * 100}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-2">{help}</p>
    </motion.article>
  );
}
