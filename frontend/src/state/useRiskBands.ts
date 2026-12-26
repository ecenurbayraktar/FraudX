import { useExport, useModelInfo } from "@/api/queries";
import { riskBands, type RiskBands } from "@/utils/risk";

/** The live model decides the threshold. Null until one is known. */
export function useRiskBands(): RiskBands | null {
  const model = useModelInfo();
  const metadata = useExport("model_metadata");
  const policies = useExport("threshold_policies");
  const threshold = model.data?.threshold ?? metadata.data?.threshold;
  return threshold === undefined ? null : riskBands(threshold, policies.data);
}
