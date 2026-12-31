import { createFileRoute } from "@tanstack/react-router";
import {
  BadgeCheck,
  ChartNoAxesColumn,
  CircleHelp,
  Clock,
  Ellipsis,
  Inbox,
  Package,
  ShieldCheck,
  Smartphone,
  Store,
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
import { Takings, TopProducts } from "@/components/zuno/business/Takings";
import { SellerKycBanner, SellerKycWelcome } from "@/components/zuno/SellerKyc";
import { useBusiness, useBusinessOverview } from "@/hooks/queries/useBusiness";
import { useContracts } from "@/hooks/queries/useContracts";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { useAuth } from "@/hooks/useAuth";
import { useHideBalances } from "@/hooks/useHideBalances";
import { useLanguage } from "@/hooks/useLanguage";
import { displayDate, formatDateNairobi } from "@/lib/api/mappers";
import { useSellerTier } from "@/lib/seller-business-verification";
import type { Contract } from "@/services/contracts.service";
import { formatCurrency } from "@/services/transactions.service";
import type { Dispute, Transaction } from "@/types/models";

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
  const isBusiness = useSellerTier() === "verified";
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
      {isBusiness && <BusinessName />}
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
          ...(isBusiness
            ? [
                { icon: ChartNoAxesColumn, label: t("nav_sales"), to: "/seller/sales" },
                { icon: Users, label: t("quick_customers"), to: "/seller/customers" },
                { icon: Store, label: t("nav_business"), to: "/seller/business" },
                { icon: TriangleAlert, label: t("quick_report"), to: "/seller/disputes" },
                { icon: CircleHelp, label: t("quick_help"), to: "/seller/help" },
              ]
            : [
                { icon: TriangleAlert, label: t("quick_report"), to: "/seller/disputes" },
                { icon: Users, label: t("quick_customers"), to: "/seller/customers" },
                { icon: BadgeCheck, label: t("quick_level"), to: "/seller/verification" },
                { icon: ShieldCheck, label: t("quick_safepay"), to: "/seller/safepay" },
                { icon: CircleHelp, label: t("quick_help"), to: "/seller/help" },
              ]),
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

      {isBusiness && <BusinessSales />}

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

      {!isBusiness && <BusinessNote />}
    </DashPage>
  );
}

function BusinessName() {
  const { user } = useAuth();
  const { data } = useBusiness();
  return (
    <p className="mt-6 flex items-center gap-1.5 text-[17px] font-semibold leading-tight tracking-[-0.02em] lg:mt-8">
      <span className="truncate">{data?.business.name || user?.name}</span>
      <BadgeCheck className="h-5 w-5 shrink-0 text-gold" aria-label="Verified business" />
    </p>
  );
}

function BusinessSales() {
  const { data } = useBusinessOverview(30);
  return (
    <>
      <Section title="Last 30 days" link={{ to: "/seller/sales", label: "See sales" }}>
        <Takings days={30} />
      </Section>
      {!!data?.topProducts.length && (
        <Section title="What sells best">
          <TopProducts data={{ ...data, topProducts: data.topProducts.slice(0, 3) }} />
        </Section>
      )}
    </>
  );
}

function BusinessNote() {
  const { data } = useBusiness();
  if (!data) return null;
  const [label, title, cta] =
    data.status === "SUBMITTED"
      ? ["Your business is being checked", "We'll let you know soon."]
      : data.status === "REJECTED" || data.status === "REMOVED"
        ? ["Your business isn't verified", "See why and send it again.", "Fix details"]
        : ["Selling as a business?", "Get a badge buyers can trust.", "Verify business"];
  return (
    <Banner
      photo={blurParcel}
      label={label}
      title={title}
      cta={cta}
      to="/seller/verification"
    />
  );
}
