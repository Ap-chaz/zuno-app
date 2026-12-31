import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { Initials, Page, SearchBox } from "@/components/zuno/dash/ui";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { currency } from "@/lib/zuno-data";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { displayDate, parseAnyDate } from "@/lib/api/mappers";
import type { BuyerSummary } from "@/types/models";

export const Route = createFileRoute("/seller/customers")({
  head: () => ({ meta: [{ title: "Customers — ZUNO Seller" }] }),
  component: Customers,
});

// NOTE: same directory buyers.service.ts builds for admin.buyers.tsx —
// derived from transaction history, since there's no real multi-user table
// or per-seller customer list yet. See buyers.service.ts for details.
function Customers() {
  const { data: transactions, isLoading, isError, refetch } = useTransactions();

  // Your customers are the buyers on your own deals, grouped by name.
  const buyers = useMemo<BuyerSummary[]>(() => {
    const byName = new Map<string, BuyerSummary>();
    for (const t of transactions ?? []) {
      if (t.status === "Pending" || t.status === "Cancelled") continue; // nothing was paid
      const name = t.buyerName ?? "Buyer";
      const value = t.sellerReceives ?? t.amount;
      const cur = byName.get(name);
      if (cur) {
        cur.transactionCount += 1;
        cur.totalSpent += value;
        if (t.status === "Disputed") cur.disputeCount += 1;
        if (parseAnyDate(t.date) > parseAnyDate(cur.lastTransactionDate))
          cur.lastTransactionDate = t.date;
      } else {
        byName.set(name, {
          name,
          transactionCount: 1,
          totalSpent: value,
          disputeCount: t.status === "Disputed" ? 1 : 0,
          lastTransactionDate: t.date,
          suspended: false,
          kycStatus: "verified",
        });
      }
    }
    return [...byName.values()].sort((a, b) => b.totalSpent - a.totalSpent);
  }, [transactions]);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!buyers) return [];
    const q = query.trim().toLowerCase();
    if (!q) return buyers;
    return buyers.filter((c) => c.name.toLowerCase().includes(q));
  }, [buyers, query]);

  return (
    <Page title="Customers">
      <SearchBox
        label="Search customers"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="mt-6">
        {isError ? (
          <ErrorState description="Couldn't load your customers." onRetry={() => refetch()} />
        ) : isLoading ? (
          <ListSkeleton rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={query ? "No customers found" : "No customers yet"}
            description={query ? "Try another name." : "People who buy from you show up here."}
          />
        ) : (
          <ul>
            {filtered.map((c) => (
              <CustomerRow key={c.name} customer={c} />
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

function CustomerRow({ customer: c }: { customer: BuyerSummary }) {
  const initials =
    c.name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 py-4 sm:gap-4">
      <Initials>{initials}</Initials>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold">{c.name}</p>
        <p className="text-[13px] leading-snug text-muted-foreground">
          {c.transactionCount} {c.transactionCount === 1 ? "order" : "orders"}
          {c.disputeCount > 0 && (
            <span className="text-destructive">, {c.disputeCount} with a problem</span>
          )}
        </p>
      </div>
      <div className="whitespace-nowrap text-right">
        <p className="text-[15px] font-semibold tabular-nums">{currency(c.totalSpent)}</p>
        <p className="text-[13px] text-muted-foreground">{displayDate(c.lastTransactionDate)}</p>
      </div>
    </li>
  );
}
