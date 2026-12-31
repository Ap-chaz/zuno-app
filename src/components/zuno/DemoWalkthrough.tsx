import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ShieldCheck,
  Check,
  CheckCircle2,
  Clock,
  Smartphone,
  Truck,
  PackageCheck,
  Send,
  Wallet,
  Loader2,
} from "lucide-react";
import { currency } from "@/lib/zuno-data";
import { Lines, sandBox, wideGold, wideSoft } from "@/components/zuno/dash/ui";

/**
 * Passive, watch-only walkthrough of the REAL ZUNO deal process. Nothing here
 * calls the API or writes anything. Keep it in step with the real flow:
 *   1. Buyer sends a written request        (NewDealRequest)
 *   2. Seller confirms within 48 hours      (contracts)
 *   3. Seller sends the payment request     (transactions/create)
 *   4. Buyer pays by M-Pesa STK push        (payments)
 *   5. Seller ships, item is delivered
 *   6. 24-hour inspection window, buyer approves (or it auto-releases)
 *   7. Seller is paid by M-Pesa
 */

// Shared content width: narrow column on phones, wider on tablets,
// two columns (steps + process tracker) on desktop.
const WRAP = "mx-auto w-full max-w-md sm:max-w-xl lg:max-w-[884px]";

const AMOUNT = 191311;
const FEE_PERCENT = 2.5;

// Same rounding as the API's calculate_fees().
function quote(amount: number) {
  const totalFee = Math.floor((amount * FEE_PERCENT) / 100 + 0.5);
  const buyerShare = Math.ceil(totalFee / 2);
  const sellerShare = totalFee - buyerShare;
  return {
    totalFee,
    buyerShare,
    sellerShare,
    buyerPays: amount + buyerShare,
    sellerReceives: amount - sellerShare,
  };
}

const STAGES = [
  { label: "Buyer sends request", ms: 6500 },
  { label: "Seller confirms", ms: 6500 },
  { label: "Seller requests payment", ms: 5500 },
  { label: "Buyer pays by M-Pesa", ms: 8000 },
  { label: "Seller ships", ms: 6000 },
  { label: "Inspection window", ms: 6500 },
  { label: "Seller is paid", ms: 6500 },
] as const;

