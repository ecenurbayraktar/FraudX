import { ArrowLeftRight, BellRing, ChartNoAxesCombined, LayoutDashboard, ScanSearch, Settings2, Sparkles } from "lucide-react";

export const NAVIGATION = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { to: "/alerts", label: "Alerts", icon: BellRing },
  { to: "/prediction", label: "Fraud Prediction", icon: ScanSearch },
  { to: "/explainability", label: "Explainable AI", icon: Sparkles },
  { to: "/performance", label: "Model Performance", icon: ChartNoAxesCombined },
  { to: "/settings", label: "Settings", icon: Settings2 },
];
