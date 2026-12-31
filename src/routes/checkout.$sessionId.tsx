import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, Lock, TriangleAlert } from "lucide-react";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { GuestPage, panel, SellerName } from "@/components/zuno/checkout/GuestPage";
import { Circle, Field, inputClass, Lines, Notice, wideGold, wideSoft } from "@/components/zuno/dash/ui";
import { errorMessage } from "@/lib/api/client";
import {
  checkoutService,
  type CheckoutSession,
  type PayState,
} from "@/services/checkout.service";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/checkout/$sessionId")({
  head: () => ({
    meta: [{ title: "Pay safely with ZUNO" }, { name: "robots", content: "noindex" }],
  }),
  validateSearch: (s: Record<string, unknown>): { embed?: 1 } =>
    String(s.embed) === "1" ? { embed: 1 } : {},
  component: Checkout,
});

const POLL_MS = 4000;
const GIVE_UP_MS = 120_000;

/** Tell the store's page. Nothing private goes in here: any website may have opened this window. */
function tellStore(event: "complete" | "close", s?: PayState) {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(
    {
      source: "zuno-checkout",
      event,
      sessionId: s?.session_id,
      transactionId: s?.transaction_id,
      ref: s?.api_ref,
      mode: s?.mode,
    },
    "*",
  );
}

/** The store's address, with what its page needs to look the order up. */
function returnUrl(s: CheckoutSession, state: PayState) {
  if (!s.redirect_url) return null;
  if (state.status !== "PAID") return s.redirect_url;
  const url = new URL(s.redirect_url);
  url.searchParams.set("zuno_session", state.session_id);
  if (state.transaction_id) url.searchParams.set("zuno_transaction", state.transaction_id);
  return url.toString();
}

function Checkout() {
  const { sessionId } = Route.useParams();
  const embed = Route.useSearch().embed === 1;
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["checkout", sessionId],
    queryFn: () => checkoutService.get(sessionId),
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const onClose = embed ? () => tellStore("close") : undefined;

  if (isLoading) {
    return (
      <GuestPage title="Pay safely" onClose={onClose}>
        <CardSkeleton className="h-64" />
      </GuestPage>
    );
  }
  if (error || !data) {
    return (
      <GuestPage title="Pay safely" onClose={onClose}>
        <ErrorState
          title="This checkout didn't open"
          description={errorMessage(error, "Go back to the store and start again.")}
          onRetry={() => refetch()}
        />
      </GuestPage>
    );
  }
  return <Pay session={data} embed={embed} onClose={onClose} />;
}

