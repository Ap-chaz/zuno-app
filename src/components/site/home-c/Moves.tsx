import { useId, useState, type KeyboardEvent } from "react";
import pay from "@/assets/c/pay.webp";
import hold from "@/assets/c/hold.webp";
import release from "@/assets/c/release.webp";

const MOVES = [
  {
    tab: "Pay in",
    title: "You pay the vault, not the seller",
    body: "Agree a price in chat, then pay ZUNO by M-Pesa.",
    image: pay,
    focus: "40% 50%",
    alt: "ZUNO app showing a KES 12,150 payment into the vault, beside gold coins",
  },
  {
    tab: "Hold",
    title: "The seller sees it's real, and ships",
    body: "They can see the money is there. They can't touch it.",
    image: hold,
    focus: "50% 50%",
    alt: "Close view of the ZUNO vault and its gold dial",
  },
  {
    tab: "Release",
    title: "You confirm, and they're paid",
    body: "Something wrong? The money stays put while a person looks into it.",
    image: release,
    focus: "82% 50%",
    alt: "ZUNO app showing the seller has been paid KES 11,850, beside a ZUNO parcel",
  },
];

export function Moves() {
  const [active, setActive] = useState(0);
  const id = useId();
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = (active + step + MOVES.length) % MOVES.length;
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label="How a deal works"
        onKeyDown={onKey}
        className="mx-auto flex w-fit gap-1 rounded-full bg-[var(--c-mist)] p-1.5"
      >
        {MOVES.map((m, i) => (
          <button
            key={m.tab}
            id={`${id}-tab-${i}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            className={
              "h-11 rounded-full px-5 text-[16px] font-medium transition-colors sm:px-7 " +
              (i === active ? "bg-foreground text-background" : "hover:bg-border/60")
            }
          >
            {m.tab}
          </button>
        ))}
      </div>

      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${active}`}
        className="mt-8 lg:mt-10"
      >
        <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-[var(--c-mist)] sm:aspect-[8/5] lg:aspect-[16/9]">
          {MOVES.map((m, i) => (
            <img
              key={m.tab}
              src={m.image}
              alt={i === active ? m.alt : ""}
              loading="lazy"
              data-on={i === active}
              className="c-move absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: m.focus }}
            />
          ))}
        </div>
        <div key={active} className="c-rise mt-8 grid gap-3 lg:grid-cols-2 lg:gap-12">
          <h3 className="c-h3 max-w-[18ch]">{MOVES[active].title}</h3>
          <p className="max-w-[44ch] text-[18px] leading-relaxed text-muted-foreground lg:pt-1">
            {MOVES[active].body}
          </p>
        </div>
      </div>
    </div>
  );
}
