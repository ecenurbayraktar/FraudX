import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { AnimatedCounter } from "./AnimatedCounter";
import { SourceTag } from "./badges";
import { Skeleton } from "./DataState";

const TONES = {
  blue: "bg-primary/12 text-primary-ink",
  fraud: "bg-fraud/14 text-fraud-ink",
  lavender: "bg-lavender/18 text-primary-ink",
  cyan: "bg-cyan/22 text-[#0b7285] dark:text-cyan",
};

interface Props {
  label: string;
  icon: LucideIcon;
  tone: keyof typeof TONES;
  value: number | null | undefined;
  loading: boolean;
  format: (value: number) => string;
  source: string;
  live?: boolean;
  index: number;
  children?: ReactNode;
}

export function StatCard({ label, icon: Icon, tone, value, loading, format, source, live, index, children }: Props) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06 * index, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="group relative flex min-h-48 min-w-0 flex-col overflow-hidden rounded-card border border-line bg-card p-5 shadow-soft transition-shadow duration-300 hover:shadow-lift"
    >
      <div aria-hidden className={cn("absolute -top-16 -right-16 size-40 rounded-full opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100", TONES[tone])} />
      <div className="relative flex items-center gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", TONES[tone])}><Icon aria-hidden className="size-[18px]" /></span>
        <h2 className="text-[13px] leading-tight font-semibold text-ink-2">{label}</h2>
      </div>
      <div className="relative mt-4 text-[32px] leading-none font-extrabold tracking-tight">
        {loading ? <Skeleton className="h-8 w-32" /> : value === null || value === undefined ? <span className="text-lg font-bold text-ink-2">Unavailable</span> : <AnimatedCounter value={value} format={format} />}
      </div>
      <div className="relative mt-auto pt-4">{!loading && value != null && children}</div>
      <div className="relative mt-3"><SourceTag live={live}>{source}</SourceTag></div>
    </motion.article>
  );
}
