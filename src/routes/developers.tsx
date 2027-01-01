import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CodeSamples } from "@/components/zuno/checkout/CodeSamples";
import { CheckoutDemo } from "@/components/site/page/CheckoutDemo";
import { kes } from "@/components/site/page/kes";
import {
  Actions,
  FaqSection,
  GoldButton,
  Numbered,
  Page,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import { env } from "@/config/env";
import blur from "@/assets/pages/blur-parcel.webp";
import { useAuth } from "@/hooks/useAuth";
import { FEE_PERCENT, HALF_FEE_PERCENT, MIN_DEAL_KES, MIN_FEE_KES } from "@/lib/fees";

export const Route = createFileRoute("/developers")({
  head: () => ({
    meta: [
      { title: "Developers — add Zuno Escrow to your website" },
      {
        name: "description",
        content:
          "Add a ZUNO pay button to your online shop. Buyers pay by M-Pesa, we hold the money until the order arrives, then you get paid.",
      },
      { property: "og:title", content: "Developers — add Zuno Escrow to your website" },
      {
        property: "og:description",
        content: "One button on your shop. Buyers pay by M-Pesa and their money is held until the order arrives.",
      },
    ],
  }),
  component: Developers,
});

const STEPS = [
  {
    title: "Get a test key",
    body: "Open a seller account, go to Developers and make a test key. No money moves with it.",
  },
  {
    title: "Paste the button",
    body: "Copy the code below into your page and put in your price and item name.",
  },
  {
    title: "Go live",
    body: "Verify your ID, make a live key and swap it in. Real M-Pesa payments start from there.",
  },
];

const CALLS: [string, string][] = [
  [
    "POST /v1/checkout/sessions",
    "Makes a checkout and answers with session_id and checkout_url. Send amount and item_name. You can add item_description, api_ref, redirect_url, buyer_name, buyer_phone and buyer_email.",
  ],
  [
    "GET /v1/checkout/sessions/{session_id}/status",
    "Tells you if a checkout is OPEN, PAID or EXPIRED. A checkout stays open for 24 hours.",
  ],
  [
    "POST /v1/deals/{transaction_id}/ship",
    "Marks a paid order as sent. It needs your secret key and a tracking_number, or a photo of the courier receipt sent as receipt.",
  ],
];

const EVENTS: [string, string][] = [
  ["escrow.funded", "The buyer has paid and we're holding the money. Send the order now."],
  ["escrow.shipped", "The order was marked as sent."],
  ["escrow.completed", "The money is going to the seller."],
  ["escrow.disputed", "The buyer reported a problem, so the money is frozen."],
  ["escrow.refunded", "The money is going back to the buyer."],
];

const QUESTIONS = [
  {
    q: "What does it cost?",
    a: `${FEE_PERCENT}% of the price, with a smallest fee of ${kes(MIN_FEE_KES)}. The buyer pays ${HALF_FEE_PERCENT}% and you pay ${HALF_FEE_PERCENT}%. There is no setup or monthly fee.`,
  },
  {
    q: "What is the smallest order?",
    a: `${kes(MIN_DEAL_KES)}. Prices are in whole Kenyan shillings.`,
  },
  {
    q: "Do my buyers need a ZUNO account?",
    a: "No. They pay with their name, M-Pesa number and email. We email them a private link to follow the order, release the money or report a problem.",
  },
  {
    q: "When do I get paid?",
    a: "When the buyer confirms the order is right. If they say nothing after it arrives, the money is released when their checking time ends.",
  },
  {
    q: "Can someone change the price in the button?",
    a: "The price in a web page can be changed by whoever is looking at it. Check the amount in our message before you send anything, or make the checkout on your server, where nobody can touch it.",
  },
  {
    q: "What if my server is down when you send a message?",
    a: "We try five more times over about 14 hours. You can see every message and its result on your Developers page.",
  },
];

function Developers() {
  const { user } = useAuth();
  const seller = user?.role === "seller";
  const actions = (
    <Actions>
      <GoldButton to={seller ? "/seller/developers" : "/auth/signup"}>
        {seller ? "Open your keys" : "Get your keys"}
      </GoldButton>
      {!user && <TextLink to="/seller/developers">I have a seller account</TextLink>}
    </Actions>
  );

  return (
    <Page>
      <Room
        photo={blur}
        title={
          <>
            Add ZUNO to
            <br /> your website.
          </>
        }
      >
        <p className="max-w-[44ch]">
          Put one button on your shop. Buyers pay by <span className="whitespace-nowrap">M-Pesa</span>, we
          hold the money until the order arrives, then you get paid.
        </p>
        {actions}
      </Room>

      <section className="b-wrap mt-16 grid gap-10 lg:mt-24 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-20">
        <div>
          <h2 className="b-h2 max-w-[14ch]">Try it like a buyer</h2>
          <p className="mt-5 max-w-[44ch] text-[18px] leading-[1.6] text-muted-foreground">
            Tap the button to see what your buyers see. It's only a demo, so no money moves and no
            phone rings.
          </p>
        </div>
        <CheckoutDemo />
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[18ch]">Three steps to your first payment</h2>
        <Numbered items={STEPS} cols="md:grid-cols-3" />
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 mb-10 max-w-[18ch] lg:mb-14">Copy the code</h2>
        <CodeSamples publicKey="zuno_pk_test_..." />
      </section>

      <Reference
        title="What your server can ask us"
        intro={
          <>
            Every address starts with <Code>{env.apiBaseUrl}</Code>. Send your key as{" "}
            <Code>Authorization: Bearer zuno_sk_...</Code>. Keep the secret key on
            your server. Only the public key belongs in a web page.
          </>
        }
        rows={CALLS}
      />
      <Reference
        title="What we tell your server"
        intro={
          <>
            Add a webhook address to your key and we send a signed message when something changes.
            Check it with the Webhook code above.
          </>
        }
        rows={EVENTS}
      />

      <FaqSection title="Good to know" items={QUESTIONS} />

      <section className="b-wrap mt-24 lg:mt-36">
        <div className="grid gap-8 rounded-[20px] bg-surface-2 p-7 sm:p-10 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-20 lg:p-16">
          <h2 className="b-h2 max-w-[16ch]">Start with a test key</h2>
          <div>
            <p className="max-w-[44ch] text-muted-foreground">
              You can build and try everything before you verify your ID.
            </p>
            {actions}
          </div>
        </div>
      </section>
    </Page>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="text-[0.95em] font-medium text-foreground [overflow-wrap:anywhere]">{children}</code>;
}

function Reference({
  title,
  intro,
  rows,
}: {
  title: string;
  intro: ReactNode;
  rows: [string, string][];
}) {
  return (
    <section className="b-wrap mt-24 grid gap-8 lg:mt-36 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
      <div className="min-w-0">
        <h2 className="b-h2 max-w-[14ch]">{title}</h2>
        <p className="mt-5 max-w-[44ch] text-muted-foreground">{intro}</p>
      </div>
      <dl className="min-w-0 border-b border-border">
        {rows.map(([name, text]) => (
          <div key={name} className="border-t border-border py-5">
            <dt className="text-[17px]">
              <Code>{name}</Code>
            </dt>
            <dd className="mt-1.5 max-w-[62ch] text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
