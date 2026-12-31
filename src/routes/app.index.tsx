import { createFileRoute } from "@tanstack/react-router";
import {
  CirclePlay,
  Clock,
  Ellipsis,
  Package,
  Plus,
  ReceiptText,
  ScanLine,
  ShieldCheck,
  Store,
  TriangleAlert,
  Truck,
} from "lucide-react";
import blurMarket from "@/assets/pages/blur-market.webp";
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
import { isHeld, isOpenDispute, liveFirst, statusWords } from "@/components/zuno/dash/deals";
import { useContracts } from "@/hooks/queries/useContracts";
import { useDisputes } from "@/hooks/queries/useDisputes";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { useHideBalances } from "@/hooks/useHideBalances";
import { useLanguage } from "@/hooks/useLanguage";
import { displayDate, formatDateNairobi } from "@/lib/api/mappers";
import { formatCurrency } from "@/services/transactions.service";
import type { Dispute, Transaction } from "@/types/models";

export const Route = createFileRoute("/app/")({
  head: () => ({ meta: [{ title: "Home — ZUNO" }] }),
  component: Home,
});

/** The home page shows a preview only; the full list lives on /app/transactions. */
const PREVIEW = 6;
const MAX_CARDS = 5;

/** Deals waiting on the buyer, most urgent first. */
function buyerCards(
  deals: Transaction[],
  disputes: Dispute[],
  money: (n: number) => string,
): DashCard[] {
  const price = (t?: Transaction) => (t ? money(t.buyerPays ?? t.amount) : undefined);
  const problems = disputes.filter(isOpenDispute).map((d): DashCard => {
    const deal = deals.find((t) => t.id === d.transactionId);
    return {
      id: `d${d.id}`,
      icon: TriangleAlert,
      tone: "red",
      title: "Problem reported",
      line: deal?.item ?? "Your order",
      note: "The money is frozen",
      figure: price(deal),
      to: "/app/dispute/$id",
      params: { id: d.id },
    };
  });
  const card = (t: Transaction, title: string, note?: string): DashCard => ({
    id: t.id,
    icon: statusIcon[t.status],
    tone: "gold",
    title,
    line: t.item,
    note,
    figure: price(t),
    to: "/app/tracking/$id",
    params: { id: t.id },
  });
  const having = (status: Transaction["status"]) => deals.filter((t) => t.status === status);
  return [
    ...problems,
    ...having("Inspection").map((t) =>
      card(
        t,
        "Check and approve",
        t.inspectionEndsAt && `Before ${formatDateNairobi(t.inspectionEndsAt, true)}`,
      ),
    ),
    ...having("Pending").map((t) => ({
      ...card(t, "Pay to start"),
      to: "/app/pay",
      params: undefined,
      search: { tx: t.id },
    })),
    ...having("In transit").map((t) => card(t, "Has it arrived?")),
  ];
}

function Home() {
  const { mask } = useHideBalances();
  const { t } = useLanguage();
  const { data, isLoading, isError, refetch } = useTransactions();
  const { data: disputes = [] } = useDisputes();
  const { data: contracts = [] } = useContracts();

  const deals = data ?? [];
  const held = deals.filter(isHeld);
  const total = held.reduce((sum, d) => sum + (d.buyerPays ?? d.amount), 0);
  const waiting = contracts.filter(
    (c) => c.viewerRole === "buyer" && c.status === "SELLER_REVIEWING",
  );
  const waitingOnMe = buyerCards(deals, disputes, (n) => mask(formatCurrency(n)));
  const extra = waitingOnMe.length - MAX_CARDS;
  const figure = (value: string) => (isLoading ? "…" : isError ? "–" : value);

  return (
    <DashPage>
      <DashHeader side="buyer" />
      <HomePanel
        label={t("home_protected_in_escrow")}
        value={figure(mask(formatCurrency(total)))}
        title={t("quick_title")}
        items={[
          { icon: Plus, label: t("quick_new_deal"), to: "/app/new-escrow" },
          { icon: ReceiptText, label: t("quick_your_deals"), to: "/app/transactions" },
          { icon: Truck, label: t("quick_track"), to: "/app/track" },
          { icon: Store, label: t("quick_sellers"), to: "/app/sellers" },
          { icon: TriangleAlert, label: t("quick_report"), to: "/app/disputes" },
          { icon: ScanLine, label: t("quick_scan"), to: "/app/scan" },
          { icon: ShieldCheck, label: t("quick_safepay"), to: "/app/safepay" },
          { icon: CirclePlay, label: t("quick_demo"), to: "/app/demo" },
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
                  line: "See every deal waiting on you",
                  to: "/app/transactions",
                },
              ]
            : []),
        ]}
      />

      <Section
        title={t("home_your_deals")}
        link={{ to: "/app/transactions", label: t("home_see_all") }}
      >
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : isError ? (
          <ErrorState description="Couldn't load your deals." onRetry={() => refetch()} />
        ) : deals.length + waiting.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No deals yet"
            description="Agree a price with a seller, then start your first deal."
          />
        ) : (
          <ul>
            {waiting.map((c) => (
              <DealRow
                key={`c${c.id}`}
                item={c.itemName}
                icon={Clock}
                detail={formatDateNairobi(c.createdAt)}
                status="Waiting for the seller to answer"
                amount={mask(formatCurrency(c.amount))}
                to="/app/track"
              />
            ))}
            {liveFirst(deals)
              .slice(0, PREVIEW)
              .map((d) => (
                <DealRow
                  key={d.id}
                  item={d.item}
                  icon={statusIcon[d.status]}
                  detail={displayDate(d.date)}
                  status={statusWords(d, "buyer")}
                  amount={mask(formatCurrency(d.buyerPays ?? d.amount))}
                  to="/app/tracking/$id"
                  params={{ id: d.id }}
                />
              ))}
          </ul>
        )}
      </Section>

      <Banner
        photo={blurMarket}
        label="Sellers"
        title="Know who you're buying from."
        cta="Find a seller"
        to="/app/sellers"
      />
    </DashPage>
  );
}
