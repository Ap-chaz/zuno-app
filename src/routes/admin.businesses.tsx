import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileText, Store } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { Lines, wideGold, wideRed, wideSoft } from "@/components/zuno/dash/ui";
import { useAdminBusinesses, useReviewBusiness } from "@/hooks/queries/useAdmin";
import { errorMessage } from "@/lib/api/client";
import type { AdminBusiness } from "@/services/admin.service";

export const Route = createFileRoute("/admin/businesses")({
  head: () => ({ meta: [{ title: "Business checks — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminBusinesses />
    </AdminGate>
  ),
});

function AdminBusinesses() {
  const { data, isLoading, isError, refetch } = useAdminBusinesses();
  return (
    <AdminPage
      title="Business checks"
      intro="Compare the certificate with the details, and look the business up on eCitizen and iTax. Approving gives the seller the business dashboard and puts them on Verified Sellers."
    >
      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState description="Couldn't load the businesses." onRetry={() => refetch()} />
      ) : data?.length ? (
        <ul className="space-y-4">
          {data.map((b) => (
            <BusinessCard key={b.sellerId} b={b} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={Store} title="Nobody is waiting" />
      )}
    </AdminPage>
  );
}

function BusinessCard({ b }: { b: AdminBusiness }) {
  const review = useReviewBusiness();
  const [ask, setAsk] = useState<Ask | null>(null);
  const decide = (decision: "APPROVED" | "REJECTED", reason?: string) =>
    review.mutate(
      { sellerId: b.sellerId, decision, reason },
      {
        onSuccess: () =>
          toast.success(decision === "APPROVED" ? `${b.name} is verified.` : "Turned down."),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  const rows: [string, string][] = [
    ["Registration number", b.registrationNumber],
    ["KRA PIN", b.kraPin],
    ["Sells", b.category],
    ["Location", b.location],
    ["Owner", b.owner],
    ["Phone", b.phone],
  ];
  if (b.email) rows.push(["Email", b.email]);
  rows.push(["Deals done", String(b.deals)]);

  return (
    <li className="rounded-[16px] border border-border p-4 sm:p-6">
      <h2 className="break-words text-[16px] font-semibold tracking-[-0.015em]">{b.name}</h2>
      <div className="mt-2">
        <Lines rows={rows} />
      </div>
      {b.certificateUrl && (
        <a
          href={b.certificateUrl}
          target="_blank"
          rel="noreferrer"
          className={wideSoft + " mt-4"}
        >
          <FileText className="h-4 w-4" aria-hidden /> Open the certificate
        </a>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={review.isPending}
          onClick={() =>
            setAsk({
              title: `Turn down ${b.name}?`,
              text: "They'll see your reason and can send their papers again.",
              confirm: "Turn down",
              danger: true,
              fields: [{ name: "reason", label: "What should they fix?", multiline: true }],
              check: (v) =>
                v.reason.trim().length < 10
                  ? "Tell them what to fix, in at least 10 characters."
                  : undefined,
              run: (v) => decide("REJECTED", v.reason.trim()),
            })
          }
          className={wideRed}
        >
          Turn down
        </button>
        <button
          type="button"
          disabled={review.isPending}
          onClick={() =>
            setAsk({
              title: `Approve ${b.name}?`,
              text: "Buyers will see them on Verified Sellers, and they can take deals up to KES 1,000,000.",
              confirm: "Approve",
              run: () => decide("APPROVED"),
            })
          }
          className={wideGold}
        >
          {review.isPending ? "Saving…" : "Approve"}
        </button>
      </div>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </li>
  );
}
