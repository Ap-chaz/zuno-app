import { useState } from "react";
import { Check } from "lucide-react";
import { calculateFlatFee } from "@/lib/fees";
import { kes } from "@/components/site/page/kes";

/* The example deal used across the public pages. Every stage matches a real
   state in the app: request, agreed, funded, in transit, inspection, completed. */

const PRICE = 12000;
const FEE = calculateFlatFee(PRICE);

type Place = "buyer" | "vault" | "seller";

export type Stage = {
  tab: string;
  title: string;
  body: string;
  status: string;
  money: Place;
  rows: [string, string][];
};

export const STAGES: Stage[] = [
  {
    tab: "Request",
    title: "The buyer writes the deal down",
    body: "What they're buying, the condition they expect and the price you agreed in chat. The seller has 48 hours to answer.",
    status: "Waiting for seller",
    money: "buyer",
    rows: [
      ["Expected", "Brown, worn twice, with box"],
      ["Seller has", "48 hours to answer"],
    ],
  },
  {
    tab: "Agree",
    title: "The seller says yes, in writing",
    body: "Nobody pays until the seller has accepted those exact terms. If they decline, the deal ends there.",
    status: "Agreed",
    money: "buyer",
    rows: [
      ["Terms", "Accepted by the seller"],
      ["Buyer will pay", kes(FEE.buyerDeposit)],
    ],
  },
  {
    tab: "Pay",
    title: "The buyer pays into the vault",
    body: "They approve an M-Pesa prompt on their phone. The seller sees that the money is really there, but can't touch it.",
    status: "In the vault",
    money: "vault",
    rows: [
      ["Paid by", "M-Pesa"],
      ["Held by ZUNO", kes(FEE.buyerDeposit)],
    ],
  },
  {
    tab: "Ship",
    title: "The seller sends the item",
    body: "To mark it as shipped, they must add a tracking number or a photo of the courier receipt. The buyer is told straight away.",
    status: "On the way",
    money: "vault",
    rows: [
      ["Marked as shipped", "By the seller"],
      ["Proof", "Tracking number added"],
    ],
  },
  {
    tab: "Check",
    title: "The buyer looks before anyone is paid",
    body: "Once they mark it as received, they have 24 hours by default to approve it or report a problem. A report freezes the money.",
    status: "Being checked",
    money: "vault",
    rows: [
      ["Received", "Yes"],
      ["Time to check", "24 hours"],
    ],
  },
  {
    tab: "Paid",
    title: "The money goes to the seller",
    body: "It's released when the buyer approves, or when the checking time ends with no problem reported.",
    status: "Complete",
    money: "seller",
    rows: [
      ["Buyer", "Approved"],
      ["Seller receives", kes(FEE.sellerPayout)],
    ],
  },
];

const PLACES: { id: Place; label: string }[] = [
  { id: "buyer", label: "Buyer" },
  { id: "vault", label: "Vault" },
  { id: "seller", label: "Seller" },
];

/** Where the money is right now: one gold coin on a three-stop line. */
function MoneyLine({ at }: { at: Place }) {
  const i = PLACES.findIndex((p) => p.id === at);
  return (
    <div className="mt-6">
      <p className="sr-only">The money is with the {at}.</p>
      <div aria-hidden className="relative mx-3 h-6">
        <span className="absolute inset-x-0 top-1/2 h-px bg-foreground/25" />
        {PLACES.map((p, k) => (
          <span
            key={p.id}
            className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/35"
            style={{ left: `${k * 50}%` }}
          />
        ))}
        <span
          className="ease-emphasis absolute top-0 h-6 w-6 -translate-x-1/2 rounded-full border-[3px] border-background bg-primary transition-[left] duration-700 motion-reduce:transition-none"
          style={{ left: `${i * 50}%` }}
        />
      </div>
      <div aria-hidden className="mt-2 grid grid-cols-3 text-[14px]">
        {PLACES.map((p, k) => (
          <span
            key={p.id}
            className={
              (k === 1 ? "text-center " : k === 2 ? "text-right " : "") +
              (k === i ? "font-semibold" : "text-muted-foreground")
            }
          >
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DealCard({ stage, className = "" }: { stage: number; className?: string }) {
  const s = STAGES[stage];
  return (
    <div className={"rounded-[14px] bg-background p-5 text-foreground sm:p-6 " + className}>
      <p className="text-[15px] text-muted-foreground">Leather boots, size 42</p>
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-[26px] font-semibold tabular-nums tracking-[-0.03em]">{kes(PRICE)}</p>
        <span className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-[14px] font-medium">
          {s.status}
        </span>
      </div>
      <MoneyLine at={s.money} />
      <dl className="mt-5 text-[15px]">
        {s.rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-5 border-t border-border py-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-border pt-3 text-[13px] text-muted-foreground">Example deal</p>
    </div>
  );
}

/** Six real stages of a deal the visitor can step through. */
export function DealDemo() {
  const [at, setAt] = useState(0);
  const s = STAGES[at];
  const last = at === STAGES.length - 1;
  return (
    <div className="grid overflow-hidden rounded-[16px] bg-surface-2 lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col p-6 sm:p-10 lg:p-14">
        <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3">
          {STAGES.map((x, i) => (
            <li key={x.tab}>
              <button
                type="button"
                aria-current={i === at ? "step" : undefined}
                onClick={() => setAt(i)}
                className={
                  "flex h-11 w-full items-center justify-center gap-1.5 rounded-full border text-[15px] transition-colors " +
                  (i === at
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background hover:border-foreground")
                }
              >
                {i < at && <Check aria-hidden className="h-4 w-4" />}
                {x.tab}
              </button>
            </li>
          ))}
        </ol>
        <div aria-live="polite" className="mt-10 min-h-[232px] sm:min-h-[180px] lg:min-h-[250px]">
          <h3 className="b-h3 max-w-[18ch]">{s.title}</h3>
          <p className="mt-4 max-w-[46ch] text-muted-foreground">{s.body}</p>
        </div>
        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={() => setAt(last ? 0 : at + 1)}
            className="inline-flex h-[52px] items-center rounded-full bg-primary px-7 font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90"
          >
            {last ? "Start again" : "Next step"}
          </button>
        </div>
      </div>
      <div className="grid place-items-center bg-foreground/[0.05] px-4 py-10 sm:p-14">
        <DealCard stage={at} className="w-full max-w-[400px]" />
      </div>
    </div>
  );
}

/** A short chat, the place every deal starts. */
export function Chat({ lines }: { lines: { me?: boolean; text: string }[] }) {
  return (
    <div className="grid place-items-center rounded-[16px] bg-surface-2 px-4 py-12 sm:min-h-[400px] sm:p-14">
      <ul className="flex w-full max-w-[420px] flex-col gap-3">
        {lines.map((l) => (
          <li
            key={l.text}
            className={
              "w-fit max-w-[84%] rounded-[20px] px-4 py-3 text-[16px] leading-snug sm:text-[17px] " +
              (l.me
                ? "self-end rounded-br-[5px] bg-primary text-[var(--room-navy)]"
                : "self-start rounded-bl-[5px] bg-background text-foreground")
            }
          >
            {l.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
