import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowUpDown, Inbox } from "lucide-react";
import { statusWords } from "@/components/zuno/dash/deals";
import { DealRow, softPill, statusIcon } from "@/components/zuno/dash/parts";
import { Page, Pills, SearchBox } from "@/components/zuno/dash/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { formatCurrency } from "@/services/transactions.service";
import { displayDate, parseAnyDate } from "@/lib/api/mappers";
import type { Transaction, TxStatus } from "@/types/models";

// Plain groups instead of one filter per status, so no deal is ever unreachable.
const GROUPS = {
  All: null,
  "To pay": ["Pending"],
  "On the way": ["Funded", "Protected", "In transit", "Inspection"],
  Disputed: ["Disputed"],
  Finished: ["Completed", "Resolved", "Refunded", "Cancelled"],
} satisfies Record<string, TxStatus[] | null>;
type Group = keyof typeof GROUPS;
const paid = (t: Transaction) => t.buyerPays ?? t.amount;

type SortKey = "newest" | "oldest" | "amount-desc" | "amount-asc";
const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "amount-desc": "Highest amount",
  "amount-asc": "Lowest amount",
};

export const Route = createFileRoute("/app/transactions")({
  head: () => ({ meta: [{ title: "Your deals — ZUNO" }] }),
  component: Activity,
});

function Activity() {
  const { data: transactions, isLoading, isError, refetch } = useTransactions();
  const [filter, setFilter] = useState<Group>("All");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");

  const list = useMemo(() => {
    let result = transactions ?? [];
    const group: TxStatus[] | null = GROUPS[filter];
    if (group) result = result.filter((t) => group.includes(t.status));
    const q = query.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (t) =>
          t.item.toLowerCase().includes(q) ||
          t.seller.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q),
      );
    }
    const sorted = [...result];
    switch (sort) {
      case "newest":
        sorted.sort((a, b) => parseAnyDate(b.date).getTime() - parseAnyDate(a.date).getTime());
        break;
      case "oldest":
        sorted.sort((a, b) => parseAnyDate(a.date).getTime() - parseAnyDate(b.date).getTime());
        break;
      case "amount-desc":
        sorted.sort((a, b) => paid(b) - paid(a));
        break;
      case "amount-asc":
        sorted.sort((a, b) => paid(a) - paid(b));
        break;
    }
    return sorted;
  }, [transactions, filter, query, sort]);

  return (
    <Page
      title="Your deals"
      back="/app"
      right={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={softPill}>
              <ArrowUpDown className="h-4 w-4" aria-hidden /> Sort
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                <DropdownMenuRadioItem key={key} value={key}>
                  {SORT_LABELS[key]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <div className="space-y-4">
        <SearchBox
          label="Search your deals"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Pills
          label="Show"
          items={Object.keys(GROUPS) as Group[]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={5} />
        ) : isError ? (
          <ErrorState description="Couldn't load your deals." onRetry={() => refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={query || filter !== "All" ? "No matching deals" : "No deals yet"}
            description={
              query || filter !== "All"
                ? "Try another search or group."
                : "Your deals will appear here."
            }
          />
        ) : (
          <ul>
            {list.map((t) => (
              <DealRow
                key={t.id}
                icon={statusIcon[t.status]}
                item={t.item}
                status={`${t.seller} · ${statusWords(t, "buyer")}`}
                amount={formatCurrency(paid(t))}
                detail={displayDate(t.date)}
                to="/app/transaction/$id"
                params={{ id: t.id }}
              />
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
