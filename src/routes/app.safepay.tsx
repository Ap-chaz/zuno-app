import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, Lock, ShieldCheck, Truck, type LucideIcon } from "lucide-react";
import { Circle, Page, wideGold } from "@/components/zuno/dash/ui";

export const Route = createFileRoute("/app/safepay")({
  head: () => ({ meta: [{ title: "SafePay — ZUNO" }] }),
  component: () => <SafePayPage backTo="/app" />,
});

export function SafePayPage({
  backTo = "/app",
  startHref = "/app/new-escrow",
}: {
  backTo?: string;
  startHref?: string;
}) {
  return (
    <Page title="How SafePay protects you" back={backTo}>
      <ol className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
        {STEPS.map(([icon, title, text], i) => (
          <li
            key={title}
            className="flex gap-4 rounded-[16px] bg-surface-2 p-5 sm:flex-col sm:gap-8"
          >
            <Circle icon={icon} tone={i === STEPS.length - 1 ? "gold" : "white"} />
            <div>
              <h2 className="text-[16px] leading-snug tracking-[-0.015em]">
                {i + 1}. {title}
              </h2>
              <p className="mt-1 text-[14px] text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to={startHref} className={wideGold + " mt-6 sm:w-auto sm:max-w-[240px]"}>
        Start a deal
      </Link>
    </Page>
  );
}

const STEPS: [LucideIcon, string, string][] = [
  [Lock, "The buyer pays ZUNO", "The money goes into the vault, not to the seller."],
  [ShieldCheck, "ZUNO holds it", "The seller can see it's been paid but can't touch it."],
  [
    Truck,
    "The seller ships",
    "The buyer gets a tracking number or a photo of the courier receipt.",
  ],
  [
    CircleCheck,
    "The buyer checks and approves",
    "Only then is the seller paid. If something's wrong, the buyer reports it and the money is frozen.",
  ],
];