export function DemoWalkthrough({ onRestart }: { onRestart: () => void }) {
  const navigate = useNavigate();
  const [stage, setStage] = useState(0);
  const [beat, setBeat] = useState(0); // 0 = first half of a stage, 1 = second half
  const done = stage >= STAGES.length;
  const q = quote(AMOUNT);

  useEffect(() => {
    if (done) return;
    setBeat(0);
    const ms = STAGES[stage].ms;
    const t1 = setTimeout(() => setBeat(1), Math.round(ms * 0.45));
    const t2 = setTimeout(() => setStage((s) => s + 1), ms);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [stage, done]);

  const back = () => navigate({ to: "/app" });

  return (
    <div className="flex-1 overflow-y-auto pb-8">
      <header className="px-5 pb-2 pt-5 sm:px-8 lg:px-1 lg:pt-1">
        <div className={`${WRAP} flex items-center gap-3`}>
          <button
            onClick={back}
            aria-label="Back"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-muted-foreground">
              Demo · {done ? "Complete" : `Step ${stage + 1} of ${STAGES.length}`}
            </p>
            <h1 className="truncate text-[18px] leading-tight tracking-[-0.025em]">
              {done ? "Deal complete" : STAGES[stage].label}
            </h1>
          </div>
        </div>
      </header>

      <div className="px-5 pt-4 sm:px-8 lg:px-1">
        <div className={`${WRAP} flex h-1.5 overflow-hidden rounded-full bg-surface-2`}>
          <div
            className="h-full rounded-full bg-primary transition-all duration-700"
            style={{
              width: `${(Math.min(stage + (done ? 0 : 1), STAGES.length) / STAGES.length) * 100}%`,
            }}
          />
        </div>
      </div>

      <div className="px-5 pt-5 sm:px-8 lg:px-1">
        <div
          className={`${WRAP} grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6`}
        >
          <div className="min-w-0">
            <Banner text="This is a demo. Nothing is charged and no real deal is created." />

            {stage === 0 && <RequestCard q={q} />}

            {stage === 1 && (
              <StatusCard
                icon={
                  beat ? <Check className="h-5 w-5" /> : <Clock className="h-5 w-5 animate-pulse" />
                }
                title={beat ? "Seller confirmed in writing" : "Waiting for the seller"}
                body={
                  beat
                    ? "Gadget World agreed to your terms. Nothing has been paid yet."
                    : "The seller has 48 hours to confirm your terms in writing, or decline."
                }
                chip={beat ? "Terms agreed" : "Awaiting response"}
              />
            )}

            {stage === 2 && (
              <StatusCard
                icon={<Send className="h-5 w-5" />}
                title="Seller sent a payment request"
                body="You pay only now, and only after the seller agreed to your terms."
                chip={`You pay ${currency(q.buyerPays)}`}
              >
                <Breakdown q={q} />
              </StatusCard>
            )}

            {stage === 3 && (
              <StatusCard
                icon={
                  beat ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <Smartphone className="h-5 w-5 animate-pulse" />
                  )
                }
                title={beat ? "Paid. The money is in the vault" : "Check your phone"}
                body={
                  beat
                    ? "The seller cannot touch the money until you approve the delivery."
                    : `An M-Pesa prompt for ${currency(q.buyerPays)} is on your phone. Enter your PIN to pay.`
                }
                chip={beat ? "In the vault" : "M-Pesa"}
              />
            )}

            {stage === 4 && (
              <StatusCard
                icon={beat ? <PackageCheck className="h-5 w-5" /> : <Truck className="h-5 w-5" />}
                title={beat ? "Delivered" : "Seller is shipping your item"}
                body={
                  beat
                    ? "Your item arrived. Your inspection window has started."
                    : "The seller ships using the delivery method you agreed on."
                }
                chip={beat ? "Delivered" : "In transit"}
              />
            )}

            {stage === 5 && (
              <StatusCard
                icon={beat ? <Check className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
                title={beat ? "You approved the item" : "24 hours to inspect"}
                body={
                  beat
                    ? "Happy with it? Approve and the seller is paid right away."
                    : "Check the item against what was agreed. Approve it, or open a dispute. If you do nothing, the money is released when the window ends."
                }
                chip={beat ? "Approved" : "Inspection window"}
              />
            )}

            {stage === 6 && (
              <StatusCard
                icon={
                  beat ? (
                    <Wallet className="h-5 w-5" />
                  ) : (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  )
                }
                title={beat ? "Seller paid by M-Pesa" : "Paying the seller"}
                body={
                  beat
                    ? `${currency(q.sellerReceives)} sent to the seller's M-Pesa. Deal complete.`
                    : "ZUNO sends the money from the vault to the seller's M-Pesa."
                }
                chip={beat ? "Released" : "Releasing"}
              />
            )}

            {done && (
              <div className="rounded-[16px] bg-surface-2 p-6">
                <CheckCircle2 className="h-8 w-8" />
                <h2 className="mt-4 text-[18px] tracking-[-0.025em]">
                  That is how a ZUNO deal works
                </h2>
                <p className="mt-1 text-[15px] text-muted-foreground">
                  The seller confirmed your terms, your money stayed in the vault until you were
                  happy, and the seller was paid.
                </p>
              </div>
            )}
          </div>

          <Tracker stage={stage} />

          {done && (
            <div className="grid gap-3 sm:grid-cols-2 lg:col-start-1 lg:row-start-2">
              <Link to="/app/new-escrow" className={wideGold + " sm:col-span-2"}>
                Start a real deal
              </Link>
              <button onClick={onRestart} className={wideSoft}>
                Watch again
              </button>
              <Link to="/app" className={wideSoft}>
                Back to home
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- pieces ---------------- */

function Banner({ text }: { text: string }) {
  return <p className="mb-4 text-[14px] text-muted-foreground">{text}</p>;
}

function RequestCard({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <div className={sandBox + " animate-in fade-in slide-in-from-bottom-2 duration-300"}>
      <h2 className="text-[18px] tracking-[-0.025em]">Your request to the seller</h2>
      <div className="mt-3">
        <Lines
          rows={[
            ["Seller", "Gadget World"],
            ["Item", "iPhone 17 Pro Max, 256GB"],
            ["You expect", "Brand new and sealed, with box, charger and receipt"],
            ["Delivery", "Seller delivers"],
          ]}
        />
      </div>
      <Breakdown q={q} />
      <p className="mt-4 text-[14px] text-muted-foreground">
        The seller must agree in writing before you pay. If there's a dispute, this is what we
        check.
      </p>
    </div>
  );
}

function Breakdown({ q }: { q: ReturnType<typeof quote> }) {
  return (
    <div className="mt-3 border-t border-foreground/15 pt-3">
      <Lines
        rows={[
          ["Item price", currency(AMOUNT)],
          [`Your half of the ${FEE_PERCENT}% fee`, currency(q.buyerShare)],
        ]}
        total={["You pay", currency(q.buyerPays)]}
      />
    </div>
  );
}

function StatusCard({
  icon,
  title,
  body,
  chip,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  chip: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={sandBox + " animate-in fade-in slide-in-from-bottom-2 duration-300"}>
      <div className="flex items-center justify-between gap-4">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-primary text-gold-foreground">
          {icon}
        </div>
        <span className="rounded-full bg-background px-3 py-1.5 text-[13px] font-semibold">
          {chip}
        </span>
      </div>
      <h2 className="mt-6 text-[18px] leading-tight tracking-[-0.025em]">{title}</h2>
      <p className="mt-2 max-w-md text-[15px] text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}

function Tracker({ stage }: { stage: number }) {
  return (
    <div className="px-1 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <h2 className="text-[16px]">The whole deal</h2>
      <ol className="mt-4 space-y-3.5">
        {STAGES.map((s, i) => {
          const finished = i < stage;
          const current = i === stage;
          return (
            <li
              key={s.label}
              aria-current={current ? "step" : undefined}
              className="flex items-center gap-3 text-[15px]"
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center">
                {finished ? (
                  <Check className="h-[18px] w-[18px] text-success" aria-label="Done" />
                ) : (
                  <span
                    className={
                      current
                        ? "h-3 w-3 rounded-full bg-foreground"
                        : "h-2.5 w-2.5 rounded-full border-2 border-foreground/25"
                    }
                    aria-hidden
                  />
                )}
              </span>
              <span className={current ? "font-semibold" : "text-muted-foreground"}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
