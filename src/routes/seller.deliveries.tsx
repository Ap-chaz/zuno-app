import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Camera, Package, Receipt as ReceiptIcon, Truck, X } from "lucide-react";
import { toast } from "sonner";
import { sellerShare, statusWords } from "@/components/zuno/dash/deals";
import { goldPill, softPill, statusIcon } from "@/components/zuno/dash/parts";
import {
  Circle,
  Field,
  inputClass,
  Lines,
  Page,
  Pills,
  wideGold,
  wideSoft,
} from "@/components/zuno/dash/ui";
import { ReceiptSheet } from "@/components/zuno/ReceiptSheet";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { currency } from "@/lib/zuno-data";
import { KycRequiredDialog } from "@/components/zuno/KycRequiredDialog";
import { isKycVerified } from "@/lib/zuno-kyc";
import { useShipTransaction, useTransactions } from "@/hooks/queries/useTransactions";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { formatDateNairobi } from "@/lib/api/mappers";
import type { ReceiptData } from "@/lib/receipt";
import type { Dispute, Transaction } from "@/types/models";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/seller/deliveries")({
  head: () => ({ meta: [{ title: "Orders — ZUNO" }] }),
  component: Deliveries,
});

const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp"];
// The API refuses uploads over 8 MB in total.
const MAX_RECEIPT_MB = 7;

const tabs = ["To ship", "On the way", "Finished"] as const;
type Tab = (typeof tabs)[number];

const STATUSES_FOR_TAB: Record<Tab, Transaction["status"][]> = {
  "To ship": ["Funded"],
  "On the way": ["Protected", "In transit", "Inspection", "Disputed"],
  Finished: ["Completed", "Resolved"],
};
const EMPTY: Record<Tab, string> = {
  "To ship": "Orders appear here once the buyer has paid ZUNO.",
  "On the way": "Orders you've shipped appear here.",
  Finished: "Orders the buyer has approved appear here.",
};
/** "Protected" here means already shipped, so it reads like any other order on its way. */
const words = (t: Transaction) =>
  statusWords(t.status === "Protected" ? { ...t, status: "In transit" } : t, "seller");

