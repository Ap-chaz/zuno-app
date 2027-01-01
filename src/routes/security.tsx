import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BadgeCheck, Check, Equal, Lock } from "lucide-react";
import rider from "@/assets/pages/blur-rider.webp";
import {
  Actions,
  Closing,
  FaqSection,
  GoldButton,
  Page,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import { kes } from "@/components/site/page/kes";

export const Route = createFileRoute("/security")({
  head: () => ({
    meta: [
      { title: "Security & compliance — Zuno Escrow" },
      {
        name: "description",
        content:
          "How ZUNO handles funds, data and disputes: segregated trust account, TLS, encrypted-at-rest PII, and a written dispute policy.",
      },
      { property: "og:title", content: "Security & compliance — Zuno Escrow" },
      {
        property: "og:description",
        content:
          "Fund segregation, encryption, and the answers to the fears real users actually have.",
      },
    ],
  }),
  component: SecurityPage,
});

const QUESTIONS = [
  {
    q: "What if the seller never ships?",
    a: "The buyer opens a dispute and the funds stay in the vault. The seller has 48 hours to show proof of shipment. Without it, ZUNO refunds the buyer in full.",
  },
  {
    q: "What if ZUNO shuts down?",
    a: "Buyer funds are in a segregated trust account, not on ZUNO's balance sheet. If ZUNO paused operations tomorrow, the account would be reconciled and the money released to its rightful owners.",
  },
  {
    q: "Where exactly is my money held?",
    a: "In a segregated trust account with a licensed partner bank. It isn't mixed with ZUNO's operating funds, and every transaction leaves an audit trail.",
  },
  {
    q: "Can the other person see my payment details?",
    a: "No. Your details are encrypted and never shown publicly. The other person sees a masked reference instead.",
  },
  {
    q: "How long until funds release automatically?",
    a: "By default 24 hours after the buyer marks the item as received, unless they approve it sooner or report a problem. If they never mark it, we message them 7 days after shipping, and it releases 48 hours later. Both sides can see how long is left.",
  },
  {
    q: "Who resolves disputes?",
    a: "A ZUNO dispute analyst reviews the evidence from both sides and applies our published dispute policy. Every ruling comes with written reasons.",
  },
];

function SecurityPage() {
  return (
    <Page>
      <Room
        photo={rider}
        title={
          <>
            Is my money
            <br /> safe with you?
          </>
        }
      >
        <p className="max-w-[44ch]">
          It&apos;s the right question to ask anyone holding your money. Here is how ZUNO is built,
          and what happens when something goes wrong.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Get started</GoldButton>
          <TextLink to="/help">Ask us anything</TextLink>
        </Actions>
      </Room>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[16ch]">Five things that protect you</h2>
        <div className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-12 lg:gap-6">
          <Tile
            className="bg-surface-2 lg:col-span-7"
            title="Your money is kept apart"
            body="It sits in a client trust account, separate from ZUNO's own money. Every day the balance has to match the deals in escrow, to the cent."
          >
            <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-4">
              <Balance label="Deals in escrow" />
              <Equal aria-hidden className="mx-auto h-6 w-6" />
              <Balance label="Trust account" />
            </div>
          </Tile>

          <Tile
            className="bg-surface-2 lg:col-span-5"
            title="Your data is encrypted"
            body="TLS 1.2 or newer on every connection. Payment details, IDs and dispute uploads are stored with AES-256, and the keys are kept in a separate service."
          >
            <ul className="rounded-[14px] bg-background px-5">
              {["M-Pesa number", "National ID"].map((label) => (
                <li
                  key={label}
                  className="flex items-center justify-between gap-4 border-border py-4 not-first:border-t"
                >
                  <span className="whitespace-nowrap text-muted-foreground">{label}</span>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className="tracking-[0.2em]">
                      ••••••
                    </span>
                    <Lock aria-label="Encrypted" className="h-4 w-4" />
                  </span>
                </li>
              ))}
            </ul>
          </Tile>

          <Tile
            className="bg-surface-2 lg:col-span-5"
            title="Sellers are checked"
            body="Every seller starts unverified. You can see their status before you pay. Businesses also send registration and tax documents."
          >
            <div className="rounded-[14px] bg-background p-5">
              <p className="flex items-center gap-2 font-semibold">
                Example seller
                <BadgeCheck aria-hidden className="h-5 w-5 fill-primary" />
                <span className="ml-auto text-[15px] font-medium">Verified</span>
              </p>
              <ul className="mt-4 grid gap-2 text-muted-foreground">
                {["National ID checked", "Selfie matched to the ID"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <Check aria-hidden className="h-4 w-4 text-[var(--gold-text)]" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Tile>

          <Tile
            className="nav-on-dark bg-background text-foreground lg:col-span-7"
            title="We collect as little as we can"
            body="Only what we need to move money legally and settle disputes."
          >
            <ul className="text-[clamp(1.25rem,1rem+1vw,1.75rem)] font-semibold tracking-[-0.025em]">
              {[
                "We never sell your data",
                "No ad-targeting cookies",
                "Nothing shared beyond what regulators require",
              ].map((t) => (
                <li key={t} className="border-t border-white/20 py-4 last:pb-0">
                  {t}
                </li>
              ))}
            </ul>
          </Tile>

          <div className="grid gap-4 rounded-[20px] border border-border p-6 sm:p-8 lg:col-span-12 lg:grid-cols-[1fr_1.6fr] lg:gap-16 lg:p-10">
            <h3 className="b-h3 max-w-[15ch]">Where we stand with regulators</h3>
            <p className="max-w-[62ch] text-[17px] leading-[1.7] text-muted-foreground">
              ZUNO operates under Kenyan consumer protection and payment services frameworks and is
              progressing toward CBK Payment Service Provider licensing. We&apos;ll share our
              current status and licensing partner if you ask.
            </p>
          </div>
        </div>
      </section>

      <FaqSection title="Straight answers to real fears" items={QUESTIONS} />

      <Closing
        title="Still not sure? Ask us."
        body="Message us with any question about your money, before you pay anything. Or start with a small deal."
        cta="Get started"
        link={{ to: "/help", label: "Contact us" }}
      />
    </Page>
  );
}

function Tile({
  title,
  body,
  className,
  children,
}: {
  title: string;
  body: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <article className={"flex flex-col rounded-[20px] p-6 sm:p-8 lg:p-10 " + className}>
      <h3 className="b-h3">{title}</h3>
      <p className="mb-10 mt-3 max-w-[50ch] text-[17px] leading-[1.6] opacity-80">{body}</p>
      <div className="mt-auto">{children}</div>
    </article>
  );
}

function Balance({ label }: { label: string }) {
  return (
    <div className="rounded-[14px] bg-background p-5">
      <p className="text-[15px] text-muted-foreground">{label}, example</p>
      <p className="mt-1 text-[clamp(1.375rem,1.1rem+1vw,1.875rem)] font-semibold tabular-nums tracking-[-0.03em]">
        {kes(12000)}
      </p>
    </div>
  );
}
