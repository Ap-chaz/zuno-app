import { MIN_PAYOUT_KES } from "@/lib/fees";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileText, Handshake, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { softPill } from "@/components/zuno/dash/parts";
import {
  Circle,
  Field,
  Heading,
  Lines,
  inputClass,
  textLink,
  wideGold,
} from "@/components/zuno/dash/ui";
import { useAdminDisputes } from "@/hooks/queries/useAdmin";
import { errorMessage } from "@/lib/api/client";
import { disputesService, type AdminResolution } from "@/services/disputes.service";
import { formatCurrency } from "@/services/transactions.service";
import type { Dispute, DisputeStatus } from "@/types/models";

export const Route = createFileRoute("/admin/disputes")({
  head: () => ({ meta: [{ title: "Disputes — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminDisputes />
    </AdminGate>
  ),
});

const STATUS: Record<DisputeStatus, string> = {
  open: "Open",
  negotiating: "Buyer and seller are talking",
  under_review: "Waiting for your decision",
  resolved: "Settled",
  rejected: "Dismissed",
};
const isClosed = (d: Dispute) => d.status === "resolved" || d.status === "rejected";

// The API turns down shorter notes.
const MIN_NOTE = 20;
const DECISIONS = ["Refund buyer", "Pay seller", "Split"] as const;
type Decision = (typeof DECISIONS)[number];

function AdminDisputes() {
  const { data: disputes, isLoading, isError, refetch } = useAdminDisputes();
  const open = disputes?.filter((d) => !isClosed(d)) ?? [];
  const closed = disputes?.filter(isClosed) ?? [];
  return (
    <AdminPage
      title="Disputes"
      intro="Read the evidence and the chat, then decide. Your decision moves the money straight away and can't be undone."
    >
      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState description="Couldn't load the disputes." onRetry={() => refetch()} />
      ) : (
        <>
          {open.length === 0 ? (
            <EmptyState icon={Check} title="No open disputes" />
          ) : (
            <ul className="space-y-4">
              {open.map((d) => (
                <DisputeCard key={d.id} dispute={d} />
              ))}
            </ul>
          )}
          {closed.length > 0 && (
            <>
              <Heading>Settled</Heading>
              <ul className="mt-3 space-y-4">
                {closed.map((d) => (
                  <DisputeCard key={d.id} dispute={d} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </AdminPage>
  );
}

function outcome(d: Dispute) {
  if (d.resolution === "SPLIT")
    return `Split: buyer ${formatCurrency(d.splitBuyerAmount ?? 0)}, seller ${formatCurrency(d.splitSellerAmount ?? 0)}`;
  return d.resolution === "REFUND_BUYER" ? "Refunded to the buyer" : "Paid to the seller";
}

function DisputeCard({ dispute }: { dispute: Dispute }) {
  const closed = isClosed(dispute);
  const [expanded, setExpanded] = useState(false);
  const detail = useQuery({
    queryKey: ["admin", "dispute", dispute.id],
    queryFn: () => disputesService.adminDetail(dispute.id),
    enabled: expanded,
  });
  const d = detail.data;

  return (
    <li className="rounded-[16px] border border-border p-4 sm:p-6">
      <div className="flex items-start gap-3.5 sm:gap-4">
        <Circle icon={closed ? Handshake : TriangleAlert} tone={closed ? "plain" : "red"} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-snug tracking-[-0.015em] first-letter:uppercase">
            {dispute.reason}
          </h3>
          <p className="text-[13px] leading-snug text-muted-foreground">{STATUS[dispute.status]}</p>
          <p className="break-words text-[13px] leading-snug text-muted-foreground">
            {dispute.transactionId}
          </p>
        </div>
      </div>
      {dispute.description && (
        <p className="mt-4 whitespace-pre-wrap break-words text-[14px] leading-relaxed">
          {dispute.description}
        </p>
      )}
      {closed && dispute.resolution && (
        <div className="mt-4 rounded-[12px] bg-surface-2 p-4 text-[14px]">
          <p className="font-semibold">{outcome(dispute)}</p>
          {dispute.resolutionNote && (
            <p className="mt-1 break-words text-muted-foreground">{dispute.resolutionNote}</p>
          )}
        </div>
      )}

      {expanded && detail.isLoading && <ListSkeleton rows={2} className="mt-4" />}
      {expanded && detail.isError && (
        <div className="mt-4">
          <ErrorState
            description="Couldn't load the evidence, so you can't decide yet."
            onRetry={() => detail.refetch()}
          />
        </div>
      )}
      {expanded && d && (
        <>
          <div className="mt-4 border-t border-border pt-3">
            <Lines
              rows={[
                ["Item", d.dispute.itemName],
                ["Buyer", d.dispute.buyerName],
                ["Seller", d.dispute.sellerName],
                ["Buyer paid", formatCurrency(d.dispute.buyerPays)],
                ["Seller would get", formatCurrency(d.dispute.sellerReceives)],
              ]}
            />
          </div>

          <h4 className="mt-6 text-[15px] font-semibold">Evidence</h4>
          {d.evidence.length ? (
            <ul className="mt-2 space-y-2 text-[14px]">
              {d.evidence.map((e) => (
                <li key={e.id} className="flex items-start gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    <a
                      href={e.url}
                      target="_blank"
                      rel="noreferrer"
                      className={textLink + " inline-block first-letter:uppercase"}
                    >
                      {e.type} from the {e.role}
                    </a>
                    {e.description && (
                      <span className="block text-[13px] text-muted-foreground">
                        {e.description}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[14px] text-muted-foreground">Nobody has added any.</p>
          )}

          <h4 className="mt-6 text-[15px] font-semibold">Chat</h4>
          {d.messages.length ? (
            <ul className="mt-2 max-h-72 space-y-3 overflow-y-auto rounded-[12px] bg-surface-2 p-4 text-[14px]">
              {d.messages.map((m) => (
                <li key={m.id} className="break-words">
                  <p className="text-[13px] font-semibold first-letter:uppercase">{m.senderRole}</p>
                  {m.isOffer && (
                    <p>
                      Offered to refund the buyer {formatCurrency(m.offerAmount ?? 0)}
                      {m.offerStatus ? ` (${m.offerStatus.toLowerCase()})` : ""}
                    </p>
                  )}
                  {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[14px] text-muted-foreground">No messages.</p>
          )}

          {!closed && (
            <Decide dispute={dispute} pool={d.dispute.sellerReceives} paid={d.dispute.buyerPays} />
          )}
        </>
      )}

      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className={softPill + " mt-5"}
      >
        {expanded ? "Close" : closed ? "See details" : "Review"}
      </button>
    </li>
  );
}

function Decide({ dispute, pool, paid }: { dispute: Dispute; pool: number; paid: number }) {
  const qc = useQueryClient();
  const [choice, setChoice] = useState<Decision>("Refund buyer");
  const [note, setNote] = useState("");
  const [buyerShare, setBuyerShare] = useState("");
  const [ask, setAsk] = useState<Ask | null>(null);

  const settle = useMutation({
    mutationFn: (v: { resolution: AdminResolution; buyer?: number; seller?: number }) =>
      disputesService.adminResolve({
        id: dispute.id,
        resolution: v.resolution,
        notes: note.trim(),
        splitBuyerAmount: v.buyer,
        splitSellerAmount: v.seller,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Dispute settled. The money is on its way.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const buyer = Number(buyerShare.replace(/[,\s]/g, ""));
  const goodSplit = Number.isInteger(buyer) && buyer >= MIN_PAYOUT_KES && pool - buyer >= MIN_PAYOUT_KES;

  const decide = () => {
    if (note.trim().length < MIN_NOTE)
      return toast.error(`Explain your decision in at least ${MIN_NOTE} characters.`);
    if (choice === "Split" && !goodSplit)
      return toast.error(
        `Enter a whole amount for the buyer, from ${MIN_PAYOUT_KES} to ${(pool - MIN_PAYOUT_KES).toLocaleString()}.`,
      );
    const plan = {
      "Refund buyer": {
        text: `The buyer gets all ${formatCurrency(paid)} back and the seller gets nothing.`,
        run: () => settle.mutate({ resolution: "REFUND_BUYER" }),
      },
      "Pay seller": {
        text: `The seller gets ${formatCurrency(pool)} and the buyer gets nothing back.`,
        run: () => settle.mutate({ resolution: "RELEASE_TO_SELLER" }),
      },
      Split: {
        text: `The buyer gets ${formatCurrency(buyer)} and the seller gets ${formatCurrency(pool - buyer)}.`,
        run: () => settle.mutate({ resolution: "SPLIT", buyer, seller: pool - buyer }),
      },
    }[choice];
    setAsk({
      title: "Settle this dispute?",
      text: `${plan.text} This can't be undone.`,
      confirm: "Yes, settle it",
      danger: true,
      run: plan.run,
    });
  };

  return (
    <div className="mt-8 space-y-5 border-t border-border pt-6">
      <h4 className="text-[18px] font-semibold tracking-[-0.025em]">Your decision</h4>
      <div role="group" aria-label="Decision" className="grid grid-cols-3 gap-2">
        {DECISIONS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === choice}
            onClick={() => setChoice(option)}
            className={
              "min-h-11 rounded-full px-2 text-[14px] font-semibold leading-tight transition-opacity hover:opacity-80 " +
              (option === choice ? "bg-foreground text-background" : "bg-surface-2")
            }
          >
            {option}
          </button>
        ))}
      </div>
      {choice === "Split" && (
        <Field
          label="Buyer gets (KES)"
          hint={
            goodSplit
              ? `The seller gets the rest: ${formatCurrency(pool - buyer)}.`
              : `There is ${formatCurrency(pool)} to share.`
          }
        >
          <input
            inputMode="numeric"
            value={buyerShare}
            onChange={(e) => setBuyerShare(e.target.value)}
            className={inputClass}
          />
        </Field>
      )}
      <Field label="Why?" hint={`The buyer and seller see this. At least ${MIN_NOTE} characters.`}>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
        />
      </Field>
      <button type="button" disabled={settle.isPending} onClick={decide} className={wideGold}>
        {settle.isPending ? "Settling…" : "Settle dispute"}
      </button>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}
