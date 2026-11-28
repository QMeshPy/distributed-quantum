import { AutoBreadcrumbs } from "./auto-breadcrumbs";
import { NotificationsBell } from "./notifications-bell";

export function SiteHeader({ navigation }: { navigation?: React.ReactNode }) {
  return (
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-5">
      {navigation}
      <div className="min-w-0 flex-1"><AutoBreadcrumbs /></div>
      <div className="flex shrink-0 items-center">
        <NotificationsBell />
      </div>
    </header>
  );
}
