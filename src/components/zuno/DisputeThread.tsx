import { MIN_PAYOUT_KES } from "@/lib/fees";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import { goldPill, softPill } from "@/components/zuno/dash/parts";
import {
  Field,
  Heading,
  inputClass,
  Page,
  sandBox,
  Tag,
  wideRed,
  wideSoft,
} from "@/components/zuno/dash/ui";
import { disputesService } from "@/services/disputes.service";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useTransaction } from "@/hooks/queries/useTransactions";
import { errorMessage } from "@/lib/api/client";

const fmt = (n: number) => `Ksh ${n.toLocaleString("en-KE")}`;

/** Buyer/seller conversation, settlement offers and escalation for one dispute. */
export function DisputeThread({ id, backTo }: { id: string; backTo: string }) {
  const qc = useQueryClient();
  const { data: disputes } = useDisputes();
  const dispute = disputes?.find((d) => d.id === id);
  const { data: tx } = useTransaction(dispute?.transactionId);
  const thread = useQuery({
    queryKey: ["dispute-thread", id],
    queryFn: () => disputesService.thread(id),
    refetchInterval: 15000,
  });
  const [text, setText] = useState("");
  const [offer, setOffer] = useState("");
  const [counter, setCounter] = useState<Record<string, string>>({});

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["dispute-thread", id] });
    qc.invalidateQueries({ queryKey: ["disputes"] });
    qc.invalidateQueries({ queryKey: ["transactions"] });
  };
  const act = useMutation({
    mutationFn: (fn: () => Promise<void>) => fn(),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const closed = !dispute || dispute.status === "resolved" || dispute.status === "rejected";
  const maxRefund = tx?.sellerReceives ?? 0;
  const role = thread.data?.viewerRole;

  const sendOffer = () => {
    const amt = Math.round(Number(offer));
    // M-Pesa can't send less than Ksh 10, so neither side can be left with less than that.
    const left = maxRefund - amt;
    if (
      !amt ||
      amt < MIN_PAYOUT_KES ||
      (maxRefund && (left < 0 || (left > 0 && left < MIN_PAYOUT_KES)))
    )
      return toast.error(
        `Enter a refund from ${fmt(MIN_PAYOUT_KES)} to ${fmt(maxRefund - MIN_PAYOUT_KES)}, or ${fmt(maxRefund)} for everything.`,
      );
    act.mutate(async () => {
      await disputesService.makeOffer(id, amt, `I offer to refund ${fmt(amt)} to settle this.`);
      setOffer("");
      toast.success("Offer sent.");
    });
  };

  const underReview = dispute?.status === "under_review";
  const outcome =
    dispute?.resolution === "SPLIT"
      ? `Split. The buyer gets ${fmt(dispute.splitBuyerAmount ?? 0)} and the seller gets ${fmt(dispute.splitSellerAmount ?? 0)}.`
      : dispute?.resolution === "REFUND_BUYER"
        ? "The buyer got their money back."
        : "The money went to the seller.";
  const onWhite = softPill.replace("bg-surface-2", "bg-background");

  return (
    <Page
      title={tx?.item ?? "Dispute"}
      back={backTo}
      right={
        dispute && (
          <Tag tone={closed ? "plain" : "red"}>
            {closed ? "Settled" : underReview ? "With ZUNO" : "Open"}
          </Tag>
        )
      }
    >
      <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <div className="min-w-0">
          {dispute && (
            <div className="text-[14px]">
              <p className="text-[16px] font-semibold first-letter:uppercase">{dispute.reason}</p>
              {dispute.description && (
                <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">
                  {dispute.description}
                </p>
              )}
              <p className="mt-1 text-muted-foreground">Deal {dispute.transactionId}</p>
              {dispute.resolution && (
                <div className="mt-4 rounded-[16px] bg-surface-2 p-4">
                  <p className="font-semibold">{outcome}</p>
                  {dispute.resolutionNote && <p className="mt-1">{dispute.resolutionNote}</p>}
                </div>
              )}
            </div>
          )}

          <Heading>Messages</Heading>
          <div className="mt-4 space-y-3">
            {thread.isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" aria-hidden />}
            {thread.isError && (
              <p className="text-[14px] text-destructive">Couldn't load the messages.</p>
            )}
            {thread.data?.messages.map((m) => (
              <div key={m.id} className={"flex " + (m.mine ? "justify-end" : "justify-start")}>
                <div
                  className={
                    "max-w-[85%] break-words rounded-[16px] px-4 py-3 text-[14px] " +
                    (m.mine ? "bg-primary text-gold-foreground" : "bg-surface-2")
                  }
                >
                  <p className="mb-0.5 text-[12px] font-semibold capitalize opacity-75">
                    {m.mine ? "You" : m.senderRole.toLowerCase()}
                  </p>
                  {m.isOffer && m.offerAmount != null && (
                    <p className="font-semibold">
                      Offer: {fmt(m.offerAmount)} back to the buyer
                      {m.offerStatus && (
                        <span className="font-normal"> ({m.offerStatus.toLowerCase()})</span>
                      )}
                    </p>
                  )}
                  {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                  {m.isOffer && m.offerStatus === "PENDING" && !m.mine && !closed && (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={act.isPending}
                          onClick={() =>
                            act.mutate(async () => {
                              await disputesService.respondToOffer(id, m.id, "ACCEPTED");
                              toast.success("Offer accepted. Settling now.");
                            })
                          }
                          className={goldPill}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={act.isPending}
                          onClick={() =>
                            act.mutate(() => disputesService.respondToOffer(id, m.id, "REJECTED"))
                          }
                          className={onWhite}
                        >
                          Say no
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <input
                          inputMode="numeric"
                          aria-label="Your own offer in shillings"
                          placeholder="Your offer (Ksh)"
                          value={counter[m.id] ?? ""}
                          onChange={(e) => setCounter({ ...counter, [m.id]: e.target.value })}
                          className={inputClass + " min-w-0 flex-1 !py-2"}
                        />
                        <button
                          type="button"
                          disabled={act.isPending}
                          onClick={() => {
                            const a = Number(counter[m.id]);
                            if (!a) return toast.error("Enter an amount.");
                            act.mutate(() =>
                              disputesService.respondToOffer(id, m.id, "COUNTERED", a),
                            );
                          }}
                          className={onWhite}
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {thread.data?.messages.length === 0 && (
              <p className="text-[14px] text-muted-foreground">
                No messages yet. Writing to each other is the quickest way to settle.
              </p>
            )}
          </div>

          {!closed && (
            <div className="mt-5 flex gap-2">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                aria-label="Write a message"
                placeholder="Write a message"
                className={inputClass + " min-w-0 flex-1 rounded-full"}
              />
              <button
                type="button"
                disabled={act.isPending || !text.trim()}
                aria-label="Send"
                onClick={() =>
                  act.mutate(async () => {
                    await disputesService.sendMessage(id, text.trim());
                    setText("");
                  })
                }
                className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-primary text-gold-foreground disabled:opacity-50"
              >
                <Send className="h-5 w-5" aria-hidden />
              </button>
            </div>
          )}
        </div>

        {!closed && (
          <div className="space-y-3">
            {!underReview && (
              <section className={sandBox}>
                <h2 className="text-[18px] tracking-[-0.025em]">Settle it together</h2>
                <p className="mt-1 text-[14px] text-muted-foreground">
                  Offer how much goes back to the buyer
                  {maxRefund ? `, up to ${fmt(maxRefund)}` : ""}. The seller keeps the rest.
                </p>
                <div className="mt-4 space-y-3">
                  <Field label="Amount back to the buyer (Ksh)">
                    <input
                      inputMode="numeric"
                      value={offer}
                      onChange={(e) => setOffer(e.target.value.replace(/[^0-9]/g, ""))}
                      className={inputClass}
                    />
                  </Field>
                  <button
                    type="button"
                    disabled={act.isPending}
                    onClick={sendOffer}
                    className={goldPill + " min-h-12 w-full"}
                  >
                    Send offer
                  </button>
                </div>
              </section>
            )}
            <label
              className={wideSoft + " cursor-pointer focus-within:ring-2 focus-within:ring-ring"}
            >
              <Paperclip className="h-4 w-4" aria-hidden /> Add a photo or PDF
              <input
                type="file"
                className="sr-only"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f)
                    act.mutate(async () => {
                      await disputesService.uploadEvidence(id, f, "photo");
                      toast.success("Evidence uploaded.");
                    });
                }}
              />
            </label>
            {underReview ? (
              <p className="text-[14px] text-muted-foreground">
                ZUNO is looking at this and will make the final decision.
              </p>
            ) : (
              <button
                type="button"
                disabled={act.isPending}
                onClick={() => {
                  if (confirm("Ask ZUNO to decide? Our decision will be final."))
                    act.mutate(async () => {
                      await disputesService.escalate(id);
                      toast.success("Sent to ZUNO to decide.");
                    });
                }}
                className={wideRed}
              >
                Ask ZUNO to decide
              </button>
            )}
            {role && (
              <p className="text-center text-[13px] text-muted-foreground">
                You are the {role} in this deal.
              </p>
            )}
          </div>
        )}
      </div>
    </Page>
  );
}
