import type { ReactNode } from "react";
import { useExport, useModelInfo, useOverview } from "@/api/queries";
import { DataState, Skeleton } from "@/components/DataState";
import { Card, CardHeader } from "@/components/ui/card";
import { inputClass, Segmented } from "@/components/ui/controls";
import { usePreferences, type Preferences } from "@/state/preferences";
import { useRiskBands } from "@/state/useRiskBands";
import { formatCount, formatDateTime } from "@/utils/format";

function Row({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-5 first:border-0 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-[1_1_14rem]"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-[13px] leading-relaxed text-ink-2">{description}</p></div>
      {children}
    </div>
  );
}

const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid gap-x-8 sm:grid-cols-2">
    {items.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line py-3"><dt className="text-[13px] text-ink-2">{label}</dt><dd className="tnum text-right text-sm font-semibold">{value}</dd></div>)}
  </dl>
);

export default function SettingsPage() {
  const { theme, motion, name, reduced, update } = usePreferences();
  const model = useModelInfo();
  const overview = useOverview();
  const manifest = useExport("manifest");
  const etl = useExport("etl_summary");
  const bands = useRiskBands();
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader title="Appearance" description="Saved in this browser." />
        <Row title="Theme" description="Light is the primary design.">
          <Segmented<Preferences["theme"]> label="Theme" value={theme} onChange={(value) => update({ theme: value })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]} />
        </Row>
        <Row title="Animation" description={`Motion is ${reduced ? "reduced" : "on"} right now. System follows your device setting.`}>
          <Segmented<Preferences["motion"]> label="Animation" value={motion} onChange={(value) => update({ motion: value })} options={[{ value: "system", label: "System" }, { value: "full", label: "Full" }, { value: "reduced", label: "Reduced" }]} />
        </Row>
        <Row title="Display name" description="Used in the welcome message. FraudX has no user accounts.">
          <input aria-label="Display name" value={name} maxLength={40} placeholder="Analyst" onChange={(event) => update({ name: event.target.value })} className={`${inputClass} sm:w-56`} />
        </Row>
      </Card>

      <Card>
        <CardHeader title="Risk levels" description="Set by the trained model and its recorded policies. The API has no setting to change them." />
        {bands ? (
          <Facts items={[
            ["High risk", `${(bands.highFrom * 100).toFixed(1)} and above`],
            ...(bands.mediumFrom === null ? [] : [["Medium risk", `${(bands.mediumFrom * 100).toFixed(1)} to ${(bands.highFrom * 100).toFixed(1)}`]] as [string, ReactNode][]),
            ["Low risk", `Below ${((bands.mediumFrom ?? bands.highFrom) * 100).toFixed(1)}`],
          ]} />
        ) : <Skeleton className="h-28" />}
        <p className="mt-5 text-[13px] leading-relaxed text-ink-2">High starts at the decision threshold with the best validation F1. Medium starts where the model would catch 80% of validation fraud. To try other values, use the threshold analysis under Model Performance.</p>
      </Card>

      <Card>
        <CardHeader title="Model" description="Reported by the running API." />
        <DataState query={model} skeleton={<Skeleton className="h-32" />}>
          {(info) => <Facts items={[["Type", info.model_type], ["Input features", formatCount(info.feature_count)], ["Boosting rounds", formatCount(info.best_iteration)], ["Decision threshold", info.threshold.toFixed(6)]]} />}
        </DataState>
      </Card>

      <Card>
        <CardHeader title="Data" description="IEEE-CIS Fraud Detection dataset, for educational use. Not connected to a bank." />
        <Facts items={[
          ["Warehouse transactions", overview.data ? formatCount(overview.data.total_transactions) : "Unavailable"],
          ["Scored transactions", overview.data ? formatCount(overview.data.scored_transactions) : "Unavailable"],
          ["Labeled transactions", etl.data ? formatCount(etl.data.train.rows) : "Not exported"],
          ["Results exported", manifest.data ? formatDateTime(manifest.data.exported_at) : "Not exported"],
        ]} />
      </Card>
    </div>
  );
}
