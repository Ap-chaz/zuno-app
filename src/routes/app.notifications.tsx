import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bell, CheckCheck, CreditCard, IdCard, Info, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { softPill } from "@/components/zuno/dash/parts";
import { Circle, Page, RowGroup } from "@/components/zuno/dash/ui";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/queries/useNotifications";
import { formatDateNairobi } from "@/lib/api/mappers";
import type { Notification } from "@/types/models";

export const Route = createFileRoute("/app/notifications")({
  head: () => ({ meta: [{ title: "Notifications — ZUNO" }] }),
  component: () => <NotificationsPage backTo="/app" />,
});

const ICONS: Record<Notification["type"], LucideIcon> = {
  transaction: CreditCard,
  dispute: TriangleAlert,
  kyc: IdCard,
  system: Info,
};

/** The hour for today, the day for anything older. */
const when = (iso: string) =>
  Date.now() - new Date(iso).getTime() < 24 * 60 * 60 * 1000
    ? new Date(iso).toLocaleTimeString("en-KE", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Africa/Nairobi",
      })
    : formatDateNairobi(iso);

function groupByRecency(items: Notification[]) {
  const now = Date.now();
  const today: Notification[] = [];
  const thisWeek: Notification[] = [];
  const older: Notification[] = [];
  for (const n of items) {
    const ageMs = now - new Date(n.createdAt).getTime();
    if (ageMs < 1000 * 60 * 60 * 24) today.push(n);
    else if (ageMs < 1000 * 60 * 60 * 24 * 7) thisWeek.push(n);
    else older.push(n);
  }
  return [
    { title: "Today", items: today },
    { title: "This week", items: thisWeek },
    { title: "Earlier", items: older },
  ].filter((g) => g.items.length > 0);
}

export function NotificationsPage({ backTo = "/app" }: { backTo?: string }) {
  const { data: notifications, isLoading, isError, refetch } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const navigate = useNavigate();
  const isSeller = backTo.startsWith("/seller");

  // Where a notification should take you. Disputes carry the dispute id, deals carry the deal number.
  function open(n: Notification) {
    if (!n.read) markRead.mutate(n.id);
    let to: string | null = null;
    if (n.type === "dispute" && n.relatedId)
      to = `${isSeller ? "/seller" : "/app"}/dispute/${n.relatedId}`;
    else if (n.type === "transaction") {
      // related ids look like "contract:12", "payout:ZNO-..." or a plain deal number
      const [kind, id] = n.relatedId?.includes(":")
        ? (n.relatedId.split(":") as [string, string])
        : ["deal", n.relatedId ?? ""];
      const isContractNote = /^(New deal request|Seller (accepted|declined) your deal)/.test(
        n.title,
      ); // older ones have no id saved
      if (kind === "contract" || isContractNote) to = isSeller ? "/seller/contracts" : "/app/track";
      else if (kind === "payout") to = isSeller ? "/seller/transactions" : "/app/transactions";
      else to = isSeller ? "/seller/deliveries" : id ? `/app/tracking/${id}` : "/app/track";
    } else if (n.type === "kyc") to = isSeller ? "/seller/verification" : null;
    if (to) navigate({ to: to as never });
  }
  const hasUnread = (notifications ?? []).some((n) => !n.read);

  return (
    <Page
      title="Notifications"
      back={backTo}
      right={
        hasUnread && (
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className={softPill + " shrink-0"}
          >
            <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
          </button>
        )
      }
    >
      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : isError ? (
        <ErrorState description="Couldn't load your notifications." onRetry={() => refetch()} />
      ) : !notifications?.length ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="News about your deals shows up here."
        />
      ) : (
        groupByRecency(notifications).map((g) => (
          <RowGroup key={g.title} title={g.title}>
            {g.items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className="-mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3.5 rounded-[16px] px-3 py-3.5 text-left transition-colors hover:bg-surface-2/70 sm:gap-4"
                >
                  <Circle icon={ICONS[n.type]} tone={n.read ? "plain" : "gold"} />
                  <span className="min-w-0">
                    <span className="block break-words text-[15px] font-semibold leading-snug">
                      {n.title}
                      {!n.read && <span className="sr-only"> (new)</span>}
                    </span>
                    <span className="mt-0.5 line-clamp-3 break-words text-[14px] leading-snug text-muted-foreground">
                      {n.body}
                    </span>
                  </span>
                  <span className="whitespace-nowrap pt-0.5 text-[13px] text-muted-foreground">
                    {when(n.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </RowGroup>
        ))
      )}
    </Page>
  );
}
