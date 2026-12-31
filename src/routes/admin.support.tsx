import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { LifeBuoy, Mail } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage } from "@/components/zuno/dash/admin";
import { goldPill, softPill } from "@/components/zuno/dash/parts";
import { Pills } from "@/components/zuno/dash/ui";
import { useResolveSupportTicket, useSupportTickets } from "@/hooks/queries/useSupport";
import type { SupportTicket } from "@/types/models";

export const Route = createFileRoute("/admin/support")({
  head: () => ({ meta: [{ title: "Support — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminSupport />
    </AdminGate>
  ),
});

const TABS = ["Open", "Done"] as const;
type Tab = (typeof TABS)[number];

function AdminSupport() {
  const { data: tickets, isLoading, isError, refetch } = useSupportTickets();
  const [tab, setTab] = useState<Tab>("Open");
  const byTab: Record<Tab, SupportTicket[]> = {
    Open: tickets?.filter((t) => t.status === "open") ?? [],
    Done: tickets?.filter((t) => t.status === "resolved") ?? [],
  };
  const shown = byTab[tab];

  return (
    <AdminPage title="Support" intro="Messages from people who asked ZUNO for help.">
      <Pills
        label="Show"
        items={TABS}
        value={tab}
        onChange={setTab}
        count={tickets ? (t) => byTab[t].length : undefined}
      />
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState description="Couldn't load the messages." onRetry={() => refetch()} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={LifeBuoy}
            title={tab === "Open" ? "No open messages" : "Nothing done yet"}
          />
        ) : (
          <ul className="space-y-4">
            {shown.map((t) => (
              <Ticket key={t.id} ticket={t} />
            ))}
          </ul>
        )}
      </div>
    </AdminPage>
  );
}

function Ticket({ ticket: t }: { ticket: SupportTicket }) {
  const resolve = useResolveSupportTicket();
  return (
    <li className="rounded-[16px] border border-border p-4 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="min-w-0 break-words text-[16px] font-semibold leading-snug tracking-[-0.015em]">
          {t.subject}
        </h2>
        <time dateTime={t.createdAt} className="shrink-0 text-[13px] text-muted-foreground">
          {new Date(t.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
        </time>
      </div>
      <p className="mt-0.5 break-words text-[13px] text-muted-foreground">
        {t.name} · {t.email}
      </p>
      <p className="mt-4 whitespace-pre-wrap break-words text-[14px] leading-relaxed">
        {t.message}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <a
          href={`mailto:${t.email}?subject=${encodeURIComponent(`Re: ${t.subject}`)}`}
          className={t.status === "open" ? goldPill : softPill}
        >
          <Mail className="h-4 w-4" aria-hidden /> Reply by email
        </a>
        {t.status === "open" && (
          <button
            type="button"
            disabled={resolve.isPending}
            onClick={() =>
              resolve.mutate(t.id, {
                onSuccess: () => toast.success("Moved to Done."),
                onError: () => toast.error("Couldn't update this message."),
              })
            }
            className={softPill}
          >
            {resolve.isPending ? "Saving…" : "Mark as done"}
          </button>
        )}
      </div>
    </li>
  );
}
