import { createFileRoute } from "@tanstack/react-router";
import {
  BadgeCheck,
  CircleHelp,
  Clock,
  Ellipsis,
  Inbox,
  Package,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import blurParcel from "@/assets/pages/blur-parcel.webp";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import {
  Banner,
  Cards,
  DashHeader,
  DashPage,
  DealRow,
  HomePanel,
  Section,
  statusIcon,
  type DashCard,
} from "@/components/zuno/dash/parts";
import {
  isHeld,
  isOpenDispute,
  liveFirst,
  sellerShare,
  statusWords,
} from "@/components/zuno/dash/deals";
import { SellerKycBanner, SellerKycWelcome } from "@/components/zuno/SellerKyc";
import { useContracts } from "@/hooks/queries/useContracts";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { useHideBalances } from "@/hooks/useHideBalances";
import { useLanguage } from "@/hooks/useLanguage";
import { displayDate, formatDateNairobi, parseAnyDate } from "@/lib/api/mappers";
import { useSellerTier } from "@/lib/seller-business-verification";
import type { Contract } from "@/services/contracts.service";
import { formatCurrency } from "@/services/transactions.service";
import type { Dispute, SellerVerificationTier, Transaction } from "@/types/models";

export const Route = createFileRoute("/seller/")({
  head: () => ({ meta: [{ title: "Seller Dashboard — ZUNO" }] }),
  component: SellerHome,
});

/** The home page shows a preview only; the full lists live on Orders and Payouts. */
const PREVIEW = 6;
const MAX_CARDS = 4;

const receives = (t: Transaction) => t.sellerReceives ?? t.amount;
const sum = (list: Transaction[], of: (t: Transaction) => number) =>
  list.reduce((n, t) => n + of(t), 0);

/** Deals waiting on the seller, most urgent first. */
function sellerCards(
  deals: Transaction[],
  disputes: Dispute[],
  contracts: Contract[],
  money: (n: number) => string,
): DashCard[] {
  return [
    ...disputes.filter(isOpenDispute).map((d): DashCard => {
      const deal = deals.find((t) => t.id === d.transactionId);
      return {
        id: `d${d.id}`,
        icon: TriangleAlert,
        tone: "red",
        title: "Reply to a problem",
        line: deal?.item ?? "One of your orders",
        note: "The money is frozen",
        figure: deal && money(receives(deal)),
        to: "/seller/dispute/$id",
        params: { id: d.id },
      };
    }),
    ...deals
      .filter((t) => t.status === "Funded" || t.status === "Protected")
      .map((t): DashCard => ({
        id: t.id,
        icon: Truck,
        tone: "gold",
        title: "Paid. Ship it",
        line: t.item,
        figure: money(receives(t)),
        to: "/seller/deliveries",
      })),
    ...contracts
      .filter((c) => c.viewerRole === "seller" && c.status === "SELLER_REVIEWING")
      .map((c): DashCard => ({
        id: `c${c.id}`,
        icon: Inbox,
        tone: "gold",
        title: "New request",
        line: c.itemName,
        note: `Answer before ${formatDateNairobi(c.expiresAt, true)}`,
        figure: money(c.amount),
        to: "/seller/contracts",
      })),
  ];
}

function SellerHome() {
  const tier = useSellerTier();
  const { mask } = useHideBalances();
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useTransactions();
  const { data: disputes = [] } = useDisputes();
  const { data: contracts = [] } = useContracts();

  const deals = data ?? [];
  const finished = deals.filter((d) => sellerShare(d, disputes) > 0);
  const share = (d: Transaction) => sellerShare(d, disputes);
  const figure = (value: string) => (isLoading ? "…" : isError ? "–" : value);
  const money = (n: number) => figure(mask(formatCurrency(n)));
  const paid = finished.filter((d) => d.payoutStatus === "paid");
  const coming = finished.filter((d) => d.payoutStatus !== "paid");
  const sales = (list: Transaction[]) =>
    figure(`${list.length} ${list.length === 1 ? "sale" : "sales"}`);
  const waitingOnMe = sellerCards(deals, disputes, contracts, (n) => mask(formatCurrency(n)));
  const extra = waitingOnMe.length - MAX_CARDS;

  return (
    <DashPage>
      <DashHeader side="seller" />
      <SellerKycBanner />
      <SellerKycWelcome />

      <HomePanel
        label={t("seller_in_vault")}
        value={money(sum(deals.filter(isHeld), receives))}
        title={t("quick_title")}
        items={[
          { icon: Truck, label: t("quick_ship"), to: "/seller/deliveries" },
          { icon: Inbox, label: t("quick_requests"), to: "/seller/contracts" },
          { icon: Wallet, label: t("quick_payouts"), to: "/seller/transactions" },
          { icon: TriangleAlert, label: t("quick_report"), to: "/seller/disputes" },
          { icon: Users, label: t("quick_customers"), to: "/seller/customers" },
          { icon: BadgeCheck, label: t("quick_level"), to: "/seller/verification" },
          { icon: ShieldCheck, label: t("quick_safepay"), to: "/seller/safepay" },
          { icon: CircleHelp, label: t("quick_help"), to: "/seller/help" },
        ]}
      />

      <Cards
        label={t("home_needs_you")}
        items={[
          ...waitingOnMe.slice(0, MAX_CARDS),
          ...(extra > 0
            ? [
                {
                  id: "more",
                  icon: Ellipsis,
                  tone: "plain" as const,
                  title: `${extra} more`,
                  line: "See every order waiting on you",
                  to: "/seller/deliveries",
                },
              ]
            : []),
          {
            id: "coming",
            icon: Clock,
            tone: "plain",
            title: "Payout on its way",
            line: sales(coming),
            figure: money(sum(coming, share)),
            to: "/seller/transactions",
          },
          {
            id: "paid",
            icon: Smartphone,
            tone: "plain",
            title: "Paid to you",
            line: sales(paid),
            figure: money(sum(paid, share)),
            to: "/seller/transactions",
          },
        ]}
      />

      {tier === "verified" && finished.length > 0 && (
        <SalesByDay deals={finished} share={share} mask={mask} />
      )}

      <Section
        title={t("home_your_deals")}
        link={{ to: "/seller/deliveries", label: t("home_see_all") }}
      >
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState description="Couldn't load your deals." onRetry={() => refetch()} />
        ) : deals.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No sales yet"
            description="When a buyer sends you a deal, it appears here."
          />
        ) : (
          <ul>
            {liveFirst(deals)
              .slice(0, PREVIEW)
              .map((d) => (
                <DealRow
                  key={d.id}
                  item={d.item}
                  icon={statusIcon[d.status]}
                  detail={displayDate(d.date)}
                  status={statusWords(d, "seller")}
                  amount={mask(formatCurrency(d.status === "Resolved" ? share(d) : receives(d)))}
                  earned={share(d) > 0}
                  to={
                    d.status === "Pending" || isHeld(d)
                      ? "/seller/deliveries"
                      : "/seller/transactions"
                  }
                />
              ))}
          </ul>
        )}
      </Section>

      <BusinessNote tier={tier} />
    </DashPage>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Verified business sellers only: what each day of the week has brought in so far. */
