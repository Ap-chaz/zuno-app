import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Store } from "lucide-react";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { SalesChart } from "@/components/zuno/business/SalesChart";
import { Circle, Page, wideGold } from "@/components/zuno/dash/ui";
import { useBusinessOverview } from "@/hooks/queries/useBusiness";
import { useHideBalances } from "@/hooks/useHideBalances";
import { useSellerTier } from "@/lib/seller-business-verification";
import type { BusinessOverview, Period } from "@/services/business.service";
import { formatCurrency } from "@/services/transactions.service";

const BEFORE: Record<Period, string> = {
  7: "the 7 days before",
  30: "the 30 days before",
  90: "the 3 months before",
  365: "the 12 months before",
};

function compared({ current, previous, days }: BusinessOverview) {
  if (!previous.earned) return current.earned ? `Nothing in ${BEFORE[days]}` : "No sales yet";
  const change = Math.round((current.earned / previous.earned - 1) * 100);
  if (!change) return `The same as ${BEFORE[days]}`;
  return `${Math.abs(change)}% ${change > 0 ? "more" : "less"} than ${BEFORE[days]}`;
}

/** What the business earned, against the time before, with the chart. */
export function Takings({ days }: { days: Period }) {
  const { data, isError, refetch } = useBusinessOverview(days);
  const { mask } = useHideBalances();
  if (isError)
    return <ErrorState description="Couldn't load your sales." onRetry={() => refetch()} />;
  if (!data) return <CardSkeleton className="h-72" />;
  return (
    <div className="rounded-[16px] border border-border p-4 sm:p-6">
      <p className="text-[22px] font-semibold leading-tight tabular-nums tracking-[-0.03em]">
        {mask(formatCurrency(data.current.earned))}
      </p>
      <p className="mb-5 mt-1 text-[14px] text-muted-foreground">
        {data.current.sales} {data.current.sales === 1 ? "sale" : "sales"}. {compared(data)}.
      </p>
      <SalesChart data={data} mask={mask} />
    </div>
  );
}

export function TopProducts({ data }: { data: BusinessOverview }) {
  const { mask } = useHideBalances();
  return (
    <ul className="divide-y divide-border rounded-[16px] border border-border px-4 sm:px-6">
      {data.topProducts.map((p) => (
        <li key={p.name} className="flex items-baseline justify-between gap-4 py-3.5">
          <span className="min-w-0">
            <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">
              {p.name}
            </span>
            <span className="text-[13px] text-muted-foreground">
              {p.sales} {p.sales === 1 ? "sale" : "sales"}
            </span>
          </span>
          <span className="whitespace-nowrap text-[15px] font-semibold tabular-nums">
            {mask(formatCurrency(p.earned))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Business pages. Other sellers see how to get them. The server checks this too. */
export function BusinessPage({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const business = useSellerTier() === "verified";
  return (
    <Page title={title} right={business ? right : undefined}>
      {business ? (
        children
      ) : (
        <div className="max-w-[46ch]">
          <Circle icon={Store} />
          <h2 className="mt-4 text-[18px] tracking-[-0.025em]">For verified businesses</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">
            Send your registration certificate and KRA PIN to get this page, and to appear on
            Verified Sellers.
          </p>
          <Link to="/seller/verification" className={wideGold + " mt-6 sm:w-auto sm:max-w-[240px]"}>
            Verify your business
          </Link>
        </div>
      )}
    </Page>
  );
}
