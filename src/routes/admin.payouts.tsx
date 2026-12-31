import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Clock, RefreshCw, TriangleAlert, Wallet } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { goldPill, softPill } from "@/components/zuno/dash/parts";
import { Circle, Heading, Pills } from "@/components/zuno/dash/ui";
import { useAdminPayouts, useMarkPayoutPaid, useRetryPayout } from "@/hooks/queries/useAdmin";
import { errorMessage } from "@/lib/api/client";
import type { AdminPayout } from "@/services/admin.service";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/admin/payouts")({
  head: () => ({ meta: [{ title: "Payouts — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminPayouts />
    </AdminGate>
  ),
});

const WHO: Record<AdminPayout["type"], string> = {
  SELLER_RELEASE: "Payment to seller",
  BUYER_REFUND: "Refund to buyer",
  SPLIT_SELLER: "Seller's share",
  SPLIT_BUYER: "Buyer's share",
};
const STATUS: Record<AdminPayout["status"], string> = {
  PENDING: "Waiting to be sent",
  PROCESSING: "Being sent",
  COMPLETED: "Paid",
  FAILED: "Failed",
  NEEDS_REVIEW: "Not confirmed, check M-Pesa",
};
const TABS = ["In progress", "Paid"] as const;
const isStuck = (p: AdminPayout) => p.status === "FAILED" || p.status === "NEEDS_REVIEW";

function AdminPayouts() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("In progress");
  const { data, isLoading, isError, refetch } = useAdminPayouts(
    tab === "Paid" ? "COMPLETED" : undefined,
  );
  const stuck = data?.filter(isStuck) ?? [];
  const rest = data?.filter((p) => !isStuck(p)) ?? [];
  return (
    <AdminPage
      title="Payouts"
      intro="ZUNO sends payouts and refunds to M-Pesa by itself. Only the ones that failed need you."
    >
      <Pills label="Show" items={TABS} value={tab} onChange={setTab} />
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={4} />
        ) : isError ? (
          <ErrorState description="Couldn't load the payouts." onRetry={() => refetch()} />
        ) : !data?.length ? (
          <EmptyState
            icon={Wallet}
            title={tab === "Paid" ? "Nothing paid yet" : "No payouts waiting"}
          />
        ) : (
          <>
            {stuck.length > 0 && (
              <>
                <Heading first>Needs you now</Heading>
                <ul className="mt-3 divide-y divide-border rounded-[16px] border border-border">
                  {stuck.map((p) => (
                    <Row key={p.id} p={p} />
                  ))}
                </ul>
              </>
            )}
            {rest.length > 0 && (
              <>
                {stuck.length > 0 && <Heading>On the way</Heading>}
                <ul
                  className={
                    "divide-y divide-border rounded-[16px] border border-border " +
                    (stuck.length > 0 ? "mt-3" : "")
                  }
                >
                  {rest.map((p) => (
                    <Row key={p.id} p={p} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </AdminPage>
  );
}

function Row({ p }: { p: AdminPayout }) {
  const retry = useRetryPayout();
  const markPaid = useMarkPayoutPaid();
  const [ask, setAsk] = useState<Ask | null>(null);
  const busy = retry.isPending || markPaid.isPending;
  const unsure = p.status === "NEEDS_REVIEW";
  const stuck = isStuck(p);

  const send = () =>
    retry.mutate(
      { id: p.id, confirmedNotPaid: unsure },
      {
        onSuccess: () => toast.success("Back in the queue. It will be sent shortly."),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  const tryAgain = () =>
    unsure
      ? setAsk({
          title: "Was this one really not sent?",
          text: `Open the M-Pesa portal and check that ${formatCurrency(p.amount)} did NOT reach ${p.phone}. If it did, sending again pays them twice.`,
          confirm: "It wasn't sent, try again",
          danger: true,
          run: send,
        })
      : send();
  const recordPaid = () =>
    setAsk({
      title: "Mark as paid?",
      text: `Only do this if you sent ${formatCurrency(p.amount)} to ${p.phone} yourself. ZUNO won't send it again.`,
      confirm: "Mark as paid",
      fields: [
        {
          name: "ref",
          label: "M-Pesa code (optional)",
          hint: "For example SLX1234567. Leave empty to record the time instead.",
        },
      ],
      run: (v) =>
        markPaid.mutate(
          { id: p.id, reference: v.ref.trim() || undefined },
          {
            onSuccess: () => toast.success("Marked as paid."),
            onError: (e) => toast.error(errorMessage(e)),
          },
        ),
    });

  return (
    <li className="p-4 sm:px-6">
      <div className="flex items-start gap-3.5 sm:gap-4">
        <Circle
          icon={stuck ? TriangleAlert : p.status === "COMPLETED" ? Check : Clock}
          tone={stuck ? "red" : "plain"}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <p className="text-[15px] font-semibold">{WHO[p.type]}</p>
            <p className="text-[15px] font-semibold tabular-nums">{formatCurrency(p.amount)}</p>
          </div>
          <p className="text-[13px] leading-snug text-muted-foreground">
            {STATUS[p.status]}
            {p.attempts > 1 ? `, tried ${p.attempts} times` : ""}
          </p>
          <p className="break-words text-[13px] leading-snug text-muted-foreground">
            {p.phone} · {p.transactionId}
            {p.reference ? ` · ${p.reference}` : ""}
          </p>
          {p.failureReason && (
            <p className="mt-1.5 break-words text-[13px] font-medium leading-snug text-destructive">
              {p.failureReason}
            </p>
          )}
          {stuck && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={tryAgain} className={goldPill}>
                <RefreshCw className="h-4 w-4" aria-hidden />{" "}
                {retry.isPending ? "Sending…" : "Try again"}
              </button>
              <button type="button" disabled={busy} onClick={recordPaid} className={softPill}>
                {markPaid.isPending ? "Saving…" : "I paid it myself"}
              </button>
            </div>
          )}
        </div>
      </div>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </li>
  );
}
