import { ChartSpline, Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { cn } from "@/utils/cn";

export interface TableData { columns: string[]; rows: (string | number)[][] }

interface Props {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  table?: TableData;
  className?: string;
  children: ReactNode;
}

/** Card with a chart and the same values as a table, so no value depends on hovering. */
export function ChartCard({ title, description, action, table, className, children }: Props) {
  const [asTable, setAsTable] = useState(false);
  const Icon = asTable ? ChartSpline : Table2;
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader
        title={title}
        description={description}
        action={
          <div className="flex items-center gap-2">
            {action}
            {table && (
              <button type="button" onClick={() => setAsTable(!asTable)} aria-label={asTable ? `Show ${title} as a chart` : `Show ${title} as a table`} title={asTable ? "Show chart" : "Show table"} className="grid size-10 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:bg-card-2 hover:text-ink">
                <Icon aria-hidden className="size-4" />
              </button>
            )}
          </div>
        }
      />
      {asTable && table ? <DataTable {...table} caption={title} /> : children}
    </Card>
  );
}

export function DataTable({ columns, rows, caption }: TableData & { caption: string }) {
  return (
    <div className="max-h-80 overflow-auto rounded-[14px] border border-line" tabIndex={0} role="region" aria-label={`${caption}, table`}>
      <table className="tnum w-full text-[13px]">
        <thead className="sticky top-0 bg-card-2 text-ink-2">
          <tr>{columns.map((name, i) => <th key={name} scope="col" className={cn("px-4 py-2.5 font-semibold", i ? "text-right" : "text-left")}>{name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-t border-line">{row.map((cell, i) => <td key={i} className={cn("px-4 py-2", i ? "text-right" : "text-left font-medium")}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden className="size-2.5 rounded-[4px]" style={{ background: item.color }} />
          {item.label}
          {item.value && <strong className="tnum font-bold text-ink">{item.value}</strong>}
        </li>
      ))}
    </ul>
  );
}

export function TooltipCard({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-36 rounded-[14px] border border-line bg-card px-3.5 py-2.5 text-xs shadow-lift">
      <p className="mb-1.5 font-bold text-ink">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center justify-between gap-5 py-0.5 text-ink-2">
          <span className="flex items-center gap-1.5">
            {row.color && <span className="size-2 rounded-full" style={{ background: row.color }} />}
            {row.label}
          </span>
          <strong className="tnum text-ink">{row.value}</strong>
        </p>
      ))}
    </div>
  );
}
