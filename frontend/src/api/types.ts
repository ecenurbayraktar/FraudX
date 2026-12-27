/** Response shapes from backend/app. Keep in step with docs/API.md. */
export type AlertStatus = "open" | "in_review" | "closed";

export interface Alert {
  alert_id: number;
  transaction_id: number;
  model_version: string;
  status: AlertStatus;
  reason: string;
  created_at: string;
  transaction_amt: number | null;
  transaction_dt: number;
  risk_score: number;
}
export interface AlertDetail extends Alert {
  fraud_probability: number;
  threshold: number;
  scored_at: string;
  analyst_note: string | null;
}
export interface AlertPage { items: Alert[]; total: number; limit: number; offset: number }
export interface Transaction {
  transaction_id: number;
  transaction_dt: number;
  transaction_amt: number | null;
  is_fraud: boolean | null;
  is_flagged: boolean | null;
  risk_score: number | null;
  risk_level: "low" | "medium" | "high" | "unscored";
  model_version: string | null;
}
export interface TransactionDetail extends Transaction {
  dataset_split: "train" | "test";
  product_cd: string | null;
  device_type: string | null;
  has_identity: boolean;
  fraud_probability: number | null;
  threshold: number | null;
  scored_at: string | null;
  alert_id: number | null;
  alert_status: AlertStatus | null;
}
export interface TransactionPage { items: Transaction[]; total: number; limit: number; offset: number }
export interface Overview {
  total_transactions: number;
  scored_transactions: number;
  total_scores: number;
  average_risk_score: number | null;
  total_alerts: number;
  open_alerts: number;
  in_review_alerts: number;
  closed_alerts: number;
  alert_rate: number | null;
}
export interface Health { status: string; model_loaded: boolean }
export interface ModelInfo { model_type: string; feature_count: number; best_iteration: number; threshold: number }
export interface Prediction { fraud_probability: number; risk_score: number; threshold: number; is_fraud: boolean }

/** Files written by scripts/export_data.py. */
export interface HoldoutMetrics {
  rows: number; fraud_count: number; threshold: number; accuracy: number; pr_auc: number; roc_auc: number;
  precision: number; recall: number; f1: number;
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
}
export interface ThresholdPolicy {
  policy: string; threshold: number; precision: number; recall: number; f1: number;
  false_positives: number; false_negatives: number; true_positives: number;
}
export interface SweepPoint { threshold: number; tp: number; fp: number; fn: number; tn: number }
export interface SplitEvaluation {
  rows: number; fraud: number; pr_auc: number; roc_auc: number;
  pr_curve: [number, number][]; roc_curve: [number, number][];
  sweep: SweepPoint[];
  histogram: { from: number; to: number; legit: number; fraud: number }[];
  bands: Record<"low" | "medium" | "high", { total: number; fraud: number }> | null;
}
export interface LocalExample {
  example: string; predicted_score: number; decision_threshold: number; predicted_fraud: boolean; actual_fraud: number;
  top_contributions_raw_score: { feature: string; shap_value: number }[];
}
export interface ExportFiles {
  manifest: { exported_at: string; available: string[] };
  holdout_metrics: HoldoutMetrics;
  threshold_policies: ThresholdPolicy[];
  shap_global: { feature: string; mean_abs_shap: number }[];
  gain_importance: { feature: string; importance_gain: number; importance_percent: number }[];
  shap_local: LocalExample[];
  daily: { relative_day: number; total_transactions: number; fraud_transactions: number; fraud_rate_pct: number; rolling_fraud_rate_7d: number | null }[];
  frequency_mappings: Record<string, Record<string, number>>;
  model_metadata: { model_type: string; best_iteration: number; threshold: number; validation_metrics: { pr_auc: number; roc_auc: number; optimized_f1: number } };
  etl_summary: Record<"train" | "test", { rows: number; identity_matches: number; identity_missing: number; fraud_count: number | null }>;
  evaluation: { model_version: string; threshold: number; validation: SplitEvaluation; holdout: SplitEvaluation };
}
