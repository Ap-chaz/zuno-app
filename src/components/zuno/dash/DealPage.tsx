import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronRight, Copy, Loader2, Receipt, Star, X } from "lucide-react";
import { toast } from "sonner";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { ReceiptSheet } from "@/components/zuno/ReceiptSheet";
import { VerificationBadge } from "@/components/zuno/VerificationBadge";
import { DashHeader, DashPage, goldPill, softPill, statusIcon } from "@/components/zuno/dash/parts";
import { isHeld, isOpenDispute, statusWords } from "@/components/zuno/dash/deals";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useSeller } from "@/hooks/queries/useSellers";
import {
  useApproveTransaction,
  useCancelTransaction,
  useConfirmDelivery,
  useTransaction,
  useTransactions,
} from "@/hooks/queries/useTransactions";
import { useAuth } from "@/hooks/useAuth";
import { displayDate, formatDateNairobi } from "@/lib/api/mappers";
import type { ReceiptData } from "@/lib/receipt";
import { formatCurrency } from "@/services/transactions.service";
import type { Transaction } from "@/types/models";

/** Where a buyer follows one deal: what has happened, what to do next, and the receipt. */
export function DealPage({ id, back }: { id: string; back: "/app" | "/app/transactions" }) {
  const { data: tx, isLoading, isError, refetch } = useTransaction(id);
  return (
    <DashPage>
      <DashHeader
        side="buyer"
        left={
          <Link
            to={back}
            aria-label="Back"
            className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
        }
      />
      <h1 className="mt-8 text-[24px] leading-tight tracking-[-0.03em] lg:mt-10">Deal details</h1>
      {isLoading ? (
        <div className="mt-8 space-y-4">
          <CardSkeleton className="h-24" />
          <CardSkeleton className="h-72" />
        </div>
      ) : isError || !tx ? (
        <div className="mt-8">
          <ErrorState
            title="Deal not found"
            description="We couldn't find this deal."
            onRetry={() => refetch()}
          />
        </div>
      ) : (
        <Deal tx={tx} />
      )}
    </DashPage>
  );
}

