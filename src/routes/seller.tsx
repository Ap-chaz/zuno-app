import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/zuno/AppShell";
import { Sidebar } from "@/components/zuno/Sidebar";
import { RequireAuth } from "@/components/zuno/RequireAuth";

export const Route = createFileRoute("/seller")({
  component: () => (
    <RequireAuth role="seller">
    <AppShell sidebar={<Sidebar variant="seller" />}>
      <Outlet />
    </AppShell>
    </RequireAuth>
  ),
});
