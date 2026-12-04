"use client";

import { PortfolioUploadPanel } from "./portfolio-upload-panel";
import { TokenizedPortfolioPanel } from "./tokenized-portfolio-panel";
import Link from "next/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
      <Card className="mb-6 border-hairline bg-surface-soft">
        <CardHeader className="pb-2">
          <h2 className="text-base font-medium">
            <Link href={ROUTES.FINANCE_ARBITRUM} className="underline underline-offset-4">
              {UI.ARBITRUM_REPLAY.TITLE}
            </Link>
          </h2>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {UI.ARBITRUM_REPLAY.FINANCE_DESCRIPTION}
        </CardContent>
      </Card>
      <PortfolioUploadPanel />
      <TokenizedPortfolioPanel className="mt-6" />
      <p className="mt-6 text-sm text-muted-foreground">Have a dataset on Filecoin? <Link href="/vault/filecoin" className="text-primary underline underline-offset-4">Use its saved inputs from the vault.</Link></p>
    </div>
  );
}
