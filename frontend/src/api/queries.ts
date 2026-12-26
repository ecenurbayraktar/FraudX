import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, loadExport } from "./client";
import type { Alert, AlertDetail, AlertPage, AlertStatus, ExportFiles, Health, ModelInfo, Overview, Prediction } from "./types";
import type { FeatureVector } from "@/utils/features";

export const useHealth = () =>
  useQuery({ queryKey: ["health"], queryFn: ({ signal }) => api<Health>("/health", { signal }), refetchInterval: 30_000 });

export const useModelInfo = () =>
  useQuery({ queryKey: ["model"], queryFn: ({ signal }) => api<ModelInfo>("/model/info", { signal }) });

export const useOverview = () =>
  useQuery({ queryKey: ["overview"], queryFn: ({ signal }) => api<Overview>("/analytics/overview", { signal }) });

export const useTopAlerts = (limit: number) =>
  useQuery({
    queryKey: ["alerts", "top", limit],
    queryFn: ({ signal }) => api<AlertPage>(`/alerts?status=open&limit=${limit}`, { signal }),
  });

const PAGE = 100;
export const MAX_ALERTS = 10_000;

/** The API sorts by risk only, so the explorer loads every alert once and sorts in the browser. */
async function fetchAllAlerts(signal: AbortSignal) {
  const first = await api<AlertPage>(`/alerts?limit=${PAGE}`, { signal });
  const offsets: number[] = [];
  for (let offset = PAGE; offset < Math.min(first.total, MAX_ALERTS); offset += PAGE) offsets.push(offset);
  const items: Alert[] = [...first.items];
  for (let i = 0; i < offsets.length; i += 4) {
    const pages = await Promise.all(offsets.slice(i, i + 4).map((offset) => api<AlertPage>(`/alerts?limit=${PAGE}&offset=${offset}`, { signal })));
    items.push(...pages.flatMap((page) => page.items));
  }
  return { items, total: first.total };
}
export const useAllAlerts = () =>
  useQuery({ queryKey: ["alerts", "all"], queryFn: ({ signal }) => fetchAllAlerts(signal), staleTime: 5 * 60_000 });

export const useAlert = (id: number | null) =>
  useQuery({ queryKey: ["alert", id], queryFn: ({ signal }) => api<AlertDetail>(`/alerts/${id}`, { signal }), enabled: id !== null });

export function useUpdateAlert(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { status?: AlertStatus; analyst_note?: string }) => api<AlertDetail>(`/alerts/${id}`, { method: "PATCH", body }),
    onSuccess: (alert) => {
      client.setQueryData(["alert", id], alert);
      client.setQueryData<{ items: Alert[]; total: number }>(["alerts", "all"], (old) =>
        old && { ...old, items: old.items.map((item) => (item.alert_id === id ? { ...item, status: alert.status } : item)) });
      client.invalidateQueries({ queryKey: ["alerts", "top"] });
      client.invalidateQueries({ queryKey: ["overview"] });
    },
  });
}

interface OpenApi {
  paths: { "/predict": { post: { requestBody: { content: { "application/json": { example: { features: FeatureVector } } } } } } };
}
/** The server publishes the exact feature list and a synthetic example in its OpenAPI document. */
export const usePredictionTemplate = () =>
  useQuery({
    queryKey: ["openapi"],
    queryFn: async ({ signal }) => {
      const spec = await api<OpenApi>("/openapi.json", { signal });
      return spec.paths["/predict"].post.requestBody.content["application/json"].example.features;
    },
    staleTime: Infinity,
  });

export const predict = (features: FeatureVector) => api<Prediction>("/predict", { method: "POST", body: { features } });

export const useExport = <K extends keyof ExportFiles>(name: K) =>
  useQuery({ queryKey: ["export", name], queryFn: () => loadExport(name), staleTime: Infinity, retry: false });
