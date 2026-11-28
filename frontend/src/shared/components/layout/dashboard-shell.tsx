"use client";

import { useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerTrigger, DrawerContent } from "@/components/arc/drawer/drawer";
import { usePathname } from "next/navigation";
import { NAV_CONFIG } from "@/constants";
import { IconRail } from "./icon-rail";
import { SidebarPanel } from "./sidebar-panel";
import { SiteHeader } from "./site-header";
import { TrialGate } from "./trial-gate";

interface DashboardShellProps {
  children: React.ReactNode;
}

export function DashboardShell({ children }: DashboardShellProps) {
  const pathname = usePathname();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const activeRailItem =
    NAV_CONFIG.find((item) =>
      item.matchPrefixes.some((prefix) => pathname.startsWith(prefix)),
    ) ?? null;

  return (
    <div data-app-ui className="relative flex h-dvh overflow-hidden bg-background">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-foreground">
        Skip to workspace content
      </a>
      <div className="hidden md:flex">
        <IconRail />
      </div>

      <div className="relative min-w-0 md:ml-1.5 flex flex-1 overflow-hidden bg-surface ring-1 ring-border">
        <div id="workspace-sidebar" className={sidebarCollapsed ? "hidden" : "hidden md:flex"}>
          <SidebarPanel activeRailItem={activeRailItem} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <SiteHeader navigation={<>
            <div className="md:hidden">
            <Drawer open={navigationOpen} onOpenChange={setNavigationOpen}>
              <DrawerTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="Open navigation">
                  <Menu className="size-4" aria-hidden />
                </Button>
              </DrawerTrigger>
              <DrawerContent title="Navigation" description="Choose a workspace, tool, or recent analysis." side="left">
                <div
                  className="flex min-h-0 flex-1"
                  onClick={(event) => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest("a[href]")
                    ) {
                      setNavigationOpen(false);
                    }
                  }}
                >
                  <IconRail />
                  <SidebarPanel activeRailItem={activeRailItem} />
                </div>
              </DrawerContent>
            </Drawer>
            </div>
            {activeRailItem?.hasSidebar && (
              <div className="hidden md:block">
                <Button type="button" variant="ghost" size="sm"
                  aria-controls="workspace-sidebar" aria-expanded={!sidebarCollapsed}
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  onClick={() => setSidebarCollapsed((value) => !value)}>
                  {sidebarCollapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
                </Button>
              </div>
            )}
          </>} />
          <TrialGate>
            <main id="workspace-content" tabIndex={-1} className="flex-1 flex flex-col overflow-y-auto">
              {children}
            </main>
          </TrialGate>
        </div>
      </div>
    </div>
  );
}