function SalesByDay({
  deals,
  share,
  mask,
}: {
  deals: Transaction[];
  share: (t: Transaction) => number;
  mask: (text: string) => string;
}) {
  const totals = DAYS.map((_, i) =>
    sum(
      deals.filter((d) => (parseAnyDate(d.date).getDay() + 6) % 7 === i),
      share,
    ),
  );
  const max = Math.max(1, ...totals);
  return (
    <Section title="Sales by day of the week">
      <ul className="grid h-52 grid-cols-7 gap-2 rounded-[16px] bg-surface-2 p-5 sm:gap-4">
        {totals.map((n, i) => (
          <li
            key={DAYS[i]}
            title={mask(formatCurrency(n))}
            className="flex min-w-0 flex-col justify-end gap-2 text-center text-[12px] text-muted-foreground"
          >
            <span className="sr-only">{mask(formatCurrency(n))}</span>
            <span
              aria-hidden
              className={
                "mx-auto w-full max-w-10 rounded-t-[4px] " + (n ? "bg-primary" : "bg-foreground/15")
              }
              style={{ height: n ? `${Math.max(4, (n / max) * 80)}%` : "2px" }}
            />
            {DAYS[i]}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function BusinessNote({ tier }: { tier: SellerVerificationTier }) {
  if (tier === "verified") return null;
  const note = {
    unverified: ["Selling as a business?", "Get a badge buyers can trust."],
    pending: ["Your business is being checked", "We'll let you know soon."],
    flagged: ["We couldn't confirm your business", "Check your details and try again."],
  }[tier];
  return (
    <Banner
      photo={blurParcel}
      label={note[0]}
      title={note[1]}
      cta={tier === "pending" ? undefined : tier === "flagged" ? "Fix details" : "Verify business"}
      to="/seller/verification"
    />
  );
}
