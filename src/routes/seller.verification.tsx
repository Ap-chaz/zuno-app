import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Lock } from "lucide-react";
import { Circle, Page, sandBox, Tag, wideGold, wideSoft } from "@/components/zuno/dash/ui";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/seller/verification")({
  head: () => ({ meta: [{ title: "Verification — ZUNO Seller" }] }),
  component: SellerVerification,
});

const fmt = (n: number) => `Ksh ${n.toLocaleString("en-KE")}`;

/**
 * Levels are set by a ZUNO admin after checking documents. Nothing on this page can change them,
 * so it only shows the real level and how to move up.
 */
function SellerVerification() {
  const { user } = useAuth();
  const tier = user?.sellerTier ?? 0;
  const levels = [
    { n: 0, name: "Starter", limit: 1000, note: "Phone verified. Small deals only." },
    { n: 1, name: "Verified seller", limit: 50000, note: "Your ID and selfie were approved." },
    {
      n: 2,
      name: "Verified business",
      limit: 1000000,
      note: "Business registration and KRA PIN checked by ZUNO.",
    },
  ];
  return (
    <Page title="Your level" back="/seller/account">
      <ol className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
        {levels.map((l) => (
          <li key={l.n} className={sandBox + " flex flex-col"}>
            <div className="flex items-center justify-between gap-3">
              <Circle icon={tier >= l.n ? Check : Lock} tone={tier === l.n ? "gold" : "white"} />
              {tier === l.n && <Tag tone="gold">Your level</Tag>}
            </div>
            <h2 className="mt-6 text-[16px] tracking-[-0.015em]">{l.name}</h2>
            <p className="text-[17px] font-semibold leading-snug tracking-[-0.02em]">
              Up to {fmt(l.limit)} a deal
            </p>
            <p className="mt-2 text-[14px] text-muted-foreground">{l.note}</p>
          </li>
        ))}
      </ol>
      {tier < 1 && (
        <Link to="/auth/kyc" className={wideGold + " mt-6 sm:w-auto sm:max-w-[240px]"}>
          Verify your ID
        </Link>
      )}
      {tier === 1 && (
        <div className="mt-8 max-w-[60ch]">
          <h2 className="text-[18px] tracking-[-0.025em]">Move up to Verified business</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Send ZUNO your business registration certificate and KRA PIN. We check them and raise
            your level.
          </p>
          <Link to="/seller/help" className={wideSoft + " mt-5 sm:w-auto sm:max-w-[240px]"}>
            Contact support
          </Link>
        </div>
      )}
    </Page>
  );
}