function Deliveries() {
  const { data: transactions, isLoading, isError, refetch } = useTransactions();
  const ship = useShipTransaction();
  const { data: disputes = [] } = useDisputes();
  const [shipOrder, setShipOrder] = useState<Transaction | null>(null);
  const [tracking, setTracking] = useState({ courier: "", number: "", notes: "" });
  const [receipt, setReceipt] = useState<File | null>(null);
  const hasProof = tracking.number.trim() !== "" || receipt !== null;

  const [tab, setTab] = useState<Tab>("To ship");
  const [detailsOrder, setDetailsOrder] = useState<Transaction | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Transaction | null>(null);
  const [kycOpen, setKycOpen] = useState(false);

  const byTab = useMemo(() => {
    const buckets: Record<Tab, Transaction[]> = { "To ship": [], "On the way": [], Finished: [] };
    for (const t of transactions ?? []) {
      const tabForStatus = (Object.keys(STATUSES_FOR_TAB) as Tab[]).find((k) =>
        STATUSES_FOR_TAB[k].includes(t.status),
      );
      if (tabForStatus) buckets[tabForStatus].push(t);
    }
    return buckets;
  }, [transactions]);

  const openShip = (order: Transaction) => {
    // The API refuses shipping for unverified sellers too; this just explains why up front.
    if (!isKycVerified()) {
      setKycOpen(true);
      return;
    }
    setTracking({ courier: "", number: "", notes: "" });
    setReceipt(null);
    setShipOrder(order);
  };

  const pickReceipt = (file: File | undefined) => {
    if (!file) return;
    if (!RECEIPT_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WEBP photo.");
      return;
    }
    if (file.size > MAX_RECEIPT_MB * 1024 * 1024) {
      toast.error(`That photo is too big. Choose one under ${MAX_RECEIPT_MB} MB.`);
      return;
    }
    setReceipt(file);
  };

  const submitShip = () => {
    if (!shipOrder) return;
    if (!hasProof) {
      toast.error("Add a tracking number or a photo of the courier receipt.");
      return;
    }
    ship.mutate(
      {
        id: shipOrder.id,
        trackingNumber: tracking.number.trim() || undefined,
        receipt: receipt ?? undefined,
        courierName: tracking.courier.trim() || undefined,
        notes: tracking.notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`${shipOrder.item} marked as shipped. The buyer has been notified.`);
          setShipOrder(null);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update this order."),
      },
    );
  };

  return (
    <Page title="Orders">
      <Pills
        label="Show"
        items={tabs}
        value={tab}
        onChange={setTab}
        count={(t) => byTab[t].length}
      />

      <div className="mt-6">
        {isError ? (
          <ErrorState description="Couldn't load your orders." onRetry={() => refetch()} />
        ) : isLoading ? (
          <ListSkeleton rows={3} />
        ) : byTab[tab].length === 0 ? (
          <EmptyState icon={Package} title="Nothing here" description={EMPTY[tab]} />
        ) : (
          <ul className="space-y-2.5 sm:space-y-3">
            {byTab[tab].map((o) => (
              <li
                key={o.id}
                className="flex flex-col gap-4 rounded-[16px] bg-surface-2 p-4 sm:flex-row sm:items-center sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <Circle
                    icon={statusIcon[o.status]}
                    tone={o.status === "Disputed" ? "red" : tab === "To ship" ? "gold" : "white"}
                  />
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words text-[16px] font-semibold leading-snug">
                      {o.item}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {o.buyerName ?? "Unknown buyer"} · {words(o)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tab === "To ship" && (
                    <button
                      type="button"
                      disabled={ship.isPending}
                      onClick={() => openShip(o)}
                      className={goldPill}
                    >
                      <Truck className="h-4 w-4" aria-hidden /> Mark shipped
                    </button>
                  )}
                  {/* Only when the seller earned something: a refunded deal has no payout to show. */}
                  {(o.status === "Completed" || o.status === "Resolved") &&
                    payoutOf(o, disputes) > 0 && (
                      <button type="button" onClick={() => setReceiptOrder(o)} className={onSand}>
                        <ReceiptIcon className="h-4 w-4" aria-hidden /> Receipt
                      </button>
                    )}
                  <button type="button" onClick={() => setDetailsOrder(o)} className={onSand}>
                    Details
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={detailsOrder !== null} onOpenChange={(open) => !open && setDetailsOrder(null)}>
        <DialogContent>
          {detailsOrder && (
            <>
              <DialogHeader>
                <DialogTitle>{detailsOrder.item}</DialogTitle>
                <DialogDescription>{words(detailsOrder)}</DialogDescription>
              </DialogHeader>
              <Lines
                rows={[
                  ["Deal number", detailsOrder.id],
                  ["Buyer", detailsOrder.buyerName ?? "Unknown buyer"],
                  ["Order placed", formatDateNairobi(detailsOrder.date, true)],
                  ["Item price", currency(detailsOrder.amount)],
                ]}
                total={["You receive", currency(payoutOf(detailsOrder, disputes))]}
              />
              {tab !== "Finished" && (
                <p className="text-[14px] text-muted-foreground">
                  The money is in the vault. It's sent to you once the buyer approves.
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={shipOrder !== null} onOpenChange={(open) => !open && setShipOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as shipped</DialogTitle>
            <DialogDescription>
              {shipOrder?.item}. Add a tracking number or a photo of the courier receipt. The buyer
              sees it, and it protects you if there's a dispute.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Courier (optional)">
              <input
                value={tracking.courier}
                onChange={(e) => setTracking((t) => ({ ...t, courier: e.target.value }))}
                placeholder="Wells Fargo, G4S"
                className={inputClass}
              />
            </Field>
            <Field label="Tracking or waybill number">
              <input
                value={tracking.number}
                onChange={(e) => setTracking((t) => ({ ...t, number: e.target.value }))}
                className={inputClass}
              />
            </Field>
            {receipt ? (
              <div className="flex min-h-12 items-center gap-3 rounded-full bg-surface-2 pl-5 pr-1 text-[14px] font-semibold">
                <Camera className="h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{receipt.name}</span>
                <button
                  type="button"
                  aria-label="Remove receipt photo"
                  onClick={() => setReceipt(null)}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label
                className={wideSoft + " cursor-pointer focus-within:ring-2 focus-within:ring-ring"}
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden />
                {tracking.number.trim() ? "Add receipt photo (optional)" : "Or add a receipt photo"}
                <input
                  type="file"
                  accept={RECEIPT_TYPES.join(",")}
                  className="sr-only"
                  onChange={(e) => pickReceipt(e.target.files?.[0])}
                />
              </label>
            )}
            <Field label="Note for the buyer (optional)">
              <textarea
                value={tracking.notes}
                onChange={(e) => setTracking((t) => ({ ...t, notes: e.target.value }))}
                rows={2}
                className={inputClass}
              />
            </Field>
            <button
              type="button"
              onClick={submitShip}
              disabled={ship.isPending || !hasProof}
              className={wideGold}
            >
              {ship.isPending ? (receipt ? "Uploading photo…" : "Saving…") : "Confirm shipped"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <KycRequiredDialog
        open={kycOpen}
        onOpenChange={setKycOpen}
        title="Verify your identity to continue"
        description="Sellers must complete identity verification (KYC) before shipping orders or receiving payouts. It only takes a few minutes and you only do it once."
      />

      {receiptOrder && (
        <ReceiptSheet
          data={buildReceiptData(receiptOrder, disputes)}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </Page>
  );
}

const onSand = softPill.replace("bg-surface-2", "bg-background");

/** A settled dispute pays only the agreed share; any other deal pays the usual amount. */
const payoutOf = (t: Transaction, disputes: Dispute[]) =>
  t.status === "Resolved" ? sellerShare(t, disputes) : (t.sellerReceives ?? t.amount);

function buildReceiptData(order: Transaction, disputes: Dispute[]): ReceiptData {
  // All amounts come from the API (calculated server-side); nothing is recomputed here.
  const date = formatDateNairobi(order.date, true);
  const sellerFee = order.sellerFeeShare ?? 0;
  const payout = payoutOf(order, disputes);

  return {
    id: order.id,
    kind: "payout",
    dateLabel: date,
    rows: [
      { label: "Item", value: order.item },
      { label: "Buyer", value: order.buyerName ?? "Unknown buyer" },
      { label: "Item price", value: currency(order.amount) },
      { label: "Your half of the fee", value: `-${currency(sellerFee)}` },
      ...(order.mpesaReference
        ? [{ label: "Buyer's M-Pesa receipt", value: order.mpesaReference }]
        : []),
    ],
    totalLabel: "Your payout",
    totalValue: currency(payout),
  };
}
