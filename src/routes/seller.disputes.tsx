import { createFileRoute } from "@tanstack/react-router";
import { CircleHelp, PackageCheck, Undo2 } from "lucide-react";
import { Disputes, type DisputeReason } from "./app.disputes";

export const Route = createFileRoute("/seller/disputes")({
  head: () => ({ meta: [{ title: "Disputes — ZUNO Seller" }] }),
  component: SellerDisputes,
});

const SELLER_REASONS: DisputeReason[] = [
  {
    title: "Buyer disputes a delivered item",
    desc: "You can prove it was delivered, but the buyer says otherwise",
    icon: PackageCheck,
  },
  {
    title: "Unfair return or refund request",
    desc: "The buyer wants money back and you don't agree",
    icon: Undo2,
  },
  { title: "Other issue", desc: "Tell us what happened", icon: CircleHelp },
];

function SellerDisputes() {
  return (
    <Disputes
      helpTo="/seller/help"
      threadBase="/seller/dispute"
      emptyOrdersLabel="No open orders to report"
      reasons={SELLER_REASONS}
    />
  );
}
