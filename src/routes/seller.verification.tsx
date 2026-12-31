import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Clock, Lock, TriangleAlert } from "lucide-react";
import { ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { ApplyForm } from "@/components/zuno/business/ApplyForm";
import { Circle, Notice, Page, sandBox, Tag, wideGold, wideSoft } from "@/components/zuno/dash/ui";
import { useBusiness } from "@/hooks/queries/useBusiness";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/seller/verification")({
  head: () => ({ meta: [{ title: "Verification — ZUNO Seller" }] }),
  component: SellerVerification,
});

const fmt = (n: number) => `Ksh ${n.toLocaleString("en-KE")}`;

/**
 * Levels are set by a ZUNO admin after checking documents. This page shows the real level and
 * sends the papers for the next one.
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
        <Business />
      )}
      {tier === 2 && (
        <Link to="/seller/business" className={wideSoft + " mt-6 sm:w-auto sm:max-w-[240px]"}>
          See your business
        </Link>
      )}
    </Page>
  );
}

/** Moving up from verified seller to verified business. */
function Business() {
  const { data, isLoading, isError, refetch } = useBusiness();
  return (
    <section className="mt-10">
      <h2 className="text-[18px] tracking-[-0.025em]">Move up to Verified business</h2>
      <p className="mb-4 mt-1 max-w-[60ch] text-[15px] text-muted-foreground">
        You get sales reports, higher limits and a place on Verified Sellers, where buyers can find
        your social media pages.
      </p>
      {isLoading ? (
        <ListSkeleton rows={2} />
      ) : isError || !data ? (
        <ErrorState description="Couldn't load your application." onRetry={() => refetch()} />
      ) : data.status === "SUBMITTED" ? (
        <Notice icon={Clock}>
          We're checking {data.business.name}. We'll let you know as soon as it's done.
        </Notice>
      ) : (
        <>
          {data.reason && (
            <Notice icon={TriangleAlert} tone="red">
              {data.status === "REMOVED"
                ? "Your business level was taken back"
                : "We couldn't verify your business"}
              : {data.reason}
            </Notice>
          )}
          <ApplyForm old={data.business} />
        </>
      )}
    </section>
  );
}
