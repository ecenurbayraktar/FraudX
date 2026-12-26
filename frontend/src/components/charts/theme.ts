export const AXIS = { tickLine: false, axisLine: false, tick: { fontSize: 12, fill: "var(--ink-3)" } } as const;
export const GRID = { stroke: "var(--grid)", vertical: false } as const;
export const CURSOR = { stroke: "var(--line-strong)", strokeWidth: 1.5 } as const;
export const dot = (color: string) => ({ r: 5, fill: color, stroke: "var(--card)", strokeWidth: 2 });
export const REFERENCE = { stroke: "var(--ink-2)", strokeWidth: 1.5, strokeDasharray: "6 4" } as const;
