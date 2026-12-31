import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Lock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import {
  Circle,
  Field,
  Heading,
  inputClass,
  Lines,
  Notice,
  Page,
  sandBox,
  wideGold,
  wideSoft,
} from "@/components/zuno/dash/ui";
import { KycGate } from "@/components/zuno/KycGate";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { useAuth } from "@/hooks/useAuth";
import { useTransaction } from "@/hooks/queries/useTransactions";
import { formatCurrency, transactionsService } from "@/services/transactions.service";

type PaySearch = { tx?: string };

export const Route = createFileRoute("/app/pay")({
  head: () => ({ meta: [{ title: "Pay — ZUNO" }] }),
  validateSearch: (s: Record<string, unknown>): PaySearch => ({
    tx: typeof s.tx === "string" ? s.tx : undefined,
  }),
  component: () => (
    <KycGate fallback="/app">
      <PayPage />
    </KycGate>
  ),
});

const POLL_MS = 4000;
const GIVE_UP_MS = 120_000;

type Phase = "form" | "waiting" | "paid" | "failed";

function PayPage() {
  const { tx: txId } = Route.useSearch();
  const { data: tx, isLoading, isError, refetch } = useTransaction(txId);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [phone, setPhone] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const sending = useRef(false);
  const [sendingUi, setSendingUi] = useState(false);

  useEffect(() => {
    if (user?.phone && !phone) setPhone(user.phone);
  }, [user, phone]);
  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  if (!txId) {
    return (
      <Page title="Pay" back="/app">
        <ErrorState title="Nothing to pay" description="Open a deal that needs paying first." />
      </Page>
    );
  }
  if (isLoading) {
    return (
      <Page title="Pay" back="/app">
        <CardSkeleton className="h-48" />
      </Page>
    );
  }
  if (isError || !tx) {
    return (
      <Page title="Pay" back="/app">
        <ErrorState
          title="Deal not found"
          description="We couldn't load this deal."
          onRetry={() => refetch()}
        />
      </Page>
    );
  }

  const total = tx.buyerPays ?? tx.amount;
  const alreadyPaid = tx.status !== "Pending";

  const startPolling = () => {
    const started = Date.now();
    let asking = false; // a slow answer must not pile up more questions behind it
    if (timer.current) clearInterval(timer.current);
    setPhase("waiting");
    timer.current = setInterval(async () => {
      if (asking) return;
      asking = true;
      try {
        const s = await transactionsService.paymentStatus(tx.id);
        if (s.funded) {
          if (timer.current) clearInterval(timer.current);
          setPhase("paid");
          setMessage(s.mpesaReference ?? null);
          return;
        }
        if (s.lastFailure) {
          if (timer.current) clearInterval(timer.current);
          setPhase("failed");
          setMessage(`${s.lastFailure.replace(/[.\s]+$/, "")}. Check the number and try again.`);
          return;
        }
      } catch {
        /* keep polling; transient network errors are fine */
      } finally {
        asking = false;
      }
      if (Date.now() - started > GIVE_UP_MS) {
        if (timer.current) clearInterval(timer.current);
        setPhase("failed");
        setMessage(
          "We didn't get a payment confirmation. If M-Pesa took your money, it will appear here shortly; otherwise try again.",
        );
      }
    }, POLL_MS);
  };

  const handlePay = async () => {
    if (sending.current) return; // a second tap while the first is still being sent
    sending.current = true;
    setSendingUi(true);
    setMessage(null);
    try {
      const res = await transactionsService.pay(tx.id, phone);
      if (res?.authorization_url) {
        setAuthUrl(res.authorization_url);
      }
      toast.info(res?.instruction || "Check your phone and enter your M-Pesa PIN.");
      startPolling();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Payment couldn't be started. Please try again.",
      );
    } finally {
      sending.current = false;
      setSendingUi(false);
    }
  };

  if (phase === "paid" || alreadyPaid) {
    return (
      <Page title={phase === "paid" ? "Payment received" : "Already paid"} back="/app">
        <div className={sandBox + " max-w-[560px]"}>
          <Circle icon={Check} tone="gold" />
          <p className="mt-5 text-[26px] font-semibold leading-tight tabular-nums tracking-[-0.03em]">
            {formatCurrency(total)}
          </p>
          <p className="mt-2 text-[15px] text-muted-foreground">
            {phase === "paid"
              ? "Your money is in the vault until you approve the item."
              : "This deal doesn't need another payment."}
          </p>
          {message && (
            <p className="mt-2 text-[14px] text-muted-foreground">M-Pesa receipt {message}</p>
          )}
          <button
            type="button"
            onClick={() => navigate({ to: "/app/tracking/$id", params: { id: tx.id } })}
            className={wideGold + " mt-6"}
          >
            See the deal
          </button>
        </div>
      </Page>
    );
  }

  const busy = sendingUi || phase === "waiting";
  return (
    <Page title="Pay into the vault" back="/app">
      <div className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <section className={sandBox + " lg:order-last"}>
          <h2 className="text-[18px] tracking-[-0.025em]">{tx.item}</h2>
          <div className="mt-3">
            <Lines
              rows={[
                ["Seller", tx.seller],
                ["Item price", formatCurrency(tx.amount)],
                ["Your half of the fee", formatCurrency(tx.buyerFeeShare ?? total - tx.amount)],
              ]}
              total={["You pay", formatCurrency(total)]}
            />
          </div>
        </section>
        <section>
          <Heading first>Pay with M-Pesa</Heading>
          <div className="mt-4 space-y-4">
            <Field label="M-Pesa number" hint="We'll send the PIN request to this phone.">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="07XX XXX XXX"
                disabled={phase === "waiting"}
                className={inputClass}
              />
            </Field>
            {phase === "failed" && message && (
              <div role="alert">
                <Notice icon={TriangleAlert} tone="red">
                  {message}
                </Notice>
              </div>
            )}
            <button
              type="button"
              onClick={handlePay}
              disabled={busy || !phone.trim()}
              className={wideGold}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Lock className="h-4 w-4" aria-hidden />
              )}
              {sendingUi
                ? "Sending to your phone…"
                : phase === "waiting"
                  ? "Enter your PIN on your phone…"
                  : `Pay ${formatCurrency(total)}`}
            </button>
            {busy && (
              <p role="status" className="text-center text-[14px] text-muted-foreground">
                {sendingUi
                  ? "This can take up to 30 seconds. Please don't tap again."
                  : "Waiting for M-Pesa. Stay on this page."}
              </p>
            )}
            {authUrl && (
              <a href={authUrl} target="_blank" rel="noopener noreferrer" className={wideSoft}>
                Pay on the payment page instead
              </a>
            )}
            <Notice icon={TriangleAlert}>
              If a seller asks you to send money to them directly, stop. That's a scam.
            </Notice>
          </div>
        </section>
      </div>
    </Page>
  );
}
