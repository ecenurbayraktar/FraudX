import { Bell, Menu, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog, Popover } from "radix-ui";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useHealth, useTopAlerts } from "@/api/queries";
import { usePreferences } from "@/state/preferences";
import { cn } from "@/utils/cn";
import { formatAmount, formatScore } from "@/utils/format";
import { NAVIGATION } from "./navigation";
import { Logo, NavItems } from "./Sidebar";

const iconButton = "relative grid size-11 shrink-0 place-items-center rounded-full border border-line bg-card text-ink-2 shadow-soft transition-colors hover:text-ink [&_svg]:size-[18px]";

function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={cn(iconButton, "lg:hidden")} aria-label="Open menu"><Menu /></Dialog.Trigger>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div className="fixed inset-0 z-40 bg-[#20243a]/35 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.div className="fixed inset-y-0 left-0 z-50 w-[min(300px,86vw)] overflow-y-auto rounded-r-[28px] bg-bg p-5 shadow-lift" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 340, damping: 36 }}>
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <div className="mb-7 flex items-center justify-between">
                  <Logo />
                  <Dialog.Close className={iconButton} aria-label="Close menu"><X /></Dialog.Close>
                </div>
                <NavItems group="mobile" onNavigate={() => setOpen(false)} />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function Notifications() {
  const alerts = useTopAlerts(5);
  const top = alerts.data?.items ?? [];
  // Seen means the panel was opened while this alert led the queue.
  const [seen, setSeen] = useState(() => localStorage.getItem("fraudx.seen"));
  const latest = top[0] ? String(top[0].alert_id) : null;
  const unread = latest !== null && latest !== seen;
  return (
    <Popover.Root
      onOpenChange={(open) => {
        if (!open || !latest) return;
        setSeen(latest);
        localStorage.setItem("fraudx.seen", latest);
      }}
    >
      <Popover.Trigger className={iconButton} aria-label={unread ? "Notifications, new alerts" : "Notifications"}>
        <Bell />
        {unread && <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-card bg-fraud" />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={10} collisionPadding={16} asChild>
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.18 }} className="z-40 w-[min(360px,calc(100vw-2rem))] origin-top-right rounded-card border border-line bg-card p-3 shadow-lift">
            <h2 className="px-3 pt-2 pb-2 text-sm font-bold">Highest-risk open alerts</h2>
            {top.map((alert) => (
              <Popover.Close asChild key={alert.alert_id}>
                <Link to={`/alerts?alert=${alert.alert_id}`} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 transition-colors hover:bg-card-2">
                  <span aria-hidden className="size-2 shrink-0 rounded-full bg-fraud" />
                  <span className="min-w-0 flex-1">
                    <span className="tnum block text-[13px] font-semibold">Transaction {alert.transaction_id}</span>
                    <span className="tnum block text-xs text-ink-2">Amount {formatAmount(alert.transaction_amt)}</span>
                  </span>
                  <span className="tnum text-[13px] font-bold">{formatScore(alert.risk_score)}</span>
                </Link>
              </Popover.Close>
            ))}
            {!top.length && <p className="px-3 pb-3 text-[13px] text-ink-2">{alerts.error ? "Alerts are unavailable right now." : alerts.isPending ? "Loading alerts…" : "No open alerts."}</p>}
          </motion.div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function SystemStatus() {
  const health = useHealth();
  const state = health.data?.model_loaded ? "online" : health.error ? "offline" : "checking";
  const label = { online: "API online", offline: "API offline", checking: "Checking API" }[state];
  return (
    <span role="status" className="hidden h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-[13px] font-semibold text-ink-2 shadow-soft md:flex">
      <span aria-hidden className={cn("size-2 rounded-full", state === "online" ? "bg-safe shadow-[0_0_0_4px_color-mix(in_srgb,var(--safe)_22%,transparent)]" : state === "offline" ? "bg-fraud" : "bg-line-strong")} />
      {label}
    </span>
  );
}

export function TopNavbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { name } = usePreferences();
  const title = NAVIGATION.find((item) => item.to === pathname)?.label ?? "Page not found";
  return (
    <header className="flex items-center gap-2.5 py-4 sm:gap-3">
      <MobileMenu />
      <h1 className="mr-auto min-w-0 truncate text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
      <form
        role="search"
        className="relative hidden xl:block"
        onSubmit={(event) => {
          event.preventDefault();
          const query = String(new FormData(event.currentTarget).get("q")).trim();
          navigate(query ? `/transactions?q=${encodeURIComponent(query)}` : "/transactions");
          event.currentTarget.reset();
        }}
      >
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-3" />
        <input name="q" pattern="[0-9]{1,19}" maxLength={19} type="search" inputMode="numeric" aria-label="Search transactions by ID" placeholder="Search transaction ID" className="h-11 w-60 rounded-full border border-line bg-card pr-4 pl-10 text-[13px] shadow-soft transition-[border-color] placeholder:text-ink-3 focus:border-primary focus:outline-none" />
      </form>
      <SystemStatus />
      <Notifications />
      <Link to="/settings" aria-label="Profile and settings" className="grid size-11 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#4f61e6,#8257e0)] text-sm font-bold text-white shadow-soft">
        {(name.trim()[0] ?? "A").toUpperCase()}
      </Link>
    </header>
  );
}
