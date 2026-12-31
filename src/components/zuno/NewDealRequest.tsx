import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, inputClass, Lines, Page, sandBox, wideGold } from "@/components/zuno/dash/ui";
import { SellerPicker } from "@/components/zuno/SellerPicker";
import { useCreateContract, useFeeQuote } from "@/hooks/queries/useContracts";
import { DELIVERY_METHODS } from "@/services/contracts.service";
import { MIN_DEAL_KES } from "@/lib/fees";
import { formatCurrency } from "@/services/transactions.service";

/**
 * Step 1 of a real deal: the BUYER writes down exactly what they expect and sends it to a seller.
 * The seller confirms in writing (or declines), then creates the payment request.
 */
export function NewDealRequest({ presetSellerId }: { presetSellerId?: string }) {
  const navigate = useNavigate();
  const create = useCreateContract();
  const [form, setForm] = useState({
    sellerId: presetSellerId ?? "",
    item: "",
    description: "",
    amount: "",
    expectations: "",
    delivery: "SELLER_ARRANGED",
    location: "",
  });
  const amount = Math.round(Number(form.amount.replace(/[,\s]/g, "")) || 0);
  const { data: quote } = useFeeQuote(amount);
  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    if (!form.sellerId) return toast.error("Choose the seller.");
    if (!form.item.trim()) return toast.error("Say what you are buying.");
    if (amount < MIN_DEAL_KES)
      return toast.error(`The smallest deal is ${formatCurrency(MIN_DEAL_KES)}.`);
    if (form.expectations.trim().length < 20) {
      return toast.error(
        "Describe what you expect in at least 20 characters (size, colour, condition, accessories…).",
      );
    }
    try {
      await create.mutateAsync({
        sellerId: form.sellerId,
        itemName: form.item.trim(),
        itemDescription: form.description.trim() || undefined,
        amount,
        buyerExpectations: form.expectations.trim(),
        deliveryMethod: form.delivery,
        deliveryLocation: form.location.trim() || undefined,
      });
      toast.success("Request sent. The seller has 48 hours to confirm.");
      navigate({ to: "/app/track" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send your request.");
    }
  };

  const ready = quote && amount >= MIN_DEAL_KES;
  // Small deals pay the minimum fee, which is more than the percentage.
  const atMinimum = quote && quote.platformFee > Math.round((amount * quote.feePercent) / 100);
  const written = form.expectations.trim().length;
  return (
    <Page title="New deal" back="/app">
      <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-[14px] font-medium">Seller</p>
            <SellerPicker
              value={form.sellerId}
              onChange={(id) => setForm((f) => ({ ...f, sellerId: id }))}
            />
          </div>
          <Field label="What are you buying?">
            <input
              className={inputClass}
              placeholder="Nike Air Max, size 42"
              value={form.item}
              onChange={set("item")}
            />
          </Field>
          <Field
            label="Price you agreed (KES)"
            hint={amount < MIN_DEAL_KES && `The smallest deal is ${formatCurrency(MIN_DEAL_KES)}.`}
          >
            <input
              className={inputClass}
              inputMode="numeric"
              placeholder="4,500"
              value={form.amount}
              onChange={set("amount")}
            />
          </Field>
          <Field
            label="What exactly do you expect?"
            hint={
              written < 20
                ? `${20 - written} more characters. If there's a dispute, this is what we check.`
                : "If there's a dispute, this is what we check."
            }
          >
            <textarea
              rows={4}
              className={inputClass}
              placeholder="Size, colour, condition, box, receipt, warranty"
              value={form.expectations}
              onChange={set("expectations")}
            />
          </Field>
          <Field label="Delivery">
            <select value={form.delivery} onChange={set("delivery")} className={inputClass}>
              {/* Zuno courier is not live yet, so it is not offered. */}
              {DELIVERY_METHODS.filter((d) => d.id !== "PLATFORM_COURIER").map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Where to? (optional)">
            <input
              className={inputClass}
              placeholder="Estate, street or pick-up point"
              value={form.location}
              onChange={set("location")}
            />
          </Field>
        </div>

        <section className={sandBox + " lg:sticky lg:top-0"}>
          <h2 className="text-[18px] tracking-[-0.025em]">
            {ready ? "What you'll pay" : "Nothing to pay yet"}
          </h2>
          {ready && (
            <div className="mt-3">
              <Lines
                rows={[
                  ["Item price", formatCurrency(quote.itemPrice)],
                  ["Your half of the fee", formatCurrency(quote.buyerFeeShare)],
                ]}
                total={["Total", formatCurrency(quote.buyerPays)]}
              />
            </div>
          )}
          <p className="mt-3 text-[14px] text-muted-foreground">
            {ready &&
              (atMinimum
                ? `The fee is ${formatCurrency(quote.platformFee)}, our smallest, shared equally with the seller. `
                : `The fee is ${quote.feePercent}%, shared equally with the seller. `)}
            You only pay after the seller agrees in writing. They have 48 hours to answer.
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={create.isPending}
            className={wideGold + " mt-6"}
          >
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Send to seller
          </button>
        </section>
      </div>
    </Page>
  );
}
