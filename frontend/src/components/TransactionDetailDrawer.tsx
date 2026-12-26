import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useAlert, useUpdateAlert } from "@/api/queries";
import type { AlertDetail, AlertStatus } from "@/api/types";
import { RiskBadge, STATUS_LABEL } from "@/components/badges";
import { DataState, Skeleton } from "@/components/DataState";
import { RiskGauge } from "@/components/RiskGauge";
import { Button } from "@/components/ui/button";
import { inputClass, Segmented } from "@/components/ui/controls";
import { formatAmount, formatDateTime, formatProbability, formatRelativeTime, shortVersion } from "@/utils/format";

function Review({ alert }: { alert: AlertDetail }) {
  const [note, setNote] = useState("");
  const update = useUpdateAlert(alert.alert_id);
  const save = (body: { status?: AlertStatus; analyst_note?: string }, message: string) =>
    update.mutate(body, {
      onSuccess: () => {
        toast.success(message);
        if (body.analyst_note) setNote("");
      },
      onError: (error) => toast.error("The change was not saved", { description: error.message }),
    });
  return (
    <section className="space-y-4">
      <h3 className="font-bold">Review</h3>
      <Segmented
        label="Review status"
        className="flex"
        value={alert.status}
        disabled={update.isPending}
        onChange={(status) => save({ status }, `Alert moved to ${STATUS_LABEL[status].toLowerCase()}`)}
        options={(Object.keys(STATUS_LABEL) as AlertStatus[]).map((value) => ({ value, label: STATUS_LABEL[value] }))}
      />
      {alert.analyst_note && (
        <div className="rounded-tile bg-card-2 p-4">
          <h4 className="mb-1.5 text-xs font-semibold text-ink-2">Analyst notes</h4>
          <p className="text-[13px] leading-relaxed break-words whitespace-pre-wrap">{alert.analyst_note}</p>
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim()) save({ analyst_note: note.trim() }, "Note added");
        }}
      >
        <label htmlFor="note" className="mb-1.5 block text-[13px] font-semibold">Add a note</label>
        <textarea id="note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} aria-describedby="note-help" className={`${inputClass} h-auto resize-y py-3`} />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p id="note-help" className="text-xs text-ink-2">Saved notes cannot be edited or removed.</p>
          <Button type="submit" size="sm" disabled={!note.trim() || update.isPending}>{update.isPending ? "Saving…" : "Add note"}</Button>
        </div>
      </form>
    </section>
  );
}

function Detail({ alert }: { alert: AlertDetail }) {
  const when = formatRelativeTime(alert.transaction_dt);
  const facts: [string, ReactNode][] = [
    ["Amount", formatAmount(alert.transaction_amt)],
    ["Relative time", `${when.day}, ${when.time}`],
    ["Fraud probability", formatProbability(alert.fraud_probability)],
    ["Decision threshold", alert.threshold.toFixed(4)],
    ["Prediction", "Suspected fraud"],
    ["Scored", formatDateTime(alert.scored_at)],
    ["Alert ID", alert.alert_id],
    ["Model", <span key="v" title={alert.model_version}>{shortVersion(alert.model_version)}</span>],
  ];
  return (
    <div className="space-y-7">
      <div className="flex flex-col items-center rounded-card border border-line p-5" style={{ background: "var(--hero)" }}>
        <RiskGauge score={alert.risk_score} threshold={alert.threshold} level="high" />
        <RiskBadge level="high" />
        <p className="mt-3 max-w-xs text-center text-[13px] leading-relaxed text-ink-2">The score reached the review threshold. It ranks this transaction for checking and does not confirm fraud.</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0"><dt className="text-xs text-ink-2">{label}</dt><dd className="tnum mt-1 text-sm font-semibold break-words">{value}</dd></div>
        ))}
      </dl>
      <p className="rounded-tile bg-card-2 p-4 text-[13px] leading-relaxed text-ink-2">
        The API does not return SHAP values for stored transactions. See <Link to="/explainability" className="font-semibold text-primary-ink underline">Explainable AI</Link> for what drives the model overall.
      </p>
      <Review alert={alert} />
    </div>
  );
}

export function TransactionDetailDrawer({ alertId, onClose }: { alertId: number | null; onClose: () => void }) {
  const query = useAlert(alertId);
  return (
    <Dialog.Root open={alertId !== null} onOpenChange={(open) => !open && onClose()}>
      <AnimatePresence>
        {alertId !== null && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild><motion.div className="fixed inset-0 z-40 bg-[#20243a]/30 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} /></Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col overflow-hidden bg-card shadow-lift sm:inset-y-3 sm:right-3 sm:w-[460px] sm:rounded-[28px]" initial={{ x: "105%" }} animate={{ x: 0 }} exit={{ x: "105%" }} transition={{ type: "spring", stiffness: 320, damping: 36 }}>
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-card px-6 py-4">
                  <Dialog.Title className="tnum text-lg font-bold tracking-tight">{query.data ? `Transaction ${query.data.transaction_id}` : "Transaction"}</Dialog.Title>
                  <Dialog.Close aria-label="Close details" className="grid size-10 place-items-center rounded-full bg-card-2 text-ink-2 hover:text-ink"><X className="size-4" /></Dialog.Close>
                </header>
                <div className="min-h-0 overflow-y-auto overscroll-contain p-6">
                  <DataState query={query} skeleton={<div className="space-y-5"><Skeleton className="h-72" /><Skeleton className="h-40" /></div>}>{(alert) => <Detail key={alert.alert_id} alert={alert} />}</DataState>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
