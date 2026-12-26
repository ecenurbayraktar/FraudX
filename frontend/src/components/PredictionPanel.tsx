import { Braces, Plus, RotateCcw, ScanSearch } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useExport } from "@/api/queries";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { inputClass, Switch } from "@/components/ui/controls";
import { featureFamily, parseFeatures, withDerived, type FeatureVector } from "@/utils/features";
import { cn } from "@/utils/cn";

const CATEGORIES = [
  ["ProductCD", "Product code"], ["card4", "Card network"], ["card6", "Card type"],
  ["DeviceType", "Device type"], ["P_emaildomain", "Payer email domain"], ["R_emaildomain", "Recipient email domain"],
] as const;
const FIXED = new Set(["TransactionAmt", "TransactionAmt_log", "TransactionHour", "has_identity", "has_device_info", ...CATEGORIES.map(([name]) => `${name}_freq`)]);

/** Same limits as backend/app/validation.py. */
function check(name: string, value: number): string | null {
  if (!Number.isFinite(value) || Math.abs(value) > 3.4028234663852886e38) return "Enter a number";
  if (name === "TransactionHour" && (!Number.isInteger(value) || value < 0 || value > 23)) return "Use a whole number from 0 to 23";
  if (name.startsWith("has_") && value !== 0 && value !== 1) return "Use 0 or 1";
  if (name === "missing_count" && (!Number.isInteger(value) || value < 0)) return "Use a whole number, 0 or more";
  if ((name === "missing_ratio" || name.endsWith("_freq")) && (value < 0 || value > 1)) return "Use a number from 0 to 1";
  if (name === "TransactionAmt" && value < 0) return "Use 0 or more";
  return null;
}

function Field({ label, hint, error, id, children }: { label: string; hint?: string; error?: string | null; id: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block truncate text-[13px] font-semibold" title={label}>{label}</label>
      {children}
      {(error || hint) && <p id={`${id}-help`} className={cn("mt-1.5 text-xs", error ? "font-semibold text-fraud-ink" : "truncate text-ink-2")} title={hint}>{error ?? hint}</p>}
    </div>
  );
}

interface NumberFieldProps { name: string; label?: string; hint?: string; value: number | null; onChange: (value: number | null) => void; onValidity: (name: string, valid: boolean) => void }

function NumberField({ name, label = name, hint = featureFamily(name), value, onChange, onValidity }: NumberFieldProps) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const [error, setError] = useState<string | null>(null);
  return (
    <Field id={name} label={label} hint={hint} error={error}>
      <input
        id={name}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder="Unknown"
        aria-invalid={Boolean(error)}
        aria-describedby={`${name}-help`}
        className={cn(inputClass, "tnum", error && "border-fraud")}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          const next = raw.trim() === "" ? null : Number(raw);
          const problem = next === null ? null : check(name, next);
          setError(problem);
          onValidity(name, !problem);
          if (!problem) onChange(next);
        }}
      />
    </Field>
  );
}

function CategoryField({ name, label, mapping, value, onChange }: { name: string; label: string; mapping: Record<string, number>; value: number | null; onChange: (value: number) => void }) {
  // The encoder stores how common a value was in training. Unseen and missing values become 0.
  const options = useMemo(() => Object.entries(mapping).sort((a, b) => b[1] - a[1]).slice(0, 12), [mapping]);
  const known = value === 0 ? "" : options.find(([, frequency]) => frequency === value)?.[0];
  return (
    <Field id={name} label={label}>
      <select id={name} value={known ?? "custom"} onChange={(event) => onChange(event.target.value ? mapping[event.target.value] : 0)} className={cn(inputClass, "cursor-pointer")}>
        <option value="">Unknown or unseen</option>
        {known === undefined && <option value="custom" disabled>Custom value</option>}
        {options.map(([option]) => <option key={option} value={option}>{option}</option>)}
      </select>
    </Field>
  );
}

interface Props { template: FeatureVector; pending: boolean; onChange: () => void; onSubmit: (features: FeatureVector, edited: string[]) => void }

