import { CloudOff, FileQuestion, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { ApiError, MissingExportError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/utils/cn";

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("shimmer rounded-[14px]", className)} />;

export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-tile bg-card-2 px-6 py-9 text-center">
      <span className="mb-1 grid size-10 place-items-center rounded-full bg-card text-ink-3 shadow-soft [&_svg]:size-5">{icon ?? <FileQuestion />}</span>
      <p className="text-sm font-semibold">{title}</p>
      {children && <div className="max-w-md text-[13px] leading-relaxed text-ink-2">{children}</div>}
      {action}
    </div>
  );
}

interface Query<T> {
  data: T | undefined;
  error: Error | null;
  refetch: () => unknown;
  isFetching: boolean;
}

/** One place for loading, missing-export and offline states. Never substitutes made-up data. */
export function DataState<T>({ query, skeleton, children }: { query: Query<T>; skeleton: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (!query.error) return <div role="status" aria-label="Loading">{skeleton}</div>;
  if (query.error instanceof ApiError && query.error.status === 404 && !(query.error instanceof MissingExportError))
    return <EmptyState title={query.error.message} />;
  if (query.error instanceof ApiError && query.error.status === 404)
    return (
      <EmptyState title="Not exported yet">
        Run <code className="rounded bg-card px-1.5 py-0.5 text-xs">python frontend/scripts/export_data.py</code> from the repository root, then reload.
      </EmptyState>
    );
  return (
    <EmptyState
      icon={<CloudOff />}
      title={query.error.message}
      action={
        <Button variant="outline" size="sm" className="mt-2" onClick={() => query.refetch()} disabled={query.isFetching}>
          <RotateCw className={query.isFetching ? "animate-spin" : ""} /> Try again
        </Button>
      }
    >
      Start it with <code className="rounded bg-card px-1.5 py-0.5 text-xs">docker compose up -d --wait postgres api</code>
    </EmptyState>
  );
}
