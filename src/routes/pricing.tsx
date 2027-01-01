import { SUPPORT_MAILTO } from "@/lib/support";
import { createFileRoute } from "@tanstack/react-router";
import { Laptop, Shirt, Smartphone } from "lucide-react";
import {
  Actions,
  Facts,
  FaqSection,
  GoldButton,
  Page,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import { kes } from "@/components/site/page/kes";
import market from "@/assets/pages/blur-market.webp";
import {
  calculateFlatFee,
  FEE_PERCENT,
  HALF_FEE_PERCENT,
  MIN_DEAL_KES,
  MIN_FEE_BELOW_KES,
  MIN_FEE_KES,
} from "@/lib/fees";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Zuno Escrow" },
      {
        name: "description",
        content: `Simple, flat ${FEE_PERCENT}% escrow fee, split evenly 50/50 between buyer (${HALF_FEE_PERCENT}%) and seller (${HALF_FEE_PERCENT}%). See what the buyer pays and the seller receives on real prices.`,
      },
      { property: "og:title", content: "Pricing — Zuno Escrow" },
      {
        property: "og:description",
        content: `Flat ${FEE_PERCENT}% fee split 50/50. No subscriptions. No hidden costs.`,
      },
    ],
  }),
  component: PricingPage,
});

const EXAMPLES = [
  { price: 1000, what: "Shoes, clothes, phone accessories", Icon: Shirt },
  { price: 10000, what: "Phones, tablets, watches", Icon: Smartphone },
  { price: 50000, what: "Laptops and cameras", Icon: Laptop },
];

function PricingPage() {
  return (
    <Page>
      <Room
        photo={market}
        title={
          <>
            One fee.
            <br /> {FEE_PERCENT}% per deal.
          </>
        }
      >
        <p className="max-w-[44ch]">
          The buyer pays half and the seller pays half. There is no subscription, and no fee if the
          deal is refunded.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Get started</GoldButton>
          <TextLink to="/how-it-works">See how it works</TextLink>
        </Actions>
      </Room>

      <section className="b-wrap mt-16 lg:mt-24">
        <Facts
          items={[
            {
              title: "Split down the middle",
              body: `Buyer and seller each cover ${HALF_FEE_PERCENT}%, so neither side carries the whole cost of a safe deal.`,
            },
            {
              title: "Free if it's refunded",
              body: "If the deal falls through or a dispute ends in a refund, ZUNO doesn't keep the fee.",
            },
            {
              title: "Nothing else to pay ZUNO",
              body: `No setup, monthly or withdrawal fees. Deals under ${kes(MIN_FEE_BELOW_KES)} pay our smallest fee, ${kes(MIN_FEE_KES)}, also shared equally.`,
            },
          ]}
        />
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[18ch]">What that looks like on real prices</h2>
        <ul className="mt-10 grid gap-4 md:grid-cols-3 lg:mt-14 lg:gap-6">
          {EXAMPLES.map(({ price: p, what, Icon }) => {
            const c = calculateFlatFee(p);
            return (
              <li key={p} className="flex flex-col rounded-[20px] bg-surface-2 p-6 lg:p-8">
                <Icon aria-hidden className="h-7 w-7" strokeWidth={1.5} />
                <p className="mt-12 text-muted-foreground lg:mt-20">{what}</p>
                <h3 className="mb-6 mt-1 text-[clamp(1.75rem,1.1rem+1.9vw,2.75rem)] leading-tight tracking-[-0.04em]">
                  {kes(p)}
                </h3>
                <dl className="mt-auto tabular-nums">
                  <Line label="Buyer pays" value={kes(c.buyerDeposit)} />
                  <Line label="Seller gets" value={kes(c.sellerPayout)} />
                  <Line label="ZUNO fee" value={kes(c.totalFeeAmount)} />
                </dl>
              </li>
            );
          })}
        </ul>
      </section>

      <FaqSection
        title="When the fee is taken"
        items={[
          {
            q: "When does the buyer pay their half?",
            a: "At the start, together with the price, when they pay into the vault by M-Pesa.",
          },
          {
            q: "When does the seller pay theirs?",
            a: "At the end. It comes out of the payout when the buyer approves the item and the money is released.",
          },
          {
            q: "What happens to the fee in a dispute?",
            a: "If the dispute is resolved in the buyer's favour, the fee is refunded with the rest of the money.",
          },
          {
            q: "What is the smallest deal?",
            a: `${kes(MIN_DEAL_KES)}. On that, the buyer pays ${kes(calculateFlatFee(MIN_DEAL_KES).buyerDeposit)} and the seller gets ${kes(calculateFlatFee(MIN_DEAL_KES).sellerPayout)}.`,
          },
          {
            q: "Does the fee cover delivery?",
            a: "No. Delivery is between the buyer and seller. Agree who pays for it before the deal is funded.",
          },
        ]}
      />

      <section className="b-wrap mt-24 lg:mt-36">
        <div className="grid gap-8 rounded-[20px] bg-surface-2 p-7 sm:p-10 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-20 lg:p-16">
          <h2 className="b-h2 max-w-[14ch]">Selling in volume, or running a shop?</h2>
          <div>
            <p className="max-w-[40ch] text-muted-foreground">
              Tell us roughly how many deals you do in a month.
            </p>
            <a
              href={SUPPORT_MAILTO}
              className="mt-7 inline-flex h-[52px] items-center rounded-full bg-primary px-7 font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90"
            >
              Email us about pricing
            </a>
          </div>
        </div>
      </section>
    </Page>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-t border-border py-3.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
