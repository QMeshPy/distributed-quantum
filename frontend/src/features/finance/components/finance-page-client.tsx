"use client";

import { PortfolioUploadPanel } from "./portfolio-upload-panel";
import { TokenizedPortfolioPanel } from "./tokenized-portfolio-panel";
import Link from "next/link";
import { Activity, ArrowUpRight } from "lucide-react";
import { ROUTES, UI } from "@/constants";

export function FinancePageClient() {
  return (
    <div className="p-6 max-w-xl">
      <h1 className="text-2xl font-normal text-foreground">
        Financial Analysis
      </h1>
      <p className="mt-2 mb-6 text-sm text-muted-foreground">
        Upload a portfolio CSV to run quantum portfolio optimization and factor
        analysis.
      </p>
      <Link
        href={ROUTES.FINANCE_ARBITRUM}
        aria-labelledby="finance-arbitrum-title"
        aria-describedby="finance-arbitrum-description"
        className="group mb-6 flex items-start gap-3 rounded-2xl border border-hairline bg-surface-soft p-4 outline-ring hover:border-chart-2/35"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-2/10 text-chart-2">
          <Activity aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span id="finance-arbitrum-title" className="block font-medium">{UI.ARBITRUM_REPLAY.TITLE}</span>
          <span id="finance-arbitrum-description" className="mt-1 block text-sm leading-relaxed text-muted-foreground">{UI.ARBITRUM_REPLAY.FINANCE_DESCRIPTION}</span>
        </span>
        <ArrowUpRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground group-hover:text-chart-2" />
      </Link>
      <PortfolioUploadPanel />
      <TokenizedPortfolioPanel className="mt-6" />
      <p className="mt-6 text-sm text-muted-foreground">Have a dataset on Filecoin? <Link href="/vault/filecoin" className="text-primary underline underline-offset-4">Use its saved inputs from the vault.</Link></p>
    </div>
  );
}
