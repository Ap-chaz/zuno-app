import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { getAvatarInitial } from "@/lib/user-display";
import {
  BadgeCheck,
  Bell,
  CreditCard,
  HelpCircle,
  IdCard,
  Lock,
  LogOut,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { Figures, Initials, ListRow, Page, RowGroup, wideRed } from "@/components/zuno/dash/ui";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { useTransactions } from "@/hooks/queries/useTransactions";

export const Route = createFileRoute("/app/account")({
  head: () => ({ meta: [{ title: "Account — ZUNO" }] }),
  component: Account,
});

function Account() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const { data: transactions } = useTransactions();
  const navigate = useNavigate();
  const completedDeals = (transactions ?? []).filter((t) => t.status === "Completed").length;

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out.");
    navigate({ to: "/" });
  };

  return (
    <Page title={t("account_title")} back="/app">
      <div className="flex items-center gap-4">
        <Initials>{getAvatarInitial(user)}</Initials>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[17px] font-semibold leading-tight tracking-[-0.02em]">
            <span className="truncate">{user?.name ?? "Guest"}</span>
            {user?.kycStatus === "verified" && (
              <BadgeCheck className="h-5 w-5 shrink-0 text-gold" aria-label="Verified" />
            )}
          </p>
          <p className="truncate text-[14px] text-muted-foreground">
            {user?.phone ?? user?.email ?? "Not signed in"}
          </p>
        </div>
      </div>
      <div className="mb-10 mt-6">
        <Figures
          items={[
            [user?.trustScore ?? 0, t("home_trust_score")],
            [transactions?.length ?? 0, t("account_deals")],
            [completedDeals, t("account_completed")],
          ]}
        />
      </div>

      <RowGroup title="Your account">
        <ListRow
          icon={IdCard}
          label="Identity check"
          note={
            user?.kycStatus === "verified"
              ? "Verified"
              : user?.kycStatus === "pending"
                ? "Being checked"
                : "Not verified yet"
          }
          to="/app/verification"
        />
        <ListRow icon={User} label="Settings" to="/app/settings" />
        <ListRow icon={CreditCard} label="Your deals" to="/app/transactions" />
        <ListRow icon={Bell} label="Notifications" to="/app/notifications" />
        <ListRow icon={Lock} label="Change password" to="/auth/forgot" />
      </RowGroup>
      <RowGroup title="ZUNO">
        <ListRow icon={ShieldCheck} label="How SafePay protects you" to="/app/safepay" />
        <ListRow icon={HelpCircle} label="Help" to="/help" />
      </RowGroup>
      <button type="button" onClick={handleLogout} className={wideRed + " mt-10 sm:w-auto sm:px-8"}>
        <LogOut className="h-4 w-4" aria-hidden /> {t("account_log_out")}
      </button>
    </Page>
  );
}
