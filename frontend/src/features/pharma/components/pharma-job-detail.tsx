"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { usePharmaJob } from "@/features/pharma/hooks/use-pharma-job";
import { useCancelPharma } from "@/features/pharma/hooks/use-cancel-pharma";

// NGL uses window + WebGL — must be client-only, no SSR
const PharmaLiveCanvas = dynamic(
  () => import("./pharma-live-canvas").then((m) => ({ default: m.PharmaLiveCanvas })),
  {
    ssr: false,
    loading: () => (
      <div role="status" className="flex h-64 items-center justify-center gap-2 text-sm text-white/65">
        <Loader2 size={18} className="animate-spin" aria-hidden /> Loading the run timeline…
      </div>
    ),
  },
);

export function PharmaJobDetail({ jobId }: { jobId: string }) {
  const { data: job, isLoading, error } = usePharmaJob(jobId);
  const { mutate: cancelJob, isPending: isCancelling } = useCancelPharma(jobId);

  if (isLoading) {
    return (
      <div role="status" className="flex h-64 items-center justify-center gap-2 text-sm text-white/65">
        <Loader2 size={18} className="animate-spin" aria-hidden /> Loading run status…
      </div>
    );
  }

  if (!job) {
    return (
      <div className="p-6">
        <p className="text-sm text-red-400">{error instanceof Error ? error.message : "Job not found"}</p>
      </div>
    );
  }

  return <PharmaLiveCanvas job={job} onCancel={() => cancelJob()} isCancelling={isCancelling} statusRefreshFailed={Boolean(error)} />;
}
