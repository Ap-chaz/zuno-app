import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ErrorState, ListSkeleton } from "@/components/common/StateViews";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, dealStatus } from "@/components/zuno/dash/admin";
import { Figures, Heading, Lines } from "@/components/zuno/dash/ui";
import { useAdminTransactions } from "@/hooks/queries/useAdmin";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/admin/analytics")({
  head: () => ({ meta: [{ title: "Analytics — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminAnalytics />
    </AdminGate>
  ),
});

// Dark ink, not gold: gold bars are too faint on white to read.
const config: ChartConfig = { amount: { label: "Paid in", color: "var(--foreground)" } };
const DAYS = 30;
// The API returns at most this many deals, newest first.
const API_LIMIT = 500;
// No money has come in for these.
const UNPAID = new Set(["PENDING", "CANCELLED"]);

/** Short axis labels (190k, 1.2M) so big amounts are never cut off on small screens. */
function compact(v: number): string {
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${+(v / 1_000).toFixed(1)}k`;
  return String(v);
}
const dayLabel = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function AdminAnalytics() {
  const { data: deals, isLoading, isError, refetch } = useAdminTransactions();

  const stats = useMemo(() => {
    const all = deals ?? [];
    const paid = all.filter((t) => !UNPAID.has(t.status));

    // Every one of the last 30 days, so quiet days show as gaps.
    const today = new Date();
    const days = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - i));
      return { key: d.toDateString(), date: dayLabel(d), amount: 0 };
    });
    const byKey = new Map(days.map((d) => [d.key, d]));
    let recent = 0;
    for (const t of paid) {
      const day = byKey.get(new Date(t.createdAt).toDateString());
      if (!day) continue;
      day.amount += t.buyerPays;
      recent += 1;
    }

    const statuses = new Map<string, number>();
    for (const { label } of Object.values(dealStatus)) statuses.set(label, 0);
    for (const t of all) {
      const label = dealStatus[t.status]?.label ?? t.status;
      statuses.set(label, (statuses.get(label) ?? 0) + 1);
    }

    const sellers = new Map<string, number>();
    for (const t of paid) sellers.set(t.seller, (sellers.get(t.seller) ?? 0) + t.buyerPays);

    const total = days.reduce((sum, d) => sum + d.amount, 0);
    return {
      days,
      total,
      recent,
      average: recent ? Math.round(total / recent) : 0,
      statuses: [...statuses].map(([label, value]) => ({ label, value })),
      sellers: [...sellers]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 5),
    };
  }, [deals]);

  return (
    <AdminPage title="Analytics" intro="Money counts on the day the deal was started.">
      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : isError ? (
        <ErrorState description="Couldn't load the deals." onRetry={() => refetch()} />
      ) : (
        <>
          <Heading first>Last {DAYS} days</Heading>
          <div className="mt-3">
            <Figures
              wideFirst
              items={[
                [formatCurrency(stats.total), "Paid in by buyers"],
                [stats.recent.toLocaleString(), "Paid deals"],
                [formatCurrency(stats.average), "Average deal"],
              ]}
            />
          </div>

          <div className="mt-3 rounded-[16px] border border-border p-4 sm:p-6">
            <h3 className="text-[15px] font-semibold">Paid in each day (KES)</h3>
            {stats.total === 0 ? (
              <p className="mt-2 text-[14px] text-muted-foreground">
                No paid deals were started in the last {DAYS} days.
              </p>
            ) : (
              <>
                <ChartContainer config={config} className="mt-4 aspect-auto h-52 w-full sm:h-64">
                  <BarChart data={stats.days} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      minTickGap={28}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={44}
                      tickFormatter={compact}
                    />
                    <ChartTooltip
                      content={<ChartTooltipContent formatter={(v) => formatCurrency(Number(v))} />}
                    />
                    <Bar
                      dataKey="amount"
                      fill="var(--color-amount)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ChartContainer>
                <details className="mt-3 text-[14px]">
                  <summary className="cursor-pointer font-semibold underline underline-offset-4">
                    See the numbers
                  </summary>
                  <div className="mt-2">
                    <Lines
                      rows={stats.days
                        .filter((d) => d.amount > 0)
                        .reverse()
                        .map((d) => [d.date, formatCurrency(d.amount)])}
                    />
                  </div>
                </details>
              </>
            )}
          </div>

          <Heading>All deals by stage</Heading>
          <Bars rows={stats.statuses} format={(n) => n.toLocaleString()} />

          <Heading>Top sellers</Heading>
          {stats.sellers.length ? (
            <Bars rows={stats.sellers} format={(n) => formatCurrency(n)} />
          ) : (
            <p className="mt-2 text-[14px] text-muted-foreground">No paid deals yet.</p>
          )}
          {(deals?.length ?? 0) >= API_LIMIT && (
            <p className="mt-8 text-[13px] text-muted-foreground">
              Based on the newest {API_LIMIT} deals.
            </p>
          )}
        </>
      )}
    </AdminPage>
  );
}

/** Name and number on top, a thin bar under it. */
function Bars({
  rows,
  format,
}: {
  rows: { label: string; value: number }[];
  format: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <dl className="mt-3 grid gap-x-10 gap-y-4 sm:grid-cols-2">
      {rows.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <div className="flex items-baseline justify-between gap-4 text-[14px]">
            <dt className="truncate">{label}</dt>
            <dd className="shrink-0 font-semibold tabular-nums">{format(value)}</dd>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-foreground"
              style={{ width: `${(value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </dl>
  );
}
