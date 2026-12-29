import type { ExportFiles } from "./types";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class MissingExportError extends ApiError {}

const BASE = import.meta.env.VITE_API_BASE ?? "/api";

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const timeout = AbortSignal.timeout(20_000);
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method: init.method,
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError("The FraudX API did not respond.", 0);
  }
  if (response.ok) return response.json() as Promise<T>;
  const payload = await response.json().catch(() => null);
  const detail = payload?.detail;
  if (response.status === 503) throw new ApiError(
    detail === "Encoded holdout features are unavailable." ? detail : "The data warehouse is unavailable.", 503);
  if (response.status === 422 && Array.isArray(detail)) {
    const first = detail[0];
    throw new ApiError(`${first?.loc?.at(-1) ?? "Request"}: ${first?.msg ?? "invalid value"}`, 422);
  }
  // The Vite proxy answers 500 or 502 without a JSON body when nothing listens on the API port.
  if (payload === null) throw new ApiError("The FraudX API did not respond.", 0);
  throw new ApiError(typeof detail === "string" ? detail : `Request failed with status ${response.status}.`, response.status);
}

export async function loadExport<K extends keyof ExportFiles>(name: K): Promise<ExportFiles[K]> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}.json`);
  // The dev server answers unknown paths with index.html, so the content type decides.
  if (!response.ok || !response.headers.get("content-type")?.includes("json"))
    throw new MissingExportError("This result has not been exported yet.", 404);
  return response.json();
}
