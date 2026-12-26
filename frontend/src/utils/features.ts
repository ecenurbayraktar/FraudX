export type FeatureVector = Record<string, number | null>;

/** Families as described by the dataset publisher. Individual columns are anonymized. */
export function featureFamily(name: string): string {
  if (name === "TransactionAmt") return "Transaction amount";
  if (name === "TransactionAmt_log") return "Log of the amount";
  if (name === "TransactionHour") return "Relative hour of day";
  if (name === "missing_count" || name === "missing_ratio") return "Missing data in the record";
  if (name === "has_identity" || name === "has_device_info") return "Identity record availability";
  if (name.endsWith("_freq")) return `How common the ${name.slice(0, -5)} value is`;
  if (/^card\d/.test(name)) return "Card attribute, anonymized";
  if (/^addr\d/.test(name)) return "Address attribute, anonymized";
  if (/^dist\d/.test(name)) return "Distance attribute, anonymized";
  if (/^C\d/.test(name)) return "Counting feature, anonymized";
  if (/^D\d/.test(name)) return "Time delta feature, anonymized";
  if (/^V\d/.test(name)) return "Vesta engineered feature, anonymized";
  if (/^id_/.test(name)) return "Identity attribute, anonymized";
  return "Model feature";
}

/** Mirrors src/features/build.py: the log column always follows the amount. */
export function withDerived(features: FeatureVector): FeatureVector {
  if (!("TransactionAmt_log" in features)) return features;
  const amount = features.TransactionAmt;
  return { ...features, TransactionAmt_log: amount === null || amount === undefined ? null : Math.log1p(amount) };
}

/** Parse a pasted payload and check its keys against the model's feature list. */
export function parseFeatures(text: string, required: string[]): FeatureVector {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This is not valid JSON. Check quotes, commas and brackets.");
  }
  const body = data && typeof data === "object" && "features" in data ? (data as { features: unknown }).features : data;
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Paste an object of feature names and values.");
  const entries = body as Record<string, unknown>;
  const known = new Set(required);
  const missing = required.filter((name) => !(name in entries));
  const extra = Object.keys(entries).filter((name) => !known.has(name));
  if (missing.length) throw new Error(`${missing.length} features are missing, starting with ${missing.slice(0, 3).join(", ")}.`);
  if (extra.length) throw new Error(`These keys are not model features: ${extra.slice(0, 3).join(", ")}.`);
  const invalid = required.find((name) => entries[name] !== null && typeof entries[name] !== "number");
  if (invalid) throw new Error(`${invalid} must be a number or null.`);
  return Object.fromEntries(required.map((name) => [name, entries[name] as number | null]));
}
