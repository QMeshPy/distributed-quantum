"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { DashboardShell } from "@/shared/components/layout/dashboard-shell";

function WorkspaceLoading() {
  return (
    <div className="max-w-xl space-y-4 p-4 sm:p-6">
      <p className="text-sm font-medium text-subtle">Loading workspace…</p>
      <Skeleton label="Loading workspace" lines={3} />
    </div>
  );
}

const HeliaProvider = dynamic(
  () => import("@/features/ipfs").then((m) => m.HeliaProvider),
  { ssr: false, loading: WorkspaceLoading },
);

const PinningProvider = dynamic(
  () => import("@/features/vault-pinning").then((m) => m.PinningProvider),
  { ssr: false, loading: WorkspaceLoading },
);

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell>
      <HeliaProvider>
        <PinningProvider>{children}</PinningProvider>
      </HeliaProvider>
    </DashboardShell>
  );
}
