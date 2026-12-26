import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { predict, useExport, usePredictionTemplate } from "@/api/queries";
import { DataState, Skeleton } from "@/components/DataState";
import { PredictionPanel } from "@/components/PredictionPanel";
import { PredictionResult, type Scored } from "@/components/PredictionResult";
import type { FeatureVector } from "@/utils/features";

export default function PredictionPage() {
  const template = usePredictionTemplate();
  // Wait for the category lists, found or missing, so fields do not change type while someone is typing.
  const mappings = useExport("frequency_mappings");
  const [scored, setScored] = useState<Scored | null>(null);
  const [stale, setStale] = useState(false);
  const scoring = useMutation({
    mutationFn: ({ features }: { features: FeatureVector; edited: string[] }) => predict(features),
    onMutate: () => setStale(false),
    onSuccess: (prediction, input) => setScored({ ...input, prediction, id: Date.now() }),
    onError: (error) => {
      setStale(true);
      toast.error("The transaction was not scored", { description: error.message });
    },
  });
  const skeleton = <div className="grid gap-5 xl:grid-cols-2"><Skeleton className="h-[640px] rounded-card" /><Skeleton className="h-96 rounded-card" /></div>;
  if (mappings.isPending) return skeleton;
  return (
    <DataState query={template} skeleton={skeleton}>
      {(features) => (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <PredictionPanel template={features} pending={scoring.isPending} onChange={() => setStale(true)} onSubmit={(input, edited) => scoring.mutate({ features: input, edited })} />
          <PredictionResult scored={scored} pending={scoring.isPending} stale={stale} />
        </div>
      )}
    </DataState>
  );
}
