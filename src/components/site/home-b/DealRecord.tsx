import { kes } from "@/components/site/page/kes";
import { calculateFlatFee, FEE_PERCENT } from "@/lib/fees";
import { useId, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import texture from "@/assets/for-sellers-slide-2.jpg";

const DEAL = calculateFlatFee(12000);

const VIEWS = [
  {
    title: "Progress",
    body: "Both sides see the same timeline, so nobody has to ask whether it was sent.",
  },
  {
    title: "Fees",
    body: `The ${FEE_PERCENT}% fee is shown before anyone pays, and split equally between you.`,
  },
  {
    title: "Disputes",
    body: "If something is wrong, the money stays put while a person reviews the evidence.",
  },
];

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-6 border-t border-border py-4">
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className={"tabular-nums " + (strong ? "font-semibold" : "")}>{value}</span>
    </div>
  );
}

function Step({ done, title, time }: { done: boolean; title: string; time: string }) {
  return (
    <li className="flex items-center gap-4 border-t border-border py-4">
      <span
        className={
          "grid h-7 w-7 shrink-0 place-items-center rounded-full " +
          (done ? "bg-foreground text-primary" : "border border-border")
        }
      >
        {done && <Check className="h-4 w-4" strokeWidth={2.5} />}
      </span>
      <span className={done ? "" : "text-muted-foreground"}>{title}</span>
      <span className="ml-auto shrink-0 whitespace-nowrap font-mono text-[13px] text-muted-foreground">
        {time}
      </span>
    </li>
  );
}

const PANELS: ReactNode[] = [
  <ul key="progress">
    <Step done title="Buyer paid into the vault" time="09:12" />
    <Step done title="Seller shipped" time="11:40" />
    <Step done title="Out for delivery" time="15:05" />
    <Step done={false} title="Buyer confirms" time="Waiting" />
    <Step done={false} title="Seller is paid" time="Next" />
  </ul>,
  <div key="fees">
    <Row label="Agreed price" value="KES 12,000" />
    <Row label="Buyer's half of the fee" value={kes(DEAL.buyerFeeShare)} />
    <Row label="Seller's half of the fee" value={kes(DEAL.sellerFeeShare)} />
    <Row label="Buyer pays" value={kes(DEAL.buyerDeposit)} strong />
    <Row label="Seller receives" value={kes(DEAL.sellerPayout)} strong />
  </div>,
  <ul key="dispute">
    <Step done title="Buyer reported a problem" time="16:20" />
    <Step done title="Funds stay in the vault" time="16:20" />
    <Step done title="Photos and chat added" time="16:48" />
    <Step done={false} title="A person reviews it" time="Now" />
    <Step done={false} title="Refund or release" time="Next" />
  </ul>,
];

export function DealRecord() {
  const [view, setView] = useState(0);
  const id = useId();
  return (
    <div className="b-wrap grid gap-10 lg:grid-cols-[1fr_1.45fr] lg:gap-24">
      <div className="flex flex-col">
        <p className="label-mono text-muted-foreground">The deal record</p>
        <h2 className="b-h3 mt-4 max-w-[14ch]">Every deal on the record, not in the chat</h2>
        <div className="mt-10 lg:mt-auto lg:max-w-[380px]">
          {VIEWS.map((v, i) => (
            <div key={v.title} className="border-t border-border">
              <button
                type="button"
                aria-expanded={view === i}
                aria-controls={`${id}-${i}`}
                onClick={() => setView(i)}
                className="w-full py-4 text-left text-[18px]"
              >
                {v.title}
              </button>
              <div
                id={`${id}-${i}`}
                inert={view !== i}
                className="ease-emphasis grid transition-[grid-template-rows,opacity] duration-500"
                style={{
                  gridTemplateRows: view === i ? "1fr" : "0fr",
                  opacity: view === i ? 1 : 0,
                }}
              >
                <div className="overflow-hidden">
                  <p className="pb-5 text-muted-foreground">{v.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[16px] bg-[var(--room-navy)] p-4 pt-8 sm:p-12 sm:pb-0">
        <img
          src={texture}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl"
        />
        <div className="relative min-h-[480px] rounded-[14px] bg-background p-6 sm:rounded-b-none sm:p-9">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-muted-foreground">Leather boots, size 42</p>
              <p className="mt-1 whitespace-nowrap text-[26px] font-medium sm:text-[32px] tracking-[-0.03em]">
                KES 12,000
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 text-sm font-medium">
              {view === 2 ? "On hold" : "In the vault"}
            </span>
          </div>
          <div key={view} className="b-panel mt-7">
            {PANELS[view]}
          </div>
          <p className="mt-2 border-t border-border pt-4 text-[13px] text-muted-foreground">
            Example deal
          </p>
        </div>
      </div>
    </div>
  );
}
