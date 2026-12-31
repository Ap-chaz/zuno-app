import type { Dispute, Transaction, TxStatus } from "@/types/models";

export type Side = "buyer" | "seller";

/** The buyer has paid and ZUNO is still holding the money. */
const HELD: TxStatus[] = ["Funded", "Protected", "In transit", "Inspection", "Disputed"];
export const isHeld = (t: Transaction) => HELD.includes(t.status);

export const isOpenDispute = (d: Dispute) => d.status !== "resolved" && d.status !== "rejected";

const WORDS: Record<TxStatus, [buyer: string, seller: string]> = {
  Pending: ["Waiting for you to pay", "Waiting for payment"],
  Funded: ["Paid, waiting for the seller to ship", "Paid, ready for you to ship"],
  Protected: ["Paid, waiting for the seller to ship", "Paid, ready for you to ship"],
  "In transit": ["On its way to you", "On its way to the buyer"],
  Inspection: ["Arrived, waiting for you to check it", "The buyer is checking it"],
  Completed: ["Complete", "Complete"],
  Disputed: ["Problem reported, money frozen", "Problem reported, money frozen"],
  Refunded: ["Refunded to you", "Refunded to the buyer"],
  Resolved: ["Settled, money shared", "Settled, money shared"],
  Cancelled: ["Cancelled", "Cancelled"],
};

/** What is happening with a deal, in plain words for the person reading. */
export function statusWords(t: Transaction, side: Side): string {
  if (side === "seller" && t.status === "Completed") {
    return t.payoutStatus === "paid" ? "Paid to you" : "Approved, your payout is on its way";
  }
  return WORDS[t.status][side === "buyer" ? 0 : 1];
}

const isLive = (t: Transaction) => t.status === "Pending" || isHeld(t);

/** Deals still moving come first; the API already sends newest first. */
export function liveFirst(list: Transaction[]): Transaction[] {
  return [...list.filter(isLive), ...list.filter((t) => !isLive(t))];
}

/** What the seller gets from a finished deal. A settled dispute pays only the agreed share. */
export function sellerShare(t: Transaction, disputes: Dispute[]): number {
  if (t.status === "Completed") return t.sellerReceives ?? t.amount;
  if (t.status === "Resolved") {
    return (
      disputes.find((d) => d.transactionId === t.id && d.splitSellerAmount != null)
        ?.splitSellerAmount ?? 0
    );
  }
  return 0;
}
