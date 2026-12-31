import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { Circle, Field, Heading, Pills, inputClass, wideGold } from "@/components/zuno/dash/ui";
import { useNotifications, useSendNotification } from "@/hooks/queries/useNotifications";
import { errorMessage } from "@/lib/api/client";
import type { Notification } from "@/types/models";

export const Route = createFileRoute("/admin/notifications")({
  head: () => ({ meta: [{ title: "Announcements — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminNotifications />
    </AdminGate>
  ),
});

const ABOUT = {
  General: "system",
  Deals: "transaction",
  Disputes: "dispute",
  "Identity checks": "kyc",
} as const satisfies Record<string, Notification["type"]>;
type About = keyof typeof ABOUT;

// The API sends this to every active account at once; there is no way to pick people.
function AdminNotifications() {
  const { data: inbox, isLoading, isError, refetch } = useNotifications();
  const send = useSendNotification();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [about, setAbout] = useState<About>("General");
  const [ask, setAsk] = useState<Ask | null>(null);
  const ready = title.trim() !== "" && body.trim() !== "";

  const confirmSend = () =>
    setAsk({
      title: "Send this to everyone?",
      text: `Every buyer and seller with an active account gets "${title.trim()}". You can't take it back.`,
      confirm: "Send to everyone",
      run: () =>
        send.mutate(
          { title: title.trim(), body: body.trim(), type: ABOUT[about] },
          {
            onSuccess: () => {
              toast.success("Announcement sent.");
              setTitle("");
              setBody("");
            },
            onError: (e) => toast.error(errorMessage(e)),
          },
        ),
    });

  return (
    <AdminPage
      title="Announcements"
      intro="Send a message to everyone on ZUNO. It shows up in their notifications."
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-[14px] font-medium">What is it about?</p>
          <Pills
            label="What is it about?"
            items={Object.keys(ABOUT) as About[]}
            value={about}
            onChange={setAbout}
          />
        </div>
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Message">
          <textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className={inputClass}
          />
        </Field>
        <button
          type="button"
          disabled={!ready || send.isPending}
          onClick={confirmSend}
          className={wideGold}
        >
          {send.isPending ? "Sending…" : "Send to everyone"}
        </button>
      </div>

      <Heading>Your latest notifications</Heading>
      <div className="mt-3">
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState description="Couldn't load your notifications." onRetry={() => refetch()} />
        ) : !inbox?.length ? (
          <EmptyState icon={Bell} title="Nothing yet" />
        ) : (
          <ul>
            {inbox.slice(0, 8).map((n) => (
              <li key={n.id} className="flex items-start gap-4 py-3">
                <Circle icon={Bell} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-semibold leading-snug">{n.title}</p>
                  <p className="break-words text-[13px] leading-snug text-muted-foreground">
                    {n.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </AdminPage>
  );
}
