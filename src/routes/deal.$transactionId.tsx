import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { GuestPage, panel, SellerName } from "@/components/zuno/checkout/GuestPage";
import { Field, inputClass, Lines, wideGold, wideRed, wideSoft } from "@/components/zuno/dash/ui";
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
import { errorMessage } from "@/lib/api/client";
import { formatDateNairobi } from "@/lib/api/mappers";
import { checkoutService, type GuestDeal } from "@/services/checkout.service";
import { formatCurrency } from "@/services/transactions.service";

/** Where a shopper without an account follows their order. The link in their email is the key. */
export const Route = createFileRoute("/deal/$transactionId")({
  head: () => ({
    meta: [
      { title: "Your order — ZUNO" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { sig?: string } =>
    s.sig ? { sig: String(s.sig) } : {},
  component: Order,
});

const PROBLEMS = [
  ["ITEM_NOT_RECEIVED", "It never arrived"],
  ["ITEM_NOT_AS_DESCRIBED", "It's not what was described"],
  ["ITEM_DAMAGED", "It's damaged"],
  ["WRONG_ITEM", "It's the wrong item"],
  ["OTHER", "Something else"],
] as const;

function Order() {
  const { transactionId: id } = Route.useParams();
  const sig = Route.useSearch().sig ?? "";
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["guest-deal", id, sig],
    queryFn: () => checkoutService.deal(id, sig),
    refetchInterval: 30_000,
    retry: 1,
  });
  if (isLoading) {
    return (
      <GuestPage title="Your order">
        <CardSkeleton className="h-64" />
      </GuestPage>
    );
  }
  if (!data) {
    return (
      <GuestPage title="Your order">
        <ErrorState
          title="We couldn't open this order"
          description={errorMessage(error)}
          onRetry={() => refetch()}
        />
      </GuestPage>
    );
  }
  return (
    <GuestPage title="Your order" test={data.is_test}>
      <section className={panel}>
        <h2 className="break-words text-[16px] font-semibold leading-snug">{data.item_name}</h2>
        <div className="mt-2">
          <Lines
            rows={[
              ["Seller", <SellerName key="s" seller={data.seller} />],
              ["Item price", formatCurrency(data.amount)],
              ["Your half of the fee", formatCurrency(data.buyer_fee_share)],
              ["Deal number", data.id],
            ]}
            total={["You paid", formatCurrency(data.buyer_pays)]}
          />
        </div>
      </section>
      <Next deal={data} sig={sig} />
      <Steps deal={data} />
    </GuestPage>
  );
}

function ending(d: GuestDeal): string {
  if (d.status === "COMPLETED") return `Finished. The money went to ${d.seller.name}.`;
  if (d.status === "REFUNDED") return "Refunded. The money goes back to your M-Pesa number.";
  if (d.status === "DISPUTED")
    return "We're looking into it and your money is frozen. Reply to our email with photos or anything else that helps.";
  const back = d.dispute?.buyer_gets;
  return back
    ? `Settled. ${formatCurrency(back)} goes back to your M-Pesa number.`
    : "This order has been settled.";
}

function Next({ deal: d, sig }: { deal: GuestDeal; sig: string }) {
  const [reporting, setReporting] = useState(false);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["guest-deal", d.id] });
  const act = useMutation({
    mutationFn: (what: "confirm" | "approve") => checkoutService[what](d.id, sig),
    onSuccess: (_, what) =>
      toast.success(what === "approve" ? "Money released. Thank you!" : "Good. Now check your order."),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: refresh,
  });

  const say = (text: ReactNode) => <p className="text-[15px] leading-snug">{text}</p>;
  if (!["FUNDED", "IN_TRANSIT", "DELIVERED", "INSPECTION"].includes(d.status)) {
    return <section className="mt-6">{say(ending(d))}</section>;
  }
  return (
    <section className="mt-6 space-y-3">
      {d.status === "FUNDED" && say(`We're holding your money. ${d.seller.name} is getting your order ready.`)}
      {d.status === "IN_TRANSIT" && (
        <>
          {say("Your order is on its way. Tell us when you have it, then take your time to check it.")}
          <button
            type="button"
            disabled={act.isPending}
            onClick={() => act.mutate("confirm")}
            className={wideGold}
          >
            {act.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}I have my order
          </button>
        </>
      )}
      {d.status === "INSPECTION" && (
        <>
          {say(
            <>
              Is everything right? Release the money, or report a problem
              {d.inspection_ends_at && ` before ${formatDateNairobi(d.inspection_ends_at, true)}`}. After
              that {d.seller.name} is paid.
            </>,
          )}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button type="button" disabled={act.isPending} className={wideGold}>
                {act.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Release the money
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Pay {d.seller.name} now?</AlertDialogTitle>
                <AlertDialogDescription>
                  Do this only if you have your order and it's right. It can't be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Not yet</AlertDialogCancel>
                <AlertDialogAction onClick={() => act.mutate("approve")}>
                  Release the money
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
      {reporting ? (
        <Report deal={d} sig={sig} onDone={refresh} onCancel={() => setReporting(false)} />
      ) : (
        <button type="button" onClick={() => setReporting(true)} className={wideSoft}>
          Report a problem
        </button>
      )}
    </section>
  );
}

function Report({
  deal: d,
  sig,
  onDone,
  onCancel,
}: {
  deal: GuestDeal;
  sig: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [category, setCategory] = useState<string>(PROBLEMS[0][0]);
  const [text, setText] = useState("");
  const send = useMutation({
    mutationFn: () => checkoutService.dispute(d.id, sig, category, text),
    onSuccess: () => toast.success("Your money is frozen. We'll look into it and email you."),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: onDone,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!send.isPending) send.mutate();
  };
  return (
    <form onSubmit={submit} className={panel + " space-y-4"}>
      <Field label="What went wrong?">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={inputClass}
        >
          {PROBLEMS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tell us more" hint="At least 30 characters.">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          required
          minLength={30}
          maxLength={5000}
          rows={4}
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={send.isPending || text.trim().length < 30} className={wideRed}>
        {send.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Freeze my money and report
      </button>
      <button type="button" onClick={onCancel} className={wideSoft}>
        Cancel
      </button>
    </form>
  );
}

function Steps({ deal: d }: { deal: GuestDeal }) {
  const steps: [string, string | null, ReactNode?][] = [
    ["You paid", d.funded_at],
    [
      "Sent",
      d.shipped_at,
      d.shipped_at && (
        <>
          {[d.courier_name, d.tracking_number].filter(Boolean).join(", ")}
          {d.shipping_receipt_url && (
            <a
              href={d.shipping_receipt_url}
              target="_blank"
              rel="noopener noreferrer"
              className="block font-medium text-foreground underline underline-offset-4"
            >
              See the receipt photo
            </a>
          )}
        </>
      ),
    ],
    ["You got it", d.delivered_at],
    ["Finished", d.completed_at],
  ];
  return (
    <ol className={panel + " mt-6 space-y-4"} aria-label="What has happened">
      {steps.map(([label, at, note]) => (
        <li key={label} className="flex items-start gap-3 text-[14px]">
          <span
            className={
              "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full " +
              (at ? "bg-primary text-gold-foreground" : "border border-border")
            }
          >
            {at && <Check className="h-3 w-3" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={at ? "font-medium" : "text-muted-foreground"}>{label}</span>
            {note && <span className="block break-words text-muted-foreground">{note}</span>}
          </span>
          {at && (
            <span className="shrink-0 text-[13px] text-muted-foreground">{formatDateNairobi(at)}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
