import { useState } from "react";
import { ChevronRight, Users } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AdminPage, AskDialog, type Ask, dialogBox } from "@/components/zuno/dash/admin";
import {
  Initials,
  Lines,
  Notice,
  SearchBox,
  Tag,
  wideRed,
  wideSoft,
} from "@/components/zuno/dash/ui";
import {
  useAdminUsers,
  useSetListing,
  useSetRole,
  useSetTier,
  useSuspend,
  useUnsuspend,
} from "@/hooks/queries/useAdmin";
import { errorMessage } from "@/lib/api/client";
import type { AdminUser } from "@/services/admin.service";

const nameOf = (u: AdminUser) => u.businessName || u.name;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function AdminUsers({ role, title }: { role: "buyer" | "seller"; title: string }) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const {
    data: users,
    isLoading,
    isError,
    refetch,
  } = useAdminUsers(role, query.trim() || undefined);
  const shown = users?.find((u) => u.id === openId);

  return (
    <AdminPage title={title} intro="Tap an account to see its details or change it.">
      <SearchBox
        label="Search by name, phone or email"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="mt-6">
        {isLoading ? (
          <ListSkeleton rows={5} />
        ) : isError ? (
          <ErrorState description="Couldn't load the accounts." onRetry={() => refetch()} />
        ) : !users?.length ? (
          <EmptyState icon={Users} title="No accounts found" />
        ) : (
          <ul>
            {users.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(u.id)}
                  className="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-[16px] px-3 py-3.5 text-left transition-colors hover:bg-surface-2/70 sm:gap-4"
                >
                  <Initials>{initials(nameOf(u))}</Initials>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{nameOf(u)}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {u.phone}
                    </span>
                  </span>
                  {!u.active ? (
                    <Tag tone="red">Suspended</Tag>
                  ) : (
                    <span className="shrink-0 text-right text-[13px] leading-snug text-muted-foreground">
                      {u.role === "seller" && (
                        <span className="block">
                          {u.verified ? `Tier ${u.tier}` : "Not verified"}
                        </span>
                      )}
                      <span className="block">{count(u.dealCount, "deal")}</span>
                    </span>
                  )}
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={shown !== undefined} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className={dialogBox}>
          {shown && (
            <UserDetails
              u={shown}
              onAsk={(a) => {
                setOpenId(null);
                setAsk(a);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </AdminPage>
  );
}

function UserDetails({ u, onAsk }: { u: AdminUser; onAsk: (ask: Ask) => void }) {
  const suspend = useSuspend();
  const unsuspend = useUnsuspend();
  const setTier = useSetTier();
  const setListing = useSetListing();
  const setRole = useSetRole();
  const name = nameOf(u);
  // The box closes before the answer comes back, so these use promises, not per-call callbacks.
  const finish = (work: Promise<unknown>, done: string) =>
    void work.then(
      () => toast.success(done),
      (e: unknown) => toast.error(errorMessage(e)),
    );

  const rows: [string, string][] = [
    ["Phone", u.phone + (u.phoneVerified ? "" : " (not verified)")],
  ];
  if (u.email) rows.push(["Email", u.email]);
  if (u.businessName) rows.push(["Owner", u.name]);
  if (u.role === "seller")
    rows.push(["Level", `Tier ${u.tier}`], ["In the seller list", u.verified ? "Yes" : "No"]);
  rows.push(
    ["Identity check", u.verificationStatus.toLowerCase().replace(/_/g, " ")],
    ["Deals", String(u.dealCount)],
    ["Disputes", String(u.disputeCount)],
    ["Joined", day(u.createdAt)],
  );

  const askSuspend = () =>
    onAsk({
      title: `Suspend ${name}?`,
      text: "They won't be able to use ZUNO until it ends, or until you restore them.",
      confirm: "Suspend",
      danger: true,
      fields: [
        { name: "reason", label: "Reason", hint: "They will see this.", multiline: true },
        { name: "days", label: "For how many days?", initial: "30", numeric: true },
      ],
      check: (v) => {
        const days = Number(v.days);
        if (v.reason.trim().length < 5) return "Write a reason of at least 5 characters.";
        if (!Number.isInteger(days) || days < 1 || days > 365) return "Enter 1 to 365 days.";
      },
      run: (v) =>
        finish(
          suspend.mutateAsync({ id: u.id, reason: v.reason.trim(), days: Number(v.days) }),
          `${name} is suspended.`,
        ),
    });
  const askListing = () =>
    onAsk({
      title: u.verified ? `Hide ${name}?` : `Show ${name} to buyers?`,
      text: u.verified
        ? "Buyers will no longer see them in the list of verified sellers."
        : "Buyers will see them in the list of sellers. This only works once their identity check is approved.",
      confirm: u.verified ? "Hide" : "Show",
      run: () =>
        finish(
          setListing.mutateAsync({ id: u.id, listed: !u.verified }),
          u.verified ? `${name} is hidden.` : `${name} is now listed.`,
        ),
    });
  const askTier = () =>
    onAsk({
      title: `Move ${name} to Tier 2?`,
      text: "Tier 2 raises their limit to KES 1,000,000 a deal.",
      confirm: "Move to Tier 2",
      fields: [
        {
          name: "notes",
          label: "What did you check?",
          hint: "For example business registration and KRA PIN.",
          multiline: true,
        },
      ],
      check: (v) =>
        v.notes.trim().length < 5 ? "Write what you checked, in at least 5 characters." : undefined,
      run: (v) =>
        finish(
          setTier.mutateAsync({ id: u.id, tier: 2, notes: v.notes.trim() }),
          `${name} is now Tier 2.`,
        ),
    });
  const askRole = () => {
    const next = u.role === "buyer" ? "seller" : "buyer";
    onAsk({
      title: `Make ${name} a ${next}?`,
      text: `Their account changes to a ${next} account, with the ${next} pages.`,
      confirm: `Make ${next}`,
      run: () => finish(setRole.mutateAsync({ id: u.id, role: next }), `${name} is now a ${next}.`),
    });
  };

  return (
    <div>
      <DialogHeader className="pr-6 text-left">
        <DialogTitle className="break-words leading-snug">{name}</DialogTitle>
        <DialogDescription>{u.role === "seller" ? "Seller" : "Buyer"} account</DialogDescription>
      </DialogHeader>
      {!u.active && (
        <div className="mt-4">
          <Notice icon={Users} tone="red">
            Suspended{u.suspendedUntil ? ` until ${day(u.suspendedUntil)}` : ""}
            {u.suspensionReason ? `: ${u.suspensionReason}` : "."}
          </Notice>
        </div>
      )}
      <div className="mt-4">
        <Lines rows={rows} />
      </div>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        {u.role === "seller" && (
          <button type="button" onClick={askListing} className={wideSoft}>
            {u.verified ? "Hide from sellers" : "Show to buyers"}
          </button>
        )}
        {u.role === "seller" && u.tier === 1 && (
          <button type="button" onClick={askTier} className={wideSoft}>
            Move to Tier 2
          </button>
        )}
        <button type="button" onClick={askRole} className={wideSoft}>
          {u.role === "buyer" ? "Make seller" : "Make buyer"}
        </button>
        {u.active ? (
          <button type="button" onClick={askSuspend} className={wideRed}>
            Suspend
          </button>
        ) : (
          <button
            type="button"
            disabled={unsuspend.isPending}
            onClick={() => finish(unsuspend.mutateAsync(u.id), `${name} is restored.`)}
            className={wideSoft}
          >
            {unsuspend.isPending ? "Restoring…" : "Restore account"}
          </button>
        )}
      </div>
    </div>
  );
}
