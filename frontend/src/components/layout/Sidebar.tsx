import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { motion } from "motion/react";
import { NavLink } from "react-router-dom";
import { usePreferences } from "@/state/preferences";
import { cn } from "@/utils/cn";
import { NAVIGATION } from "./navigation";

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" className="size-10 shrink-0 rounded-[13px] shadow-[0_8px_18px_-8px_rgb(101_120_247/0.8)]" />
      <span className={cn("text-xl font-extrabold tracking-tight", compact && "sr-only")}>FraudX</span>
    </span>
  );
}

export function NavItems({ compact, onNavigate, group }: { compact?: boolean; onNavigate?: () => void; group: string }) {
  return (
    <nav aria-label="Main" className="flex min-h-0 flex-col gap-1 overflow-y-auto p-1">
      {NAVIGATION.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={onNavigate}
          title={compact ? label : undefined}
          className={({ isActive }) =>
            cn(
              "group relative flex h-11 shrink-0 items-center gap-3 rounded-[15px] px-3.5 text-sm font-semibold transition-colors",
              isActive ? "text-ink" : "text-ink-2 hover:text-ink",
              compact && "justify-center px-0",
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  layoutId={`nav-${group}`}
                  className="absolute inset-0 rounded-[15px] border border-line bg-card shadow-soft"
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                />
              )}
              <Icon aria-hidden className={cn("relative size-[19px] shrink-0 transition-transform group-hover:scale-110", isActive && "text-primary-ink")} />
              <span className={cn("relative", compact && "sr-only")}>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const { collapsed, update } = usePreferences();
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className={cn("glass sticky top-4 z-20 mt-4 ml-4 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col rounded-[28px] p-4 shadow-soft transition-[width] duration-300 lg:flex", collapsed ? "w-[78px]" : "w-[248px]")}>
      <div className={cn("mb-8 pt-1", collapsed ? "self-center" : "px-1")}><Logo compact={collapsed} /></div>
      <NavItems compact={collapsed} group="desktop" />
      <button
        type="button"
        onClick={() => update({ collapsed: !collapsed })}
        aria-expanded={!collapsed}
        className={cn("mt-auto flex h-11 items-center gap-3 rounded-[15px] px-3.5 text-[13px] font-semibold text-ink-2 transition-colors hover:bg-card hover:text-ink", collapsed && "justify-center px-0")}
      >
        <Icon aria-hidden className="size-[18px]" />
        <span className={collapsed ? "sr-only" : ""}>{collapsed ? "Expand sidebar" : "Collapse"}</span>
      </button>
    </aside>
  );
}
