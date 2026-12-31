import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Clock, Inbox, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { DealRow, goldPill, softPill } from "@/components/zuno/dash/parts";
import { Field, Heading, inputClass, Page, sandBox } from "@/components/zuno/dash/ui";
import { KycRequiredDialog } from "@/components/zuno/KycRequiredDialog";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { isKycVerified } from "@/lib/zuno-kyc";
import { useContracts, useCreateDeal, useRespondToContract } from "@/hooks/queries/useContracts";
import { formatCurrency } from "@/services/transactions.service";
import { DELIVERY_METHODS, type Contract } from "@/services/contracts.service";
import { formatDateNairobi } from "@/lib/api/mappers";

export const Route = createFileRoute("/seller/contracts")({
  head: () => ({ meta: [{ title: "Deal requests — ZUNO" }] }),
  component: SellerContracts,
});

function SellerContracts() {
  const { data, isLoading, isError, refetch } = useContracts();
  const rows = (data ?? []).filter((c) => c.viewerRole === "seller");
  const open = rows.filter((c) => c.status === "SELLER_REVIEWING");
  const stuck = rows.filter((c) => c.status === "AGREED" && !c.transactionId);
  const past = rows.filter((c) => c.status !== "SELLER_REVIEWING" && !stuck.includes(c));

  return (
    <Page title="Requests">
      {isLoading && <ListSkeleton rows={2} />}
      {isError && (
        <ErrorState description="Couldn't load your requests." onRetry={() => refetch()} />
      )}
      {!isLoading && !isError && rows.length === 0 && (
        <EmptyState
          icon={Inbox}
          title="No requests yet"
          description="When a buyer wants to buy from you, their request appears here."
        />
      )}
      <div className="space-y-3">
        {open.map((c) => (
          <RequestCard key={c.id} c={c} />
        ))}
        {stuck.map((c) => (
          <StuckCard key={c.id} c={c} />
        ))}
      </div>
      {past.length > 0 && (
        <>
          <Heading first={open.length + stuck.length === 0}>Earlier</Heading>
          <ul className="mt-2">
            {past.map((c) => {
              const [icon, word] = PAST[c.status] ?? [Clock, "Closed"];
              return (
                <DealRow
                  key={c.id}
                  icon={icon}
                  item={c.itemName}
                  status={`${c.buyerName} · ${word}`}
                  amount={formatCurrency(c.amount)}
                  detail={formatDateNairobi(c.createdAt)}
                />
              );
            })}
          </ul>
        </>
      )}
    </Page>
  );
}

const PAST: Record<string, [typeof Check, string]> = {
  AGREED: [Check, "You agreed"],
  REJECTED: [X, "You said no"],
  EXPIRED: [Clock, "Ran out of time"],
  CANCELLED: [X, "Cancelled"],
};

/** Agreed, but the buyer has nothing to pay yet. */
function StuckCard({ c }: { c: Contract }) {
  const create = useCreateDeal();
  return (
    <section className={sandBox}>
      <h2 className="break-words text-[17px] leading-tight tracking-[-0.02em]">{c.itemName}</h2>
      <p className="mt-1 text-[14px] text-muted-foreground">
        You agreed to {formatCurrency(c.amount)} with {c.buyerName}, but the payment link wasn't
        made.
      </p>
      <button
        type="button"
        disabled={create.isPending}
        onClick={() =>
          create.mutate(c.id, {
            onSuccess: () => toast.success("Done. The buyer can pay now."),
            onError: (e) => toast.error(e instanceof Error ? e.message : "Please try again."),
          })
        }
        className={goldPill + " mt-4"}
      >
        {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Send payment
        link
      </button>
    </section>
  );
}

function RequestCard({ c }: { c: Contract }) {
  const respond = useRespondToContract();
  const [text, setText] = useState("");
  const [kycOpen, setKycOpen] = useState(false);

  const act = (action: "confirm" | "reject") => {
    if (action === "confirm" && !isKycVerified()) {
      setKycOpen(true);
      return;
    }
    if (text.trim().length < (action === "confirm" ? 20 : 3)) {
      toast.error(
        action === "confirm"
          ? "Write what you will deliver (at least 20 characters). This is your written agreement."
          : "Tell the buyer why you can't do this deal.",
      );
      return;
    }
    respond.mutate(
      { id: c.id, action, text: text.trim() },
      {
        onSuccess: () =>
          toast.success(
            action === "confirm" ? "Agreed. The buyer can pay now." : "Request declined.",
          ),
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't save your answer."),
      },
    );
  };

  return (
    <section className={sandBox}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="break-words text-[17px] leading-tight tracking-[-0.02em]">{c.itemName}</h2>
          <p className="mt-0.5 text-[14px] text-muted-foreground">From {c.buyerName}</p>
        </div>
        <p className="whitespace-nowrap text-[17px] font-semibold leading-tight tabular-nums tracking-[-0.025em]">
          {formatCurrency(c.amount)}
        </p>
      </div>
      <p className="mt-5 text-[14px] font-semibold">What the buyer expects</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-[15px]">{c.buyerExpectations}</p>
      <p className="mt-3 text-[14px] text-muted-foreground">
        {DELIVERY_METHODS.find((d) => d.id === c.deliveryMethod)?.label ?? c.deliveryMethod}
        {c.deliveryLocation ? ` · ${c.deliveryLocation}` : ""}
        <br />
        Answer before {formatDateNairobi(c.expiresAt, true)}
      </p>
      <div className="mt-5">
        <Field
          label="Your answer"
          hint="Say exactly what you'll deliver, or why you can't. This is your written agreement."
        >
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          onClick={() => act("confirm")}
          disabled={respond.isPending}
          className={goldPill + " sm:min-w-32"}
        >
          {respond.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Agree
        </button>
        <button
          type="button"
          onClick={() => act("reject")}
          disabled={respond.isPending}
          className={softPill.replace("bg-surface-2", "bg-background")}
        >
          Say no
        </button>
      </div>
      <KycRequiredDialog
        open={kycOpen}
        onOpenChange={setKycOpen}
        title="Verify your identity to accept deals"
        description="Sellers verify their identity before accepting deals. It only takes a few minutes."
      />
    </section>
  );
}
