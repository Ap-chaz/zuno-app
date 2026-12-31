import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { getAvatarInitial } from "@/lib/user-display";
import {
  BadgeCheck,
  Bell,
  ChartNoAxesColumn,
  Code,
  FileText,
  HelpCircle,
  IdCard,
  LogOut,
  ShieldCheck,
  Store,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { sellerShare } from "@/components/zuno/dash/deals";
import { Figures, Initials, ListRow, Page, RowGroup, wideRed } from "@/components/zuno/dash/ui";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { currency } from "@/lib/zuno-data";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { useSellerTier } from "@/lib/seller-business-verification";
import type { SellerVerificationTier } from "@/types/models";

export const Route = createFileRoute("/seller/account")({
  head: () => ({ meta: [{ title: "Account — ZUNO Seller" }] }),
  component: SellerAccount,
});

function SellerAccount() {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const tier = useSellerTier();
  const { data: txs } = useTransactions();
  const { data: disputes = [] } = useDisputes();
  const deals = (txs ?? []).filter((x) => x.status === "Completed" || x.status === "Resolved");
  const earnedTotal = deals.reduce((sum, x) => sum + sellerShare(x, disputes), 0);

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out.");
    navigate({ to: "/" });
  };

  return (
    <Page title={t("account_title")} back="/seller">
      <div className="flex items-center gap-4">
        <Initials>{getAvatarInitial(user)}</Initials>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[17px] font-semibold leading-tight tracking-[-0.02em]">
            <span className="truncate">{user?.name ?? "Seller"}</span>
            {tier === "verified" && (
              <BadgeCheck className="h-5 w-5 shrink-0 text-gold" aria-label="Verified business" />
            )}
          </p>
          <p className="truncate text-[14px] text-muted-foreground">{user?.phone ?? user?.email}</p>
        </div>
      </div>
      <div className="mb-10 mt-6">
        <Figures
          wideFirst
          items={[
            [currency(earnedTotal), "Earned"],
            [deals.length, deals.length === 1 ? "Deal done" : "Deals done"],
            [user?.trustScore ? user.trustScore.toFixed(1) : "New", "Rating"],
          ]}
        />
      </div>

      <RowGroup title="Your shop">
        <ListRow
          icon={IdCard}
          label="Verification"
          note={LEVEL_NOTE[tier]}
          to="/seller/verification"
        />
        {tier === "verified" && (
          <>
            <ListRow
              icon={Store}
              label="Your business"
              note="What buyers read, and your social media"
              to="/seller/business"
            />
            <ListRow
              icon={ChartNoAxesColumn}
              label="Sales"
              note="Charts and monthly statements"
              to="/seller/sales"
            />
          </>
        )}
        <ListRow icon={Wallet} label="Payouts" to="/seller/transactions" />
        <ListRow icon={Users} label="Customers" to="/seller/customers" />
        <ListRow
          icon={Code}
          label="Developers"
          note="Pay button, keys and code for your website"
          to="/seller/developers"
        />
      </RowGroup>
      <RowGroup title="Your account">
        <ListRow icon={User} label="Settings" to="/seller/settings" />
        <ListRow icon={Bell} label="Notifications" to="/seller/notifications" />
      </RowGroup>
      <RowGroup title="ZUNO">
        <ListRow icon={ShieldCheck} label="How SafePay protects you" to="/seller/safepay" />
        <ListRow icon={HelpCircle} label="Help" to="/seller/help" />
        <ListRow icon={FileText} label="Terms" href="/terms" />
      </RowGroup>
      <button type="button" onClick={handleLogout} className={wideRed + " mt-10 sm:w-auto sm:px-8"}>
        <LogOut className="h-4 w-4" aria-hidden /> {t("account_log_out")}
      </button>
    </Page>
  );
}

const LEVEL_NOTE: Record<SellerVerificationTier, string> = {
  verified: "Verified business, deals up to Ksh 1,000,000",
  pending: "Being checked, usually under 24 hours",
  flagged: "Needs another look",
  unverified: "See your level and how to move up",
};
