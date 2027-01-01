import { createFileRoute } from "@tanstack/react-router";
import { Download, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Heading, Page } from "@/components/zuno/dash/ui";
import { KycGate } from "@/components/zuno/KycGate";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/StateViews";
import { currency } from "@/lib/zuno-data";
import { displayDate, parseAnyDate } from "@/lib/api/mappers";
import { exportToCsv } from "@/lib/csv-export";
import { sellerShare, statusWords } from "@/components/zuno/dash/deals";
import { DealRow, softPill, statusIcon } from "@/components/zuno/dash/parts";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useTransactions } from "@/hooks/queries/useTransactions";
import type { Transaction } from "@/types/models";

export const Route = createFileRoute("/seller/transactions")({
  head: () => ({ meta: [{ title: "Payouts — ZUNO Seller" }] }),
  component: () => (
    <KycGate fallback="/seller">
      <Payouts />
    </KycGate>
  ),
});

function Payouts() {
  const { data: transactions, isLoading, isError, refetch } = useTransactions();

  const { data: disputes = [] } = useDisputes();
  // Same sums as the seller home: only money that is really the seller's counts.
  const mine = (t: Transaction) => sellerShare(t, disputes);
  const finished = (transactions ?? []).filter((t) => mine(t) > 0);
  const refunded = (transactions ?? []).filter((t) => t.status === "Refunded");
  const earned = finished.reduce((sum, t) => sum + mine(t), 0);
  const paidOut = finished
    .filter((t) => t.payoutStatus === "paid")
    .reduce((sum, t) => sum + mine(t), 0);
  const pendingPayout = earned - paidOut;
  const refunds = refunded.reduce((sum, t) => sum + t.amount, 0);

  const history = [...(transactions ?? [])].sort((a, b) => parseDate(b.date) - parseDate(a.date));

  const handleExport = () => {
    try {
      exportToCsv(`zuno-payouts-${new Date().toISOString().slice(0, 10)}.csv`, history, [
        { header: "Item", accessor: (r: Transaction) => r.item },
        { header: "Date", accessor: (r: Transaction) => displayDate(r.date) },
        { header: "Amount (KES)", accessor: (r: Transaction) => r.amount },
        { header: "Status", accessor: (r: Transaction) => r.status },
        { header: "Payout status", accessor: (r: Transaction) => r.payoutStatus ?? "pending" },
      ]);
      toast.success("CSV downloaded.");
    } catch {
      toast.error("Couldn't generate the CSV. Please try again.");
    }
  };

  return (
    <Page
      title="Payouts"
      right={
        history.length > 0 && (
          <button type="button" onClick={handleExport} className={softPill + " shrink-0"}>
            <Download className="h-4 w-4" aria-hidden /> Download
          </button>
        )
      }
    >
      {isError ? (
        <ErrorState description="Couldn't load your payouts." onRetry={() => refetch()} />
      ) : isLoading ? (
        <CardSkeleton className="h-48" />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <Tile label="Earned so far" value={currency(earned)} big />
            <Tile label="Paid to you" value={currency(paidOut)} />
            <Tile label="On its way" value={currency(pendingPayout)} />
          </dl>
          {pendingPayout > 0 && (
            <p className="mt-4 text-[14px] text-muted-foreground">
              Payouts usually reach your M-Pesa shortly after the buyer confirms. It can take up to
              24 hours if the payment is still clearing. We'll tell you when it's sent.
            </p>
          )}
          {refunds > 0 && (
            <p className="mt-4 text-[14px] text-muted-foreground">
              {currency(refunds)} went back to buyers as refunds.
            </p>
          )}
          <Heading>All sales</Heading>
          {history.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={Receipt}
                title="No sales yet"
                description="Sales show up here once a buyer pays."
              />
            </div>
          ) : (
            <ul className="mt-2">
              {history.map((t) => {
                const isMine = mine(t) > 0;
                return (
                  <DealRow
                    key={t.id}
                    icon={statusIcon[t.status]}
                    item={t.item}
                    status={statusWords(t, "seller")}
                    earned={isMine}
                    amount={
                      (isMine ? "+" : "") +
                      currency(isMine ? mine(t) : (t.sellerReceives ?? t.amount))
                    }
                    detail={displayDate(t.date)}
                  />
                );
              })}
            </ul>
          )}
        </>
      )}
    </Page>
  );
}

// Seed dates are "DD/MM/YYYY" — sort newest first.
function parseDate(d: string): number {
  return parseAnyDate(d).getTime();
}

function Tile({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div
      className={
        "flex flex-col-reverse justify-end rounded-[16px] bg-surface-2 p-4 sm:p-5 " +
        (big ? "col-span-2" : "")
      }
    >
      <dt className="text-[14px] text-muted-foreground">{label}</dt>
      <dd
        className={
          "break-words font-semibold leading-tight tabular-nums tracking-[-0.03em] " +
          (big ? "text-[26px]" : "text-[17px] sm:text-[18px]")
        }
      >
        {value}
      </dd>
    </div>
  );
}
