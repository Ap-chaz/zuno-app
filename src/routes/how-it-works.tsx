import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import {
  Actions,
  Closing,
  FaqSection,
  GoldButton,
  Numbered,
  Page,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import { DealDemo } from "@/components/site/page/deal";
import { VaultFlow } from "@/components/site/home/VaultFlow";
import blur from "@/assets/pages/blur-handover.webp";
import courier from "@/assets/pages/courier.webp";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How Zuno Escrow works — step by step" },
      {
        name: "description",
        content:
          "Follow the money through ZUNO: deposit into a segregated vault, seller ships, buyer confirms, funds release. Plus the dispute path.",
      },
      { property: "og:title", content: "How Zuno Escrow works — step by step" },
      {
        property: "og:description",
        content: "Every state change in a ZUNO deal — what happens to the money, and when.",
      },
    ],
  }),
  component: HowItWorks,
});

const PROBLEM = [
  {
    title: "The buyer won't pay first",
    body: "They've never met the seller. Once the money is sent, there's no easy way to get it back.",
  },
  {
    title: "The seller won't ship first",
    body: "They've never met the buyer either. Once the item is gone, they may never be paid.",
  },
  {
    title: "So the deal dies in the chat",
    body: "Or one of them takes the risk and hopes. Neither is a good way to buy or sell.",
  },
];

const WITHOUT = [
  "The buyer pays the seller directly",
  "The seller sends a photo of a parcel",
  "If it goes wrong, you argue in chat",
];
const WITH = [
  "Both sides agree the terms in writing",
  "The money waits in the vault while the item travels",
  "The seller is paid after the buyer has checked it",
  "If it goes wrong, a person reviews the evidence",
];

const QUESTIONS = [
  {
    q: "What if the buyer never responds?",
    a: "After they mark the item as received, the money releases to the seller in 24 hours by default. If they never mark it, we message them 7 days after it was shipped, and the seller is paid 48 hours later unless they report a problem.",
  },
  {
    q: "Do both people need a ZUNO account?",
    a: "Yes. The buyer sends the deal and pays from their account. The seller accepts it and is paid through theirs.",
  },
  {
    q: "Can the seller see that I've paid?",
    a: "Yes. The deal shows the money is in the vault as soon as the payment is confirmed. They can't withdraw it.",
  },
  {
    q: "Does ZUNO deliver the item?",
    a: "No. The seller arranges delivery, and must add a tracking number or a photo of the courier receipt to the deal.",
  },
];

const CHECKS = [
  {
    title: "Identity",
    body: "A national ID check plus a selfie match. The person behind the account has to match the document.",
  },
  {
    title: "Business papers",
    body: "Registered businesses also send their company registration and tax documents, which we review before approving them.",
  },
  {
    title: "A status you can see",
    body: "Every seller shows as unverified, pending or verified. If one is flagged for abuse, you see that before you pay.",
  },
];

const DISPUTE = [
  ["Either side opens a dispute", "The vault freezes. Nobody can withdraw on their own."],
  ["Both sides add evidence", "Tracking, photos and chat logs all go into one case."],
  ["No proof of shipment within 48 hours", "The buyer gets a full refund."],
  ["ZUNO decides", "A person reviews both sides and gives the reasons in writing."],
];

function HowItWorks() {
  return (
    <Page>
      <Room
        photo={blur}
        title={
          <>
            Follow the money, <br />
            start to finish
          </>
        }
      >
        <p className="max-w-[44ch]">
          Here is exactly what happens between the moment a buyer pays and the moment the seller is
          paid. Both sides see the same thing at every step.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Get started</GoldButton>
          <TextLink to="/pricing">See pricing</TextLink>
        </Actions>
      </Room>

      <section className="b-wrap mt-16 lg:mt-24" aria-label="The ZUNO vault">
        <div className="rounded-[16px] bg-surface-2 px-2 py-8 sm:px-6 lg:py-12">
          <VaultFlow />
        </div>
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[17ch]">Someone has to go first, and nobody wants to</h2>
        <Numbered items={PROBLEM} cols="md:grid-cols-3" />
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[17ch]">With ZUNO, the money goes in the middle</h2>
        <div className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-[1fr_1.25fr]">
          <div className="rounded-[16px] bg-surface-2 p-7 sm:p-10">
            <h3 className="b-h3">Paying directly</h3>
            <List items={WITHOUT} />
          </div>
          <div className="rounded-[16px] bg-[var(--room-navy)] p-7 text-white sm:p-10">
            <h3 className="b-h3">Paying through ZUNO</h3>
            <List items={WITH} dark />
          </div>
        </div>
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <div className="mb-10 grid gap-5 lg:mb-14 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-20">
          <h2 className="b-h2 max-w-[16ch]">Walk through a deal yourself</h2>
          <p className="max-w-[46ch] text-muted-foreground">
            Six steps, from the first request to the payout. Tap a step and watch where the gold
            coin goes. That&apos;s the money.
          </p>
        </div>
        <DealDemo />
      </section>

      <section className="b-wrap mt-24 grid gap-10 lg:mt-36 lg:grid-cols-[1fr_1.25fr] lg:items-center lg:gap-20">
        <img
          src={courier}
          alt="A courier in gloves standing beside stacked parcels"
          width={1020}
          height={1080}
          loading="lazy"
          className="aspect-[4/3] w-full rounded-[16px] object-cover object-[50%_12%] lg:aspect-[5/6]"
        />
        <div>
          <h2 className="b-h2 max-w-[17ch]">Know who you&apos;re dealing with</h2>
          <p className="mt-5 max-w-[52ch] text-muted-foreground">
            Escrow protects the money. Verification tells you who is on the other side. Every seller
            starts unverified and is checked before they can accept escrow deals.
          </p>
          <dl className="mt-10 border-b border-border">
            {CHECKS.map((c) => (
              <div
                key={c.title}
                className="grid gap-1 border-t border-border py-5 sm:grid-cols-[11rem_1fr] sm:gap-6"
              >
                <dt className="font-medium">{c.title}</dt>
                <dd className="text-muted-foreground">{c.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <div className="grid gap-12 rounded-[16px] bg-surface-2 px-6 py-14 sm:px-10 lg:grid-cols-2 lg:gap-20 lg:p-20">
          <div>
            <h2 className="b-h2 max-w-[14ch]">If you disagree, the money stays put</h2>
            <p className="mt-5 max-w-[42ch] text-muted-foreground">
              Either side can open a dispute any time before the money is released.
            </p>
            <Link
              to="/dispute-policy"
              className="mt-6 inline-flex items-center gap-1 font-medium underline decoration-1 underline-offset-[6px] hover:opacity-80"
            >
              Read the dispute policy <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <ol className="rounded-[14px] bg-background px-6">
            {DISPUTE.map(([t, d]) => (
              <li key={t} className="border-t border-border py-5 first:border-t-0">
                <p className="font-medium">{t}</p>
                <p className="mt-1 text-[15px] text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <FaqSection title="Good to know" items={QUESTIONS} />

      <Closing
        title="Try it on your next deal"
        body="Agree the deal in chat as you always do. Use ZUNO for the part where money changes hands."
        cta="Get started"
        link={{ to: "/pricing", label: "See what it costs" }}
      />
    </Page>
  );
}

function List({ items, dark }: { items: string[]; dark?: boolean }) {
  return (
    <ul className="mt-8">
      {items.map((t) => (
        <li
          key={t}
          className={
            "border-t py-4 " + (dark ? "border-white/20" : "border-border text-muted-foreground")
          }
        >
          {t}
        </li>
      ))}
    </ul>
  );
}