function Pay({
  session: s,
  embed,
  onClose,
}: {
  session: CheckoutSession;
  embed: boolean;
  onClose?: () => void;
}) {
  const [state, setState] = useState<PayState>(s);
  const [name, setName] = useState(s.buyer?.name ?? "");
  const [phone, setPhone] = useState(s.buyer?.phone ?? "");
  const [email, setEmail] = useState(s.buyer?.email ?? "");
  const [sending, setSending] = useState(false);
  const [waitingSince, setWaitingSince] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [payPage, setPayPage] = useState<string | null>(null);
  const busyRef = useRef(false);

  const paid = state.status === "PAID";
  const waiting = waitingSince !== null;
  const test = s.mode === "test";

  const take = useCallback((next: PayState) => setState((old) => ({ ...old, ...next })), []);

  useEffect(() => {
    if (paid) tellStore("complete", state);
    // Once, when the payment lands
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid]);

  // Keep asking while a payment may be on its way, also after the page was reloaded
  const started = !!state.transaction_id && state.status === "OPEN";
  useEffect(() => {
    if (!started || test) return;
    let asking = false;
    const timer = setInterval(async () => {
      if (asking) return;
      asking = true;
      try {
        const next = await checkoutService.status(s.session_id);
        take(next);
        if (next.status === "PAID") {
          setWaitingSince(null);
          setProblem(null);
        } else if (waitingSince !== null) {
          if (next.last_failure) {
            setWaitingSince(null);
            setProblem(`${next.last_failure.replace(/[.\s]+$/, "")}. Check the number and try again.`);
          } else if (Date.now() - waitingSince > GIVE_UP_MS) {
            setWaitingSince(null);
            setProblem(
              "M-Pesa hasn't confirmed yet. If you entered your PIN, stay here and it will show soon. If not, try again.",
            );
          }
        }
      } catch {
        /* a dropped connection is fine, the next try will tell */
      } finally {
        asking = false;
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [started, test, waitingSince, s.session_id, take]);

  const pay = async (e: FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setSending(true);
    setProblem(null);
    try {
      const res = await checkoutService.pay(s.session_id, { name, phone, email });
      take(res);
      setPayPage(res.authorization_url ?? null);
      if (res.status !== "PAID") setWaitingSince(Date.now());
    } catch (err) {
      setProblem(errorMessage(err, "The payment couldn't start. Try again."));
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  };

  const back = embed ? null : returnUrl(s, state);
  const total = formatCurrency(s.fee_breakdown.buyer_pays);

  if (paid) {
    return (
      <GuestPage title="Payment received" back={back} onClose={onClose} test={test}>
        <div className={panel}>
          <Circle icon={Check} tone="gold" />
          <p className="mt-4 text-[26px] font-semibold leading-tight tabular-nums tracking-[-0.03em]">
            {total}
          </p>
          <p className="mt-2 text-[15px] text-muted-foreground">
            ZUNO is holding your money. {s.seller.name} is paid only after you get your order and
            say it's right.
          </p>
          <div className="mt-4 border-t border-border pt-2">
            <Lines
              rows={[
                ["Order", s.item_name],
                ["Seller", <SellerName key="s" seller={s.seller} />],
                ...(state.transaction_id
                  ? ([["Deal number", state.transaction_id]] as [string, string][])
                  : []),
              ]}
            />
          </div>
        </div>
        <p className="mt-5 text-[14px] text-muted-foreground">
          {test
            ? state.test_deal_url
              ? "In a real order the buyer now gets an email with a private link. Here is the test one:"
              : "In a real order the buyer now gets an email with a private link, to follow the order, release the money or report a problem."
            : "We've emailed you a private link. Use it to follow your order, release the money or report a problem. Don't share it, not even with the seller."}
        </p>
        <div className="mt-4 space-y-3">
          {test && state.test_deal_url && (
            <a href={state.test_deal_url} target="_blank" rel="noopener" className={wideSoft}>
              Open the buyer's order page
            </a>
          )}
          {embed ? (
            <button type="button" onClick={onClose} className={wideGold}>
              Done
            </button>
          ) : (
            back && (
              <a href={back} className={wideGold}>
                Back to {s.seller.name}
              </a>
            )
          )}
        </div>
      </GuestPage>
    );
  }

  if (state.status === "EXPIRED" || state.deal_status === "CANCELLED") {
    return (
      <GuestPage title="This checkout has ended" back={back} onClose={onClose}>
        <p className="text-[15px] text-muted-foreground">
          Go back to the store and start again. You have not been charged.
        </p>
      </GuestPage>
    );
  }

  const busy = sending || waiting;
  return (
    <GuestPage title="Pay safely with M-Pesa" back={back} onClose={onClose} test={test}>
      <section className={panel} aria-label="Your order">
        <h2 className="break-words text-[16px] font-semibold leading-snug">{s.item_name}</h2>
        {s.item_description && (
          <p className="mt-1 line-clamp-3 text-[14px] text-muted-foreground">
            {s.item_description}
          </p>
        )}
        <div className="mt-2">
          <Lines
            rows={[
              ["Seller", <SellerName key="s" seller={s.seller} />],
              ["Item price", formatCurrency(s.fee_breakdown.item_price)],
              ["Your half of the fee", formatCurrency(s.fee_breakdown.buyer_fee_share)],
            ]}
            total={["You pay", total]}
          />
        </div>
      </section>

      <form onSubmit={pay} className="mt-6 space-y-4">
        <Field label="Your name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
            minLength={2}
            maxLength={150}
            disabled={busy}
            className={inputClass}
          />
        </Field>
        <Field label="M-Pesa number" hint="We'll send the PIN request to this phone.">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="07XX XXX XXX"
            required
            disabled={busy}
            className={inputClass}
          />
        </Field>
        <Field label="Email" hint="Check it's right. We send your private order link here.">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="email"
            required
            disabled={busy}
            className={inputClass}
          />
        </Field>
        {problem && (
          <div role="alert">
            <Notice icon={TriangleAlert} tone="red">
              {problem}
            </Notice>
          </div>
        )}
        <button type="submit" disabled={busy} className={wideGold}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Lock className="h-4 w-4" aria-hidden />
          )}
          {sending
            ? "Sending to your phone…"
            : waiting
              ? "Enter your PIN on your phone…"
              : `Pay ${total}`}
        </button>
        {waiting && (
          <p role="status" className="text-center text-[14px] text-muted-foreground">
            Waiting for M-Pesa. Stay on this page.
          </p>
        )}
        {payPage && !test && (
          <a href={payPage} target="_blank" rel="noopener noreferrer" className={wideSoft}>
            Pay on the payment page instead
          </a>
        )}
        <p className="text-[13px] leading-snug text-muted-foreground">
          ZUNO holds your money until you get your order. By paying you agree to our{" "}
          <a href="/terms" target="_blank" className="underline underline-offset-4">
            terms
          </a>
          .
        </p>
      </form>
    </GuestPage>
  );
}
