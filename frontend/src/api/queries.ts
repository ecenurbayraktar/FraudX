import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, loadExport } from "./client";
import type { Analytics } from "./types";
import type { TransactionPage, TransactionDetail, AlertDetail, AlertPage, AlertStatus, ExportFiles, Health, ModelInfo, Overview, Explanation } from "./types";
import type { FeatureVector } from "@/utils/features";

export const useHealth = () =>
  useQuery({ queryKey: ["health"], queryFn: ({ signal }) => api<Health>("/health", { signal }), refetchInterval: 30_000 });

export const useModelInfo = () =>
  useQuery({ queryKey: ["model"], queryFn: ({ signal }) => api<ModelInfo>("/model/info", { signal }) });

export const useOverview = () =>
  useQuery({ queryKey: ["overview"], queryFn: ({ signal }) => api<Overview>("/analytics/overview", { signal }) });

export const useAnalytics = <K extends keyof Analytics>(name: K) =>
  useQuery({
    queryKey: ["analytics", name],
    queryFn: ({ signal }) => api<Analytics[K]>(`/analytics/${name}`, { signal }),
  });

export const useTopAlerts = (limit: number) =>
  useQuery({
    queryKey: ["alerts", "top", limit],
    queryFn: ({ signal }) => api<AlertPage>(`/alerts?status=open&limit=${limit}`, { signal }),
  });

export const useRecords = (resource: "transactions" | "alerts", search: string) =>
  useQuery({
    queryKey: [resource, "page", search],
    queryFn: ({ signal }) => api<AlertPage | TransactionPage>(`/${resource}?${search}`, { signal }),
  });

export const useTransaction = (id: number | null) =>
  useQuery({
    queryKey: ["transaction", id],
    queryFn: ({ signal }) => api<TransactionDetail>(`/transactions/${id}`, { signal }),
    enabled: id !== null,
  });

export const useAlert = (id: number | null) =>
  useQuery({ queryKey: ["alert", id], queryFn: ({ signal }) => api<AlertDetail>(`/alerts/${id}`, { signal }), enabled: id !== null });

export function useUpdateAlert(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { status?: AlertStatus; analyst_note?: string }) => api<AlertDetail>(`/alerts/${id}`, { method: "PATCH", body }),
    onSuccess: (alert) => {
      client.setQueryData(["alert", id], alert);
      client.invalidateQueries({ queryKey: ["alerts"] });
      client.invalidateQueries({ queryKey: ["transaction", alert.transaction_id] });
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

export const explain = (features: FeatureVector) => api<Explanation>("/explain", { method: "POST", body: { features } });

export const useExplanation = (id: number, version: string, enabled: boolean) =>
  useQuery({
    queryKey: ["explanation", id, version],
    queryFn: ({ signal }) => api<Explanation>(`/transactions/${id}/explanation?model_version=${encodeURIComponent(version)}`, { signal }),
    enabled, retry: false,
  });

export const useExport = <K extends keyof ExportFiles>(name: K) =>
  useQuery({ queryKey: ["export", name], queryFn: () => loadExport(name), staleTime: Infinity, retry: false });
