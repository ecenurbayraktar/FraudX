export type SortKey = "transaction_id" | "transaction_amt" | "transaction_dt" | "risk_score";
export interface Sort { key: SortKey; descending: boolean }
export const PAGE_SIZE = 20;
export const SORT_LABELS = {
  transaction_id: "Transaction", transaction_amt: "Amount", transaction_dt: "Relative time", risk_score: "Risk score",
};
export const RISKS = { all: "All scores", scored: "Scored", high: "High", medium: "Medium", low: "Low", unscored: "Unscored" };
export const LABELS = { all: "All labels", fraud: "Fraud", legitimate: "Legitimate", unknown: "Unlabeled" };
export const PREDICTIONS = { all: "All decisions", flagged: "Flagged", not_flagged: "Not flagged" };
export const RANGES = { all: "All scores", "95": "95+", "85": "85 to <95", under: "Under 85" };
export const STATUSES = { all: "All statuses", open: "Open", in_review: "In review", closed: "Closed" };

function choice<T extends string>(options: Record<T, string>, value: string | null, fallback: T): T {
  return value && Object.hasOwn(options, value) ? value as T : fallback;
}

/** Keep drawer state out of the page query. Only forward supported filters. */
export function recordQuery(params: URLSearchParams, alerts: boolean) {
  const q = params.get("q") ?? "";
  const sort: Sort = {
    key: choice(SORT_LABELS, params.get("sort_by"), alerts ? "risk_score" : "transaction_id"),
    descending: params.get("order") !== "asc",
  };
  const requested = Number(params.get("page"));
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 100_000_000 ? requested : 1;
  const search = new URLSearchParams({
    sort_by: sort.key, order: sort.descending ? "desc" : "asc",
    limit: String(PAGE_SIZE), offset: String((page - 1) * PAGE_SIZE),
  });
  if (/^[0-9]{1,19}$/.test(q)) search.set("q", q);
  const filters = alerts
    ? [{ key: "status", label: "Review status", options: STATUSES }, { key: "range", label: "Risk score", options: RANGES }]
    : [{ key: "risk", label: "Risk level", options: RISKS }, { key: "label", label: "Actual label", options: LABELS },
       { key: "prediction", label: "Prediction", options: PREDICTIONS }];
  const fields = filters.map(({ key, label, options }) => {
    const value = choice<string>(options, params.get(key), "all");
    if (key === "range") {
      if (value === "95" || value === "85") search.set("min_risk_score", value);
      if (value === "85" || value === "under") search.set("below_risk_score", value === "85" ? "95" : "85");
    } else if (value !== "all") search.set(key, value);
    return { key, label, options, value };
  });
  return { search: search.toString(), fields, q, sort, page };
}

export const actualLabel = (value: boolean | null) => value === null ? "Unlabeled" : value ? "Fraud" : "Legitimate";
export const prediction = (value: boolean | null) => value === null ? "Unscored" : value ? "Flagged" : "Not flagged";
