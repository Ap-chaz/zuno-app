import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { BusinessPage, Takings, TopProducts } from "@/components/zuno/business/Takings";
import { softPill } from "@/components/zuno/dash/parts";
import { Figures, Heading, inputClass, Lines, Pills } from "@/components/zuno/dash/ui";
import { useBusinessOverview, useStatement } from "@/hooks/queries/useBusiness";
import { useHideBalances } from "@/hooks/useHideBalances";
import { exportToCsv } from "@/lib/csv-export";
import type { Period } from "@/services/business.service";
import { formatCurrency } from "@/services/transactions.service";

export const Route = createFileRoute("/seller/sales")({
  head: () => ({ meta: [{ title: "Sales — ZUNO Seller" }] }),
  component: () => (
    <BusinessPage title="Sales">
      <Sales />
    </BusinessPage>
  ),
});

const PERIODS = { "7 days": 7, "30 days": 30, "3 months": 90, "12 months": 365 } as const;
const LABELS = Object.keys(PERIODS) as (keyof typeof PERIODS)[];

const shipTime = (hours?: number) =>
  hours === undefined
    ? "–"
    : hours < 1
      ? "Under 1 hour"
      : hours < 48
        ? `${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"}`
        : `${Math.round(hours / 24)} days`;

function Sales() {
  const [label, setLabel] = useState<(typeof LABELS)[number]>("30 days");
  const days: Period = PERIODS[label];
  const { data } = useBusinessOverview(days);
  const { mask } = useHideBalances();
  return (
    <>
      <Pills label="Period" items={LABELS} value={label} onChange={setLabel} />
      <div className="mt-6">
        <Takings days={days} />
      </div>
      {data && (
        <div className="mt-3">
          <Figures
            wideFirst
            items={[
              [mask(formatCurrency(data.averageSale)), "Average sale"],
              [
                data.customers,
                (data.customers === 1 ? "Customer" : "Customers") +
                  (data.returningCustomers ? `, ${data.returningCustomers} came back` : ""),
              ],
              [shipTime(data.hoursToShip), "Usual time to ship"],
            ]}
          />
        </div>
      )}
      {!!data?.topProducts.length && (
        <>
          <Heading>What sells best</Heading>
          <div className="mt-3">
            <TopProducts data={data} />
          </div>
        </>
      )}
      <Monthly />
    </>
  );
}

/** The last 12 months, newest first, as YYYY-MM in Nairobi time. */
function lastMonths() {
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .split("-")
    .map(Number);
  return Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7),
  );
}
const monthName = (m: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${m}-01`),
  );

function Monthly() {
  const [months] = useState(lastMonths);
  const [month, setMonth] = useState(months[0]);
  const { data, isLoading, isError, refetch } = useStatement(month);
  const { mask } = useHideBalances();

  const download = () => {
    if (!data) return;
    try {
      exportToCsv(`zuno-statement-${month}.csv`, data.rows, [
        { header: "Date", accessor: (r) => r.date },
        { header: "Deal", accessor: (r) => r.id },
        { header: "Item", accessor: (r) => r.item },
        { header: "Buyer", accessor: (r) => r.buyer },
        { header: "Price (KES)", accessor: (r) => r.price },
        { header: "ZUNO fee (KES)", accessor: (r) => r.fee ?? "" },
        { header: "You received (KES)", accessor: (r) => r.received },
        { header: "Payout", accessor: (r) => (r.paid ? "Sent" : "On its way") },
        { header: "M-Pesa code", accessor: (r) => r.mpesaReference ?? "" },
      ]);
      toast.success("Statement downloaded.");
    } catch {
      toast.error("Couldn't make the file. Please try again.");
    }
  };

  return (
    <>
      <Heading>Monthly statement</Heading>
      <p className="mt-1 text-[14px] text-muted-foreground">
        For your records and tax returns. Opens in Excel.
      </p>
      <div className="mt-4 rounded-[16px] border border-border p-4 sm:p-6">
        <select
          aria-label="Month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className={inputClass + " sm:w-60"}
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {monthName(m)}
            </option>
          ))}
        </select>
        <div className="mt-4">
          {isLoading ? (
            <ListSkeleton rows={1} />
          ) : isError || !data ? (
            <ErrorState description="Couldn't load this month." onRetry={() => refetch()} />
          ) : (
            <>
              <Lines
                rows={[
                  ["Sales", data.rows.length],
                  ["Total price", mask(formatCurrency(data.price))],
                  ["ZUNO fees", mask(formatCurrency(data.fees))],
                ]}
                total={["You received", mask(formatCurrency(data.received))]}
              />
              {data.rows.length > 0 && (
                <button type="button" onClick={download} className={softPill + " mt-5"}>
                  <Download className="h-4 w-4" aria-hidden /> Download
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
