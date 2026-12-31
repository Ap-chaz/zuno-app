import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Receipt, TriangleAlert } from "lucide-react";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, dealStatus, dialogBox } from "@/components/zuno/dash/admin";
import { DealRow, statusIcon } from "@/components/zuno/dash/parts";
import { Lines, Notice, Pills, SearchBox, textLink } from "@/components/zuno/dash/ui";
import { useAdminPayouts, useAdminTransactions } from "@/hooks/queries/useAdmin";
import type { AdminPayout, AdminTransaction } from "@/services/admin.service";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/admin/transactions")({
  head: () => ({ meta: [{ title: "Deals — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminTransactions />
    </AdminGate>
  ),
});

const FILTERS = {
  All: undefined,
  "Not paid": "PENDING",
  "To ship": "FUNDED",
  "On the way": "IN_TRANSIT",
  "Being checked": "INSPECTION",
  Disputed: "DISPUTED",
  Finished: "COMPLETED",
  Refunded: "REFUNDED",
  Settled: "RESOLVED",
  Cancelled: "CANCELLED",
} as const;
type Filter = keyof typeof FILTERS;

// A deal in one of these statuses should already have been paid out. If a payout
// for it is still open, the status alone ("COMPLETED") would hide that.
const FINAL_STATUSES = new Set(["COMPLETED", "REFUNDED", "RESOLVED"]);
const PAYOUT_WHO: Record<AdminPayout["type"], string> = {
  SELLER_RELEASE: "seller",
  SPLIT_SELLER: "seller",
  BUYER_REFUND: "buyer",
  SPLIT_BUYER: "buyer",
};

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

// Read-only on purpose: money and status only change through the escrow flow
// (buyer approval, dispute resolution), never by editing a row here.
function AdminTransactions() {
  const [filter, setFilter] = useState<Filter>("All");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<AdminTransaction | null>(null);
  const { data, isLoading, isError, refetch } = useAdminTransactions(
    FILTERS[filter],
    q.trim() || undefined,
  );
  // Every payout that is not completed yet (pending, processing, failed, needs review).
  const { data: openPayouts } = useAdminPayouts();
  const openByTx = useMemo(() => {
    const m = new Map<string, AdminPayout[]>();
    for (const p of openPayouts ?? [])
      m.set(p.transactionId, [...(m.get(p.transactionId) ?? []), p]);
    return m;
  }, [openPayouts]);

  return (
    <AdminPage title="Deals" intro="Every deal on ZUNO. You can look, but not change them here.">
      <div className="space-y-4">
        <SearchBox
          label="Search by item, buyer or ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Pills
          label="Show"
          items={Object.keys(FILTERS) as Filter[]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={5} />
        ) : isError ? (
          <ErrorState description="Couldn't load the deals." onRetry={() => refetch()} />
        ) : !data?.length ? (
          <EmptyState icon={Receipt} title="No deals found" />
        ) : (
          <ul>
            {data.map((t) => {
              const status = dealStatus[t.status];
              const open = FINAL_STATUSES.has(t.status) ? openByTx.get(t.id) : undefined;
              return [
                <DealRow
                  key={t.id}
                  icon={status ? statusIcon[status.icon] : Receipt}
                  item={t.item}
                  status={`${status?.label ?? t.status} · ${t.seller}`}
                  amount={formatCurrency(t.buyerPays)}
                  detail={date(t.createdAt)}
                  onClick={() => setShown(t)}
                />,
                open && (
                  <li key={t.id + "-payout"} className="pb-3">
                    <PayoutNotice payouts={open} />
                  </li>
                ),
              ];
            })}
          </ul>
        )}
      </div>

      <Dialog open={shown !== null} onOpenChange={(o) => !o && setShown(null)}>
        <DialogContent className={dialogBox}>
          {shown && (
            <>
              <DialogHeader className="pr-6 text-left">
                <DialogTitle className="break-words leading-snug">{shown.item}</DialogTitle>
                <DialogDescription>
                  {dealStatus[shown.status]?.label ?? shown.status}
                </DialogDescription>
              </DialogHeader>
              <Lines
                rows={[
                  ["Deal number", shown.id],
                  ["Started", date(shown.createdAt)],
                  ["Buyer", shown.buyer || "–"],
                  ["Seller", shown.seller],
                  ["ZUNO fee", formatCurrency(shown.platformFee)],
                  ["Seller gets", formatCurrency(shown.sellerReceives)],
                ]}
                total={["Buyer pays", formatCurrency(shown.buyerPays)]}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function PayoutNotice({ payouts }: { payouts: AdminPayout[] }) {
  const failed = payouts.some((p) => p.status === "FAILED" || p.status === "NEEDS_REVIEW");
  const detail = payouts.map((p) => `${PAYOUT_WHO[p.type]} ${formatCurrency(p.amount)}`).join(", ");
  return (
    <Notice icon={TriangleAlert} tone={failed ? "red" : "plain"}>
      {failed ? "Payout failed" : "Payout not sent yet"}: {detail}.{" "}
      <Link to="/admin/payouts" className={textLink}>
        Open payouts
      </Link>
    </Notice>
  );
}
