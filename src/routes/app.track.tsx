import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, Package, X } from "lucide-react";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { statusWords } from "@/components/zuno/dash/deals";
import { DealRow, goldPill, statusIcon } from "@/components/zuno/dash/parts";
import { Page } from "@/components/zuno/dash/ui";
import { useContracts } from "@/hooks/queries/useContracts";
import { useActiveTransactions } from "@/hooks/queries/useTransactions";
import { displayDate, formatDateNairobi } from "@/lib/api/mappers";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/app/track")({
  head: () => ({ meta: [{ title: "Tracking — ZUNO" }] }),
  component: TrackDelivery,
});

// Orders funded or in-transit are the ones worth tracking; completed/refunded
// deals belong in Activity instead.
const TRACKABLE = new Set([
  "Pending",
  "Funded",
  "Protected",
  "In transit",
  "Inspection",
  "Disputed",
]);

function TrackDelivery() {
  const { data: orders, isLoading, isError, refetch } = useActiveTransactions();
  const trackable = (orders ?? []).filter((t) => TRACKABLE.has(t.status));
  const { data: contracts } = useContracts();
  const waiting = (contracts ?? []).filter(
    (c) => c.viewerRole === "buyer" && c.status === "SELLER_REVIEWING",
  );
  // Requests the seller turned down in the last 3 days, so the buyer sees it without opening the bell.
  const declined = (contracts ?? []).filter(
    (c) =>
      c.viewerRole === "buyer" &&
      c.status === "REJECTED" &&
      Date.now() - new Date(c.expiresAt).getTime() < 3 * 86400000 + 86400000,
  );

  const loaded = !isLoading && !isError;
  const nothing = trackable.length + waiting.length + declined.length === 0;

  return (
    <Page title="Tracking">
      {isLoading && <ListSkeleton rows={3} />}
      {isError && (
        <ErrorState description="Couldn't load your deliveries." onRetry={() => refetch()} />
      )}
      {loaded && nothing && (
        <EmptyState
          icon={Package}
          title="Nothing on its way"
          description="Deals you're waiting on show up here."
          action={
            <Link to="/app/new-escrow" className={goldPill}>
              New deal
            </Link>
          }
        />
      )}
      <ul>
        {waiting.map((c) => (
          <DealRow
            key={c.id}
            icon={Clock}
            item={c.itemName}
            status={`The seller can answer until ${formatDateNairobi(c.expiresAt, true)}`}
            amount={formatCurrency(c.amount)}
            detail={formatDateNairobi(c.createdAt)}
          />
        ))}
        {loaded &&
          trackable.map((t) => (
            <DealRow
              key={t.id}
              icon={statusIcon[t.status]}
              item={t.item}
              status={`${t.seller} · ${statusWords(t, "buyer")}`}
              amount={formatCurrency(t.buyerPays ?? t.amount)}
              detail={displayDate(t.date)}
              to="/app/tracking/$id"
              params={{ id: t.id }}
            />
          ))}
        {declined.map((c) => (
          <DealRow
            key={`d${c.id}`}
            icon={X}
            item={c.itemName}
            status="The seller said no. No money was taken."
            amount={formatCurrency(c.amount)}
            detail={formatDateNairobi(c.createdAt)}
          />
        ))}
      </ul>
    </Page>
  );
}