function Deal({ tx }: { tx: Transaction }) {
  const { user } = useAuth();
  const { data: seller } = useSeller(tx.sellerId);
  // The single-deal endpoint is public, so shipping proof only comes with the signed-in list.
  const { data: mine } = useTransactions();
  const proof = mine?.find((t) => t.id === tx.id) ?? tx;
  const [showReceipt, setShowReceipt] = useState(false);
  const total = tx.buyerPays ?? tx.amount;
  const paid = tx.status !== "Pending" && tx.status !== "Cancelled";

  const Icon = statusIcon[tx.status];
  const tab =
    "min-h-14 rounded-none border-b-2 border-transparent bg-transparent px-4 text-[15px] font-medium text-muted-foreground shadow-none data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none";

  return (
    <>
      <Tabs defaultValue="updates" className="mt-5 rounded-[16px] border border-border">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5 sm:flex-nowrap sm:px-10 sm:py-8">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-2">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[16px] leading-snug tracking-[-0.01em]">{tx.item}</h2>
            <p className="text-[14px] text-muted-foreground">{statusWords(tx, "buyer")}</p>
          </div>
          <div className="w-full pl-16 sm:w-auto sm:pl-0 sm:text-right">
            <p className="text-[16px] font-semibold leading-snug tabular-nums">
              {formatCurrency(total)}
            </p>
            <p className="text-[14px] text-muted-foreground">
              {paid ? "You paid" : tx.status === "Cancelled" ? "Total" : "Total to pay"}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1 border-y border-border px-1 sm:gap-3 sm:px-6">
          <TabsList className="h-auto rounded-none bg-transparent p-0">
            <TabsTrigger value="updates" className={tab}>
              Updates
            </TabsTrigger>
            <TabsTrigger value="details" className={tab}>
              Details
            </TabsTrigger>
          </TabsList>
          {paid && (
            <button
              type="button"
              onClick={() => setShowReceipt(true)}
              className={softPill + " mr-3 max-[359px]:mr-2 max-[359px]:px-3 sm:mr-0"}
            >
              <Receipt className="h-4 w-4 max-[359px]:hidden" aria-hidden /> Receipt
            </button>
          )}
        </div>

        <TabsContent
          value="updates"
          className="mt-0 grid items-start gap-8 p-5 sm:p-6 lg:grid-cols-[1fr_1.05fr] lg:pl-10"
        >
          <NextStep tx={tx} total={total} />
          <section className="lg:order-first lg:pt-3">
            <h3 className="sr-only">What has happened</h3>
            <Timeline tx={tx} proof={proof} />
          </section>
        </TabsContent>

        <TabsContent
          value="details"
          className="mt-0 grid items-start gap-8 p-5 sm:p-6 lg:grid-cols-[1.05fr_1fr] lg:pl-10"
        >
          <dl className="divide-y divide-border text-[14px]">
            <Row label="Item price">{formatCurrency(tx.amount)}</Row>
            <Row label="Your half of the fee">{formatCurrency(tx.buyerFeeShare ?? 0)}</Row>
            {paid && <Row label="Paid with">{mpesaLabel(user?.phone)}</Row>}
            {tx.mpesaReference && <Row label="M-Pesa receipt">{tx.mpesaReference}</Row>}
            <Row label="Category">{tx.category}</Row>
            <Row label="Deal number">
              <CopyId id={tx.id} />
            </Row>
          </dl>
          <Link
            to="/app/seller/$id"
            params={{ id: tx.sellerId }}
            className="flex items-center gap-4 rounded-[16px] bg-surface-2 p-5 transition-opacity hover:opacity-80"
          >
            <span
              aria-hidden
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-background font-semibold"
            >
              {seller?.initials ?? tx.seller.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                <span className="truncate">{tx.seller}</span>
                {seller && <VerificationBadge seller={seller} />}
              </span>
              <span className="block text-[14px] text-muted-foreground">View seller profile</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </TabsContent>
      </Tabs>

      {showReceipt && (
        <ReceiptSheet data={receiptData(tx, user?.name)} onClose={() => setShowReceipt(false)} />
      )}
    </>
  );
}

type StepState = "done" | "now" | "next" | "stopped";
type Step = { title: string; note?: ReactNode; state: StepState };

function Proof({ tx }: { tx: Transaction }) {
  if (!tx.trackingNumber && !tx.courierName && !tx.shippingReceiptUrl) return null;
  return (
    <>
      {tx.courierName ?? "Courier"}
      {tx.trackingNumber && `, tracking number ${tx.trackingNumber}`}
      {tx.shippingReceiptUrl && (
        <a
          href={tx.shippingReceiptUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block font-medium text-foreground underline underline-offset-4"
        >
          View courier receipt
        </a>
      )}
    </>
  );
}

function stepsFor(tx: Transaction, proof: Transaction): Step[] {
  const agreed: Step = {
    title: "You both agreed the deal",
    note: displayDate(tx.date),
    state: "done",
  };
  const paid: Step = { title: "Your money went into the vault", state: "done" };
  const hasProof = Boolean(proof.trackingNumber || proof.courierName || proof.shippingReceiptUrl);
  const shipped: Step = {
    title: "The seller shipped it",
    note: hasProof ? <Proof tx={proof} /> : undefined,
    state: "done",
  };

  if (tx.status === "Cancelled") {
    return [agreed, { title: "The deal was cancelled", state: "stopped" }];
  }
  const ended: Partial<Record<Transaction["status"], Step>> = {
    Disputed: {
      title: "You reported a problem",
      note: "The money is frozen until it's settled.",
      state: "now",
    },
    Refunded: { title: "Your money was refunded", state: "done" },
    Resolved: {
      title: "The problem was settled",
      note: "The money was shared between you.",
      state: "done",
    },
  };
  const end = ended[tx.status];
  if (end) return [agreed, paid, ...(hasProof ? [shipped] : []), end];

  const at = { Pending: 1, Funded: 2, Protected: 2, "In transit": 3, Inspection: 3, Completed: 5 }[
    tx.status as "Pending" | "Funded" | "Protected" | "In transit" | "Inspection" | "Completed"
  ];
  const state = (i: number): StepState => (i < at ? "done" : i === at ? "now" : "next");
  return [
    agreed,
    at > 1 ? paid : { title: "You pay into the vault", state: state(1) },
    at > 2 ? shipped : { title: "The seller ships it", state: state(2) },
    { title: at > 3 ? "You received it" : "You get it and check it", state: state(3) },
    { title: at > 4 ? "The money went to the seller" : "The seller gets paid", state: state(4) },
  ];
}

function Timeline({ tx, proof }: { tx: Transaction; proof: Transaction }) {
  const steps = stepsFor(tx, proof);
  return (
    <ol>
      {steps.map((s, i) => (
        <li
          key={s.title}
          aria-current={s.state === "now" ? "step" : undefined}
          className="relative grid grid-cols-[1.25rem_1fr] gap-5 pb-8 last:pb-0"
        >
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute bottom-1 left-2.5 top-7 w-px bg-border" />
          )}
          <span className="grid h-6 w-5 place-items-center">
            {s.state === "done" && (
              <Check className="h-[18px] w-[18px] text-success" aria-label="Done" />
            )}
            {s.state === "now" && (
              <span className="h-3 w-3 rounded-full bg-foreground" aria-hidden />
            )}
            {s.state === "next" && (
              <span
                className="h-2.5 w-2.5 rounded-full border-2 border-foreground/25"
                aria-hidden
              />
            )}
            {s.state === "stopped" && <X className="h-[18px] w-[18px]" aria-hidden />}
          </span>
          <div className="min-w-0">
            <p
              className={
                "text-[15px] leading-6 " +
                (s.state === "now" || (i === steps.length - 1 && s.state !== "next")
                  ? "font-semibold"
                  : "text-muted-foreground")
              }
            >
              {s.title}
            </p>
            {s.note && (
              <div className="mt-0.5 break-words text-[14px] text-muted-foreground">{s.note}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Time left to check the item, kept current while the page is open. */
function useTimeLeft(endIso?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endIso) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [endIso]);
  if (!endIso) return null;
  const ms = new Date(endIso).getTime() - now;
  if (ms <= 0) return "Your checking time has ended and the seller is being paid.";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `You have ${h}h ${m}m left. After that, the seller is paid automatically.`;
}

/** The one box that says what to do now. */
function NextStep({ tx, total }: { tx: Transaction; total: number }) {
  const confirmDelivery = useConfirmDelivery();
  const cancel = useCancelTransaction();
  const { data: disputes = [] } = useDisputes();
  const dispute = disputes.find((d) => d.transactionId === tx.id && isOpenDispute(d));
  const timeLeft = useTimeLeft(tx.status === "Inspection" ? tx.inspectionEndsAt : undefined);
  const wide = goldPill + " w-full min-h-12";

  const view: { title: string; body: string; action?: ReactNode } = (() => {
    switch (tx.status) {
      case "Pending":
        return {
          title: "Pay to get started",
          body: `${tx.seller} can't touch the money until you've checked the item.`,
          action: (
            <Link to="/app/pay" search={{ tx: tx.id }} className={wide}>
              Pay {formatCurrency(total)} with M-Pesa
            </Link>
          ),
        };
      case "Funded":
      case "Protected":
        return {
          title: "Nothing to do for now",
          body: `Your money is safe in the vault. ${tx.seller} needs to ship the item next.`,
        };
      case "In transit":
        return {
          title: "Has it arrived?",
          body: "Tell us when you have it. That starts your time to check it, and the money stays in the vault.",
          action: (
            <button
              type="button"
              disabled={confirmDelivery.isPending}
              onClick={() =>
                report(
                  confirmDelivery.mutateAsync(tx.id),
                  "Marked as received. Now check the item.",
                )
              }
              className={wide}
            >
              {confirmDelivery.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              )}
              I received my item
            </button>
          ),
        };
      case "Inspection":
        return {
          title: "Check it, then approve",
          body: timeLeft ?? "Make sure it matches what you agreed before you approve.",
          action: <Approve tx={tx} className={wide} />,
        };
      case "Disputed":
        return {
          title: "The money is frozen",
          body: "Nobody gets paid until this is settled. Reply or add evidence in the dispute.",
          action: dispute ? (
            <Link to="/app/dispute/$id" params={{ id: dispute.id }} className={wide}>
              Open the dispute
            </Link>
          ) : (
            <Link to="/app/disputes" search={{ tx: tx.id }} className={wide}>
              Open the dispute
            </Link>
          ),
        };
      case "Completed":
        return {
          title: "All done",
          body: `The deal is complete and the money goes to ${tx.seller}.`,
        };
      case "Refunded":
        return { title: "Refunded", body: "This deal ended with your money going back to you." };
      case "Resolved":
        return { title: "Settled", body: "The money was shared between you and the seller." };
      case "Cancelled":
        return { title: "This deal was cancelled", body: "You can start a new one at any time." };
    }
  })();

  return (
    <section className="rounded-[16px] bg-surface-2 p-6">
      <h3 className="text-[18px] tracking-[-0.025em]">{view.title}</h3>
      <p className="mt-2 text-[15px] text-muted-foreground">{view.body}</p>
      {view.action && <div className="mt-6">{view.action}</div>}
      {isHeld(tx) && tx.status !== "Disputed" && (
        <Link
          to="/app/disputes"
          search={{ tx: tx.id }}
          className="mt-3 flex min-h-11 items-center justify-center text-[14px] font-semibold text-destructive underline underline-offset-4"
        >
          Report a problem
        </Link>
      )}
      {tx.status === "Pending" && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              disabled={cancel.isPending}
              className="mt-3 flex min-h-11 w-full items-center justify-center text-[14px] font-semibold underline underline-offset-4 disabled:opacity-60"
            >
              Cancel this deal
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this deal?</AlertDialogTitle>
              <AlertDialogDescription>
                You haven't paid anything. To buy "{tx.item}" later, you'll need to start a new
                deal.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => report(cancel.mutateAsync({ id: tx.id }), "Deal cancelled.")}
              >
                Yes, cancel
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </section>
  );
}

function Approve({ tx, className }: { tx: Transaction; className: string }) {
  const approve = useApproveTransaction();
  const [score, setScore] = useState(5);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" disabled={approve.isPending} className={className}>
          {approve.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Approve and pay the seller
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Release the payment?</AlertDialogTitle>
          <AlertDialogDescription>
            This sends {formatCurrency(tx.sellerReceives ?? tx.amount)} to {tx.seller}. Only approve
            once you have checked "{tx.item}" and it matches what you agreed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div
          className="flex items-center justify-center gap-1"
          role="radiogroup"
          aria-label="Rate the seller"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={score === n}
              onClick={() => setScore(n)}
              aria-label={`${n} stars`}
              className="grid h-11 w-11 place-items-center"
            >
              <Star
                className={
                  "h-7 w-7 " + (n <= score ? "fill-primary text-primary" : "text-muted-foreground")
                }
              />
            </button>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction
            onClick={() =>
              report(
                approve.mutateAsync({ id: tx.id, rating: { score } }),
                "Approved. The money is going to the seller.",
              )
            }
          >
            Yes, release the money
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function report(work: Promise<unknown>, ok: string) {
  work
    .then(() => toast.success(ok))
    .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong."));
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium tabular-nums">{children}</dd>
    </div>
  );
}

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy. Select the number and copy it yourself.");
    }
  };
  return (
    <span className="flex items-center gap-1">
      {id}
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy deal number"}
        className="-my-2 -mr-2 grid h-9 w-9 place-items-center rounded-full hover:bg-surface-2"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </span>
  );
}

/** "M-Pesa, +2547********": shows only the first 4 digits of the account phone. */
function mpesaLabel(phone?: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `254${digits.slice(1)}`;
  if (digits.length < 9) return "M-Pesa";
  return `M-Pesa, +${digits.slice(0, 4)}${"*".repeat(digits.length - 4)}`;
}

function receiptData(tx: Transaction, buyerName?: string): ReceiptData {
  // tx.date can be a raw ISO timestamp; show a readable Nairobi-time date instead.
  const date = /^\d{4}-\d{2}-\d{2}T/.test(tx.date) ? formatDateNairobi(tx.date, true) : tx.date;
  return {
    id: tx.id,
    kind: "payment",
    dateLabel: date,
    greetingName: buyerName,
    rows: [
      { label: "Item", value: tx.item },
      { label: "Seller", value: tx.seller },
      { label: "Item price", value: formatCurrency(tx.amount) },
      { label: "Your half of the fee", value: formatCurrency(tx.buyerFeeShare ?? 0) },
      { label: "Paid with", value: "M-Pesa" },
      ...(tx.mpesaReference ? [{ label: "M-Pesa receipt", value: tx.mpesaReference }] : []),
    ],
    totalLabel: "Total paid",
    totalValue: formatCurrency(tx.buyerPays ?? tx.amount),
    note: "This shows your payment into the ZUNO vault. It is not proof of delivery. The seller is paid after delivery is confirmed.",
  };
}
