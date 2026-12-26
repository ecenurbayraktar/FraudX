const LOCALE = "en-US";
const whole = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const amount = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });

export const formatCount = (value: number) => whole.format(value);
export const formatCompact = (value: number) => (Math.abs(value) < 10_000 ? whole.format(value) : compact.format(value));

/** The dataset does not state a currency, so amounts carry no symbol. */
export const formatAmount = (value: number | null) => (value === null ? "Not recorded" : amount.format(value));

export const formatPercent = (fraction: number, digits = 1) => `${(fraction * 100).toFixed(digits)}%`;

/** Keep 99.997 from reading as a certain 100. */
export function formatScore(score: number, digits = 1) {
  const text = score.toFixed(digits);
  if (score < 100 && Number(text) === 100) return `>${(100 - 10 ** -digits).toFixed(digits)}`;
  if (score > 0 && Number(text) === 0) return `<${(10 ** -digits).toFixed(digits)}`;
  return text;
}

export function formatProbability(value: number) {
  if (value < 1 && value >= 0.99995) return ">0.9999";
  if (value > 0 && value < 0.00005) return "<0.0001";
  return value.toFixed(4);
}

export const formatSigned = (value: number, digits = 2) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}`;

/** TransactionDT is seconds from an undisclosed reference point, not a calendar time. */
export function formatRelativeTime(seconds: number) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    day: `Day ${Math.floor(seconds / 86_400)}`,
    time: `${pad(Math.floor(seconds / 3600) % 24)}:${pad(Math.floor(seconds / 60) % 60)}`,
  };
}

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export const shortVersion = (version: string) => version.replace(/^([a-z]+-[0-9a-f]{8})[0-9a-f]+$/, "$1");
