import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Star, Store } from "lucide-react";
import { Initials, Page, Pills, SearchBox } from "@/components/zuno/dash/ui";
import { VerificationBadge } from "@/components/zuno/VerificationBadge";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { useSellerSearch } from "@/hooks/queries/useSellers";
import { useDebounced } from "@/hooks/useDebounced";
import { SELLER_CATEGORIES } from "@/services/sellers.service";
import { isEligibleForDisplay } from "@/lib/seller-eligibility";

export const Route = createFileRoute("/app/sellers")({
  head: () => ({ meta: [{ title: "Verified Sellers — ZUNO" }] }),
  component: Sellers,
});

function Sellers() {
  const [cat, setCat] = useState<(typeof SELLER_CATEGORIES)[number]>("All");
  const [query, setQuery] = useState("");
  const { data: searchResults, isLoading, isError, refetch } = useSellerSearch(
    useDebounced(query.trim()),
    cat,
  );
  const filtered = searchResults?.filter(isEligibleForDisplay);

  return (
    <Page title="Verified Sellers">
      <p className="-mt-3 mb-5 max-w-[60ch] text-[14px] text-muted-foreground">
        Businesses whose registration and KRA PIN we checked. Buying from someone else? Search their
        name when you start a deal.
      </p>
      <div className="space-y-4">
        <SearchBox
          label="Search by name or @handle"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Pills label="Category" items={SELLER_CATEGORIES} value={cat} onChange={setCat} />
      </div>
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState description="Couldn't load sellers." onRetry={() => refetch()} />
        ) : !filtered?.length ? (
          <EmptyState
            icon={Store}
            title="No businesses found"
            description={
              query || cat !== "All"
                ? "Try another name or category."
                : "Verified businesses will appear here."
            }
          />
        ) : (
          <ul>
            {filtered.map((s) => (
              <li key={s.id}>
                <Link
                  to="/app/seller/$id"
                  params={{ id: s.id }}
                  className="-mx-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[16px] px-3 py-4 transition-colors hover:bg-surface-2/70 sm:gap-4"
                >
                  <Initials>{s.initials}</Initials>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                      <span className="truncate">{s.name}</span>
                      <VerificationBadge seller={s} />
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {[s.category, s.location].filter(Boolean).join(", ") || s.tagline}
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-right">
                    <span className="flex items-center justify-end gap-1 text-[15px] font-semibold">
                      {s.reviews > 0 ? (
                        <>
                          <Star className="h-4 w-4 fill-primary text-primary" aria-label="Rating" />
                          {s.rating.toFixed(1)}
                        </>
                      ) : (
                        "New"
                      )}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {s.deals.toLocaleString()} {s.deals === 1 ? "deal" : "deals"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
