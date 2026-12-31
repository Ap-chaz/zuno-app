import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminUsers } from "@/components/zuno/AdminUsers";

export const Route = createFileRoute("/admin/buyers")({
  head: () => ({ meta: [{ title: "Buyers — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminUsers role="buyer" title="Buyers" />
    </AdminGate>
  ),
});
