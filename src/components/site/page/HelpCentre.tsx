import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { FEE_PERCENT, HALF_FEE_PERCENT, MIN_FEE_KES } from "@/lib/fees";
import { useState } from "react";
import { Search } from "lucide-react";
import { Faq, Page } from "@/components/site/page/parts";
import { SiteNav } from "@/components/site/SiteNav";
import { SiteFooter } from "@/components/site/SiteFooter";
import { WhatsAppFloat } from "@/components/site/WhatsAppFloat";

const TOPICS = [
  {
    title: "Paying",
    items: [
      {
        q: "How does ZUNO escrow work?",
        a: "The buyer pays into ZUNO and we hold the money. The seller sends the item, the buyer confirms it arrived, and then the seller is paid.",
      },
      {
        q: "How can I pay?",
        a: "By M-Pesa. You approve a prompt on your phone for the exact amount of the deal.",
      },
      {
        q: "What are the fees?",
        a: `${FEE_PERCENT}% of the agreed price, split equally: ${HALF_FEE_PERCENT}% from the buyer and ${HALF_FEE_PERCENT}% from the seller. The smallest fee is KES ${MIN_FEE_KES}. If the deal is refunded, there is no fee.`,
      },
      {
        q: "Is my money safe?",
        a: "Funds are held apart from ZUNO's own money, and every transaction leaves an audit trail.",
      },
    ],
  },
  {
    title: "Delivery and disputes",
    items: [
      {
        q: "What if my item never arrives?",
        a: "Open a dispute from the transaction before the money is released. The seller has 48 hours to show proof of shipment. Without it, you're refunded in full.",
      },
      {
        q: "What if I get the wrong item?",
        a: "Don't confirm delivery. Open a dispute and add photos. The money stays frozen while a person reviews it.",
      },
      {
        q: "How long does a refund take?",
        a: "Refunds go back to the M-Pesa number you paid with, usually within 1 to 5 business days.",
      },
      {
        q: "What if the buyer never confirms?",
        a: "Once the buyer marks the item as received, the money releases after 24 hours by default, unless they report a problem. If they never mark it, we message them 7 days after it was shipped, and the money releases 48 hours later unless they report a problem.",
      },
    ],
  },
  {
    title: "Your account",
    items: [
      {
        q: "How are sellers verified?",
        a: "With a national ID check and a selfie match. Registered businesses also send business documents, which we review.",
      },
      {
        q: "I forgot my password",
        a: "Choose Forgot password on the sign in page. We'll email you a code to set a new one.",
      },
    ],
  },
];

const CONTACT = [
  { t: "WhatsApp", d: "+254 714 637 437", href: "https://wa.me/254714637437" },
  { t: "Email", d: SUPPORT_EMAIL, href: SUPPORT_MAILTO },
];

export function HelpCentre() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const topics = TOPICS.map((t) => ({
    ...t,
    items: t.items.filter((i) => (i.q + " " + i.a).toLowerCase().includes(q)),
  })).filter((t) => t.items.length > 0);

  return (
    <div className="zuno-public flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <Page>
          <header className="b-wrap pb-14 pt-14 lg:pb-20 lg:pt-24">
            <h1 className="p-title">How can we help?</h1>
            <label className="mt-8 flex h-16 max-w-[620px] items-center gap-4 rounded-[14px] border border-border px-5 focus-within:border-foreground">
              <Search aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="sr-only">Search help</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search, for example: refund"
                className="h-full min-w-0 flex-1 bg-transparent text-[18px] outline-none placeholder:text-muted-foreground"
              />
            </label>
          </header>

          <div className="b-wrap space-y-16 lg:space-y-24">
            {topics.map((t) => (
              <section key={t.title} className="grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
                <h2 className="b-h3">{t.title}</h2>
                <Faq items={t.items} />
              </section>
            ))}
            {topics.length === 0 && (
              <p role="status" className="text-[18px]">
                Nothing matches &ldquo;{query.trim()}&rdquo;. Try another word, or message us below.
              </p>
            )}
          </div>

          <section className="b-wrap mt-24 lg:mt-36">
            <div className="grid gap-10 rounded-[16px] bg-surface-2 p-7 sm:p-10 lg:grid-cols-2 lg:gap-20 lg:p-16">
              <div>
                <h2 className="b-h2 max-w-[14ch]">Talk to a real person</h2>
                <p className="mt-4 max-w-[42ch] text-muted-foreground">
                  Message us and one of the team will answer. Please don&apos;t send passwords or
                  PINs. We will never ask for them.
                </p>
              </div>
              <ul className="self-center">
                {CONTACT.map((c) => (
                  <li key={c.t}>
                    <a
                      href={c.href}
                      className="flex flex-wrap items-baseline justify-between gap-x-6 border-t border-border py-5 hover:opacity-70"
                    >
                      <span className="text-[20px] font-medium">{c.t}</span>
                      <span className="text-muted-foreground">{c.d}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </Page>
      </main>
      <SiteFooter />
      <WhatsAppFloat />
    </div>
  );
}