export function PredictionPanel({ template, pending, onChange, onSubmit }: Props) {
  const mappings = useExport("frequency_mappings");
  const shap = useExport("shap_global");
  const [features, setFeatures] = useState(template);
  const [extra, setExtra] = useState<string[]>([]);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [picker, setPicker] = useState("");
  const [json, setJson] = useState<{ open: boolean; text: string; error: string | null }>({ open: false, text: "", error: null });

  const names = useMemo(() => Object.keys(template), [template]);
  const signals = useMemo(() => {
    const ranked = (shap.data ?? []).map((row) => row.feature).filter((name) => name in template && !FIXED.has(name));
    return ranked.length ? ranked.slice(0, 8) : ["C1", "C13", "C14", "card1"].filter((name) => name in template);
  }, [shap.data, template]);

  const set = (name: string, value: number | null) => {
    setFeatures((old) => withDerived({ ...old, [name]: value }));
    onChange();
  };
  const onValidity = (name: string, valid: boolean) => setInvalid((old) => (valid ? old.filter((n) => n !== name) : [...new Set([...old, name])]));
  const replace = (next: FeatureVector) => {
    setFeatures(next);
    setInvalid([]);
    setRevision((n) => n + 1);
    onChange();
  };
  const addFeature = () => {
    if (!names.includes(picker) || FIXED.has(picker) || signals.includes(picker) || extra.includes(picker)) return;
    setExtra([...extra, picker]);
    setPicker("");
  };
  const field = (name: string, label?: string, hint?: string) => (
    <NumberField key={`${name}-${revision}`} name={name} label={label} hint={hint} value={features[name]} onChange={(value) => set(name, value)} onValidity={onValidity} />
  );

  return (
    <Card>
      <CardHeader
        title="Transaction inputs"
        description={`The model reads ${names.length} features. You start from the API's synthetic example, where the amount is 100 and the rest are 0.`}
        action={<Button variant="ghost" size="sm" onClick={() => { setExtra([]); replace(template); }}><RotateCcw /> Reset</Button>}
      />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!invalid.length) onSubmit(features, names.filter((name) => features[name] !== template[name] && name !== "TransactionAmt_log"));
        }}
        className="space-y-8"
      >
        <fieldset>
          <legend className="mb-4 text-sm font-bold">Transaction</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("TransactionAmt", "Amount", "Its logarithm is filled in for you")}
            {field("TransactionHour", "Hour of day", "0 to 23, relative to the dataset")}
            {CATEGORIES.map(([name, label]) => mappings.data?.[name]
              ? <CategoryField key={name} name={`${name}_freq`} label={label} mapping={mappings.data[name]} value={features[`${name}_freq`]} onChange={(value) => set(`${name}_freq`, value)} />
              : field(`${name}_freq`, label, "Training frequency from 0 to 1"))}
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {([["has_identity", "Identity record exists"], ["has_device_info", "Device details exist"]] as const).map(([name, label]) => (
              <label key={name} className="flex items-center justify-between gap-3 rounded-tile bg-card-2 px-4 py-3 text-[13px] font-semibold">
                {label}<Switch checked={features[name] === 1} onCheckedChange={(on) => set(name, on ? 1 : 0)} />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-bold">Strongest model signals</legend>
          <p className="mt-1 mb-4 text-[13px] text-ink-2">The dataset publisher anonymized these. Leave a field empty when the value is unknown.</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{signals.map((name) => field(name))}{extra.map((name) => field(name))}</div>
          <div className="mt-4 flex gap-2">
            <input list="feature-names" value={picker} onChange={(event) => setPicker(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addFeature(); } }} aria-label="Find another feature" placeholder="Find another feature, such as V70" className={inputClass} />
            <datalist id="feature-names">{names.filter((name) => !FIXED.has(name) && !signals.includes(name) && !extra.includes(name)).map((name) => <option key={name} value={name} />)}</datalist>
            <Button variant="outline" onClick={addFeature} disabled={!names.includes(picker)}><Plus /> Add</Button>
          </div>
        </fieldset>

        <div>
          <Button variant="ghost" size="sm" className="-ml-3" aria-expanded={json.open} onClick={() => setJson({ ...json, open: !json.open })}><Braces /> Paste a full JSON record</Button>
          {json.open && (
            <div className="mt-3 space-y-3">
              <textarea aria-label="JSON record" aria-describedby="json-error" value={json.text} onChange={(event) => setJson({ ...json, text: event.target.value, error: null })} rows={5} spellCheck={false} placeholder={'{"features": {"TransactionAmt": 100, …}}'} className={`${inputClass} h-auto py-3 font-mono text-xs`} />
              <p id="json-error" role="alert" className="text-xs font-semibold text-fraud-ink">{json.error}</p>
              <Button variant="outline" size="sm" disabled={!json.text.trim()} onClick={() => {
                try {
                  replace(parseFeatures(json.text, names));
                  setJson({ open: false, text: "", error: null });
                } catch (error) {
                  setJson({ ...json, error: (error as Error).message });
                }
              }}>Load record</Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
          <Button type="submit" disabled={pending || invalid.length > 0}><ScanSearch /> {pending ? "Scoring…" : "Score transaction"}</Button>
          {invalid.length > 0 && <p className="text-[13px] font-semibold text-fraud-ink">Fix {invalid.join(", ")} first.</p>}
        </div>
      </form>
    </Card>
  );
}
