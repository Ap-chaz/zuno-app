import { useId, useState } from "react";
import { Plus } from "lucide-react";

const PRINCIPLES = [
  {
    title: "Funds visible at every step.",
    body: "Buyer and seller see the same record — amount, status, timestamps. Nobody has to take the other side's word for it.",
  },
  {
    title: "No bank details shared.",
    body: "Start the deal on ZUNO instead of sending your account number. Neither side ever needs the other's banking information to close the deal.",
  },
  {
    title: "Payout only after confirmation.",
    body: "Sellers get paid when the buyer confirms — not before, and not after a manual chase.",
  },
  {
    title: "Sellers prove who they are.",
    body: "Every seller starts unverified and has to pass identity checks, including a national ID and a selfie match, before listing.",
  },
];

/* Answers stay in the DOM while closed (search engines and find-in-page can
   still read them); `inert` keeps them out of the tab order. */
export function Principles() {
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();

  return (
    <div className="border-t border-border">
      {PRINCIPLES.map((p, i) => {
        const isOpen = open === i;
        return (
          <div key={p.title} className="border-b border-border">
            <h3>
              <button
                type="button"
                id={`${id}-t${i}`}
                aria-expanded={isOpen}
                aria-controls={`${id}-p${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="group flex w-full items-center gap-5 py-7 text-left"
              >
                <span
                  className={
                    "font-mono text-[13px] transition-colors duration-300 " +
                    (isOpen ? "text-foreground" : "text-muted-foreground")
                  }
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="flex-1 text-[21px] font-normal leading-snug tracking-[-0.02em] sm:text-[28px]">
                  {p.title}
                </span>
                <span
                  aria-hidden
                  className={
                    "grid h-9 w-9 shrink-0 place-items-center rounded-full border transition-all duration-300 " +
                    (isOpen
                      ? "rotate-45 border-foreground bg-foreground text-background"
                      : "border-border text-foreground group-hover:border-foreground")
                  }
                >
                  <Plus className="h-4 w-4" />
                </span>
              </button>
            </h3>
            <div
              id={`${id}-p${i}`}
              role="region"
              aria-labelledby={`${id}-t${i}`}
              inert={!isOpen}
              className="grid transition-[grid-template-rows,opacity] duration-500 ease-emphasis"
              style={{ gridTemplateRows: isOpen ? "1fr" : "0fr", opacity: isOpen ? 1 : 0 }}
            >
              <div className="overflow-hidden">
                <p className="max-w-[52ch] pb-7 pl-[38px] pr-12 text-body-lg text-muted-foreground">
                  {p.body}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
