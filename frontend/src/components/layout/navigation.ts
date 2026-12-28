import { ArrowLeftRight, BellRing, ChartNoAxesCombined, ChartPie, Database, LayoutDashboard, ScanSearch, Settings2, Sparkles } from "lucide-react";

export const NAVIGATION = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { to: "/alerts", label: "Alerts", icon: BellRing },
  { to: "/analytics", label: "Fraud Analytics", icon: ChartPie },
  { to: "/data-insights", label: "Data Insights", icon: Database },
  { to: "/prediction", label: "Fraud Prediction", icon: ScanSearch },
  { to: "/explainability", label: "Explainable AI", icon: Sparkles },
  { to: "/performance", label: "Model Performance", icon: ChartNoAxesCombined },
  { to: "/settings", label: "Settings", icon: Settings2 },
];
