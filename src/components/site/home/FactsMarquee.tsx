import {
  BadgeCheck,
  FileClock,
  Landmark,
  LockKeyhole,
  MessageCircle,
  Scale,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

/* Real facts about ZUNO's rails, not borrowed press logos: ZUNO doesn't have
   any yet. Two rows drift in opposite directions. */
const ROWS: { icon: LucideIcon; label: string }[][] = [
  [
    { icon: Smartphone, label: "M-Pesa STK Push" },
    { icon: Landmark, label: "Segregated trust account" },
    { icon: LockKeyhole, label: "Encrypted at rest" },
    { icon: Scale, label: "Human dispute review" },
  ],
  [
    { icon: FileClock, label: "Timestamped audit trail" },
    { icon: BadgeCheck, label: "Seller verification tiers" },
    { icon: MessageCircle, label: "Deals that start on WhatsApp" },
  ],
];

export function FactsMarquee({ compact = false }: { compact?: boolean }) {
  const rows = compact ? [ROWS.flat()] : ROWS;
  return (
    <div className="overflow-hidden py-14 lg:py-20">
      <ul className="sr-only">
        {ROWS.flat().map((f) => (
          <li key={f.label}>{f.label}</li>
        ))}
      </ul>
      <div aria-hidden className="marquee-mask space-y-7">
        {rows.map((row, r) => (
          <div
            key={r}
            className={"flex w-max " + (r === 0 ? "marquee-track" : "marquee-track-reverse")}
          >
            {/* Four copies: the track shifts by half its width, so each half
                must be wider than the screen on its own. */}
            {[0, 1, 2, 3].flatMap((copy) =>
              row.map((f) => (
                <span
                  key={`${copy}-${f.label}`}
                  className={
                    "mr-14 flex shrink-0 items-center gap-3 whitespace-nowrap tracking-[-0.02em] lg:mr-20 " +
                    (compact ? "text-[18px]" : "text-[22px] lg:text-[28px]")
                  }
                >
                  <f.icon
                    className={compact ? "h-5 w-5" : "h-6 w-6 lg:h-7 lg:w-7"}
                    strokeWidth={1.5}
                  />
                  {f.label}
                </span>
              )),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
