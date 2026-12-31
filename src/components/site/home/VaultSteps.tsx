import { useEffect, useRef, useState } from "react";
import { PackageCheck, ShieldCheck, Wallet } from "lucide-react";

const STEPS = [
  {
    icon: Wallet,
    title: "Buyer pays into the vault",
    body: "Buyer pays into ZUNO by M-Pesa. The money lands in a segregated escrow account — not the seller's.",
  },
  {
    icon: ShieldCheck,
    title: "ZUNO holds the funds",
    body: "The seller sees the payment is real and ships. The money sits inside ZUNO and cannot be released until conditions are met.",
  },
  {
    icon: PackageCheck,
    title: "Buyer confirms · seller gets paid",
    body: "The buyer confirms delivery in-app. ZUNO releases the funds to the seller instantly. Done.",
  },
];

/* Scroll position drives a gold line through the three steps; each step
   lights up as the line reaches it. */
export function VaultSteps() {
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const [lit, setLit] = useState(0);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fillRef.current?.style.setProperty("--progress", "1");
      setLit(STEPS.length);
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = list.getBoundingClientRect();
      const vh = window.innerHeight;
      // 0 as the list enters the lower part of the screen, 1 once its
      // bottom edge has risen to just above the middle.
      const start = vh * 0.85;
      const end = vh * 0.6 - rect.height;
      const progress = Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
      fillRef.current?.style.setProperty("--progress", String(progress));
      setLit(STEPS.filter((_, i) => progress >= (i + 0.5) / STEPS.length).length);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <div className="relative mt-16 pl-8 md:pl-0 md:pt-10">
      <span
        aria-hidden
        className="absolute bottom-0 left-0 top-0 w-[2px] overflow-hidden rounded-full bg-border md:bottom-auto md:right-0 md:h-[2px] md:w-auto"
      >
        <span ref={fillRef} className="vault-steps-fill absolute inset-0 bg-primary" />
      </span>

      <ol ref={listRef} className="grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => {
          const on = i < lit;
          return (
            <li
              key={s.title}
              data-lit={on}
              className={
                "flex h-full flex-col rounded-[16px] p-7 transition-colors duration-500 lg:min-h-[300px] lg:p-9 " +
                (on ? "bg-surface-2" : "bg-surface-2/40")
              }
            >
              <div className="flex items-center justify-between">
                <div
                  className={
                    "grid h-12 w-12 place-items-center rounded-full transition-colors duration-500 " +
                    (on ? "bg-[var(--room-navy)] text-primary" : "bg-surface text-muted-foreground")
                  }
                >
                  <s.icon className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <span className="label-mono text-muted-foreground">Step {i + 1}</span>
              </div>
              <h3 className="text-editorial-sm mt-8 lg:mt-auto lg:pt-10">{s.title}</h3>
              <p className="mt-3 text-muted-foreground">{s.body}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
