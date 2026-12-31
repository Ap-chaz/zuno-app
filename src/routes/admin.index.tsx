import { createFileRoute } from "@tanstack/react-router";
import {
  BadgeCheck,
  Building2,
  Check,
  LifeBuoy,
  Receipt,
  Store,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage } from "@/components/zuno/dash/admin";
import { Cards, HomePanel, Section, type DashCard } from "@/components/zuno/dash/parts";
import { Figures } from "@/components/zuno/dash/ui";
import { useAdminMetrics, useAdminPayouts } from "@/hooks/queries/useAdmin";
import { useSupportTickets } from "@/hooks/queries/useSupport";
import { useHideBalances } from "@/hooks/useHideBalances";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Admin — ZUNO" }] }),
  component: () => (
    <AdminGate>
      <AdminHome />
    </AdminGate>
  ),
});

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

function AdminHome() {
  const metrics = useAdminMetrics();
  const payouts = useAdminPayouts();
  const support = useSupportTickets();
  const { mask } = useHideBalances();
  const m = metrics.data;

  const stuck =
    payouts.data?.filter((p) => p.status === "FAILED" || p.status === "NEEDS_REVIEW") ?? [];
  const tickets = support.data?.filter((t) => t.status === "open") ?? [];
  // A failed request must never look like "nothing to do".
  const failed = metrics.isError || payouts.isError || support.isError;
  const loading = metrics.isLoading || payouts.isLoading || support.isLoading;
  const show = (n: number | undefined) => (n === undefined ? "–" : n.toLocaleString());

  const todo: DashCard[] = [];
  if (stuck.length)
    todo.push({
      id: "payouts",
      icon: Wallet,
      tone: "red",
      title: "Payouts that didn't go through",
      line: `${stuck.length} to fix`,
      figure: mask(formatCurrency(stuck.reduce((sum, p) => sum + p.amount, 0))),
      to: "/admin/payouts",
    });
  if (m?.openDisputes)
    todo.push({
      id: "disputes",
      icon: TriangleAlert,
      tone: "red",
      title: "Disputes to settle",
      line: `${m.openDisputes} open, money frozen`,
      to: "/admin/disputes",
    });
  if (m?.pendingKyc)
    todo.push({
      id: "kyc",
      icon: BadgeCheck,
      tone: "gold",
      title: "Identity checks",
      line: `${people(m.pendingKyc)} waiting`,
      to: "/admin/kyc",
    });
  if (m?.pendingBusinesses)
    todo.push({
      id: "businesses",
      icon: Building2,
      tone: "gold",
      title: "Business checks",
      line: `${m.pendingBusinesses} waiting`,
      to: "/admin/businesses",
    });
  if (tickets.length)
    todo.push({
      id: "support",
      icon: LifeBuoy,
      tone: "gold",
      title: "Support messages",
      line: `${tickets.length} not answered`,
      to: "/admin/support",
    });

  return (
    <AdminPage>
      <HomePanel
        label="Held in the vault"
        value={m ? mask(formatCurrency(m.inEscrow)) : metrics.isLoading ? "…" : "–"}
        title="Quick actions"
        items={[
          { icon: BadgeCheck, label: "Identity checks", to: "/admin/kyc" },
          { icon: TriangleAlert, label: "Disputes", to: "/admin/disputes" },
          { icon: Wallet, label: "Payouts", to: "/admin/payouts" },
          { icon: Building2, label: "Business checks", to: "/admin/businesses" },
          { icon: Receipt, label: "All deals", to: "/admin/transactions" },
          { icon: Users, label: "Buyers", to: "/admin/buyers" },
          { icon: Store, label: "Sellers", to: "/admin/seller-accounts" },
          { icon: LifeBuoy, label: "Support", to: "/admin/support" },
        ]}
      />

      <Cards label="Needs you now" items={todo} />
      {failed ? (
        <div className="mt-10">
          <ErrorState
            title={todo.length ? "This list may be incomplete" : undefined}
            description="Some of the admin information couldn't be loaded."
            onRetry={() => {
              void metrics.refetch();
              void payouts.refetch();
              void support.refetch();
            }}
          />
        </div>
      ) : loading ? (
        <ListSkeleton rows={3} className="mt-10" />
      ) : (
        todo.length === 0 && (
          <div className="mt-10">
            <EmptyState
              icon={Check}
              title="Nothing needs you"
              description="No checks, disputes, stuck payouts or messages are waiting."
            />
          </div>
        )
      )}

      <Section title="ZUNO so far" link={{ to: "/admin/analytics", label: "See analytics" }}>
        <Figures
          wideFirst
          items={[
            [m ? mask(formatCurrency(m.revenue)) : "–", "Fees earned"],
            [show(m?.total), "Deals"],
            [show(m?.completed), "Finished"],
          ]}
        />
        <div className="mt-2.5 sm:mt-3">
          <Figures
            items={[
              [show(m?.disputed), "In dispute"],
              [show(m?.sellers), "Sellers"],
              [show(m?.verifiedSellers), "Verified"],
            ]}
          />
        </div>
      </Section>
    </AdminPage>
  );
}
