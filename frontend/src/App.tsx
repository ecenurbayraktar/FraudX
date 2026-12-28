import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { ApiError } from "@/api/client";
import { EmptyState } from "@/components/DataState";
import { AppShell } from "@/components/layout/AppShell";
import { PreferencesProvider, usePreferences } from "@/state/preferences";

const OverviewPage = lazy(() => import("@/pages/OverviewPage"));
const TransactionsPage = lazy(() => import("@/pages/TransactionsPage"));
const AnalyticsPage = lazy(() => import("@/pages/AnalyticsPage"));
const DataInsightsPage = lazy(() => import("@/pages/DataInsightsPage"));
const PredictionPage = lazy(() => import("@/pages/PredictionPage"));
const ExplainabilityPage = lazy(() => import("@/pages/ExplainabilityPage"));
const PerformancePage = lazy(() => import("@/pages/PerformancePage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Only a dropped connection is worth a second attempt.
      retry: (count, error) => count < 1 && error instanceof ApiError && error.status === 0,
    },
  },
});

function Shell() {
  const { reduced, dark } = usePreferences();
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<OverviewPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="alerts" element={<TransactionsPage alerts />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="data-insights" element={<DataInsightsPage />} />
            <Route path="prediction" element={<PredictionPage />} />
            <Route path="explainability" element={<ExplainabilityPage />} />
            <Route path="performance" element={<PerformancePage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<EmptyState title="This page does not exist"><Link className="font-semibold text-primary-ink underline" to="/">Back to Overview</Link></EmptyState>} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster theme={dark ? "dark" : "light"} position="bottom-right" toastOptions={{ style: { borderRadius: 18, fontFamily: "var(--font-sans)" } }} />
    </MotionConfig>
  );
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <PreferencesProvider>
        <Shell />
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
