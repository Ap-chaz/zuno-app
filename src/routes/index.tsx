import { FEE_PERCENT } from "@/lib/fees";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check, RadioTower, Scale, ScrollText, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { ChapterMark } from "@/components/site/home/ChapterMark";
import { ChatScrap, type ChatLine } from "@/components/site/home/ChatScrap";
import { FactsMarquee } from "@/components/site/home/FactsMarquee";
import { Principles } from "@/components/site/home/Principles";
import { SellerGrid } from "@/components/site/home/SellerGrid";
import { VaultFlow } from "@/components/site/home/VaultFlow";
import { VaultSteps } from "@/components/site/home/VaultSteps";
import { WaitlistForm } from "@/components/site/home/WaitlistForm";
import { HomeB } from "@/components/site/home-b/HomeB";
import { HomeC } from "@/components/site/home-c/HomeC";
import { LookSwitcher, type Look } from "@/components/site/LookSwitcher";
import { siteFacts } from "@/lib/seo";
import handoverPhoto from "@/assets/for-buyers-slide-2.jpg";

export const Route = createFileRoute("/")({
  // Local design comparison: "/" is the chosen design (Option B), and in
  // development "/?look=a" and "/?look=c" show the other two.
  validateSearch: (s: Record<string, unknown>): { look?: Look } =>
    s.look === "a" || s.look === "b" || s.look === "c" ? { look: s.look } : {},
  head: () => ({
    meta: [
      { title: "Zuno Escrow — Hold the money. Not the risk." },
      {
        name: "description",
        content:
          "Zuno Escrow holds your M-Pesa payment when you buy online in Kenya. The seller is paid only after your order arrives and you confirm it.",
      },
      { property: "og:title", content: "Zuno Escrow — Hold the money. Not the risk." },
      {
        property: "og:description",
        content:
          "Buy online in Kenya without the worry. We hold your M-Pesa payment until your order arrives.",
      },
    ],
    scripts: [{ type: "application/ld+json", children: siteFacts }],
  }),
  component: HomeSwitch,
});

function HomeSwitch() {
  const { look } = Route.useSearch();
  if (!import.meta.env.DEV) return <HomeB />;
  return (
    <>
      {look === "c" ? <HomeC /> : look === "a" ? <Home /> : <HomeB />}
      <LookSwitcher look={look ?? "b"} />
    </>
  );
}

function Home() {
  return (
    <>
      <Hero />
      <div className="zuno-site relative z-10 bg-background text-foreground">
        <FactsMarquee />
        <ChapterProblem />
        <ChapterSolution />
        <ChapterVault />
        <ChapterPrinciples />
        <ChapterSellers />
        <ChapterProof />
        <ChapterBegin />
      </div>
    </>
  );
}

/* ────────────────────────────────────────────────────────── */

// The hero video is designed to sit on a dark backdrop (a soft dark
// vignette lets it read clearly). It stays this fixed dark color even
// though the rest of the marketing site is light-only, so the video
// never gets washed out by the light theme background.
const HERO_DARK_BG = "oklch(0.16 0.035 265)";

function Hero() {
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <section className="zuno-site relative overflow-hidden text-center">
      {/* Spacer: reserves scroll height in normal flow, since the pinned
          layer below is `fixed` and removed from flow. */}
      <div aria-hidden className="h-[100svh]" />

      {/* Pinned layer: stays locked to the viewport while every chapter
          after Hero (wrapped as relative z-10 in Home()) scrolls up and
          covers it — video + headline never move, exactly like the
          reference site's hero. */}
      <div
        className="fixed inset-0 z-0 flex h-[100svh] flex-col justify-center overflow-hidden py-24"
        style={{ backgroundColor: HERO_DARK_BG }}
      >
        {!videoFailed && (
          <video
            aria-hidden
            autoPlay
            muted
            playsInline
            preload="auto"
            onError={() => setVideoFailed(true)}
            onTimeUpdate={(e) => {
              // Manually restart just before the true end, instead of relying
              // on the native `loop` attribute — Chrome has a small decode
              // hitch right at the native loop boundary; restarting slightly
              // early (already-buffered) avoids that visible freeze.
              const v = e.currentTarget;
              if (v.duration && v.duration - v.currentTime < 0.2) {
                v.currentTime = 0;
              }
            }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: "50% 45%" }}
          >
            <source src="/videos/hero-v3.mp4" type="video/mp4" />
          </video>
        )}

        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: videoFailed
              ? undefined
              : `linear-gradient(180deg, color-mix(in oklab, ${HERO_DARK_BG} 35%, transparent), color-mix(in oklab, ${HERO_DARK_BG} 72%, transparent))`,
            backgroundImage: videoFailed
              ? "radial-gradient(55% 45% at 50% 30%, color-mix(in oklab, var(--color-primary) 16%, transparent), transparent 70%)"
              : undefined,
          }}
        />
        {videoFailed && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.35]"
              style={{
                backgroundImage:
                  "radial-gradient(color-mix(in oklab, var(--color-primary) 60%, transparent) 1px, transparent 1.5px)",
                backgroundSize: "26px 26px",
                maskImage: "radial-gradient(60% 50% at 50% 35%, black, transparent 75%)",
                WebkitMaskImage: "radial-gradient(60% 50% at 50% 35%, black, transparent 75%)",
              }}
            />
            <div
              aria-hidden
              className="absolute left-1/2 top-[28%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
              style={{
                animation: "zuno-pulse 2.6s ease-in-out infinite",
                boxShadow:
                  "0 0 70px 35px color-mix(in oklab, var(--color-primary) 35%, transparent)",
              }}
            />
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                aria-hidden
                className="absolute left-1/2 top-[28%] h-1.5 w-1.5 rounded-full bg-primary/80"
                style={{
                  offsetPath: "path('M0 0 m -90 0 a 90 90 0 1 0 180 0 a 90 90 0 1 0 -180 0')",
                  animation: `zuno-particle 5s linear ${i * 1.7}s infinite`,
                }}
              />
            ))}
          </>
        )}

        <div className="relative mx-auto max-w-[1000px] px-6 lg:px-8">
          {/* CSS-only entrance: the headline must not wait for JavaScript. */}
          <div className="hero-enter">
            <h1 className="text-editorial-xl mx-auto text-white">
              Hold the <span className="text-primary">money</span>.
              <br /> Not the risk.
            </h1>
            <p className="mx-auto mt-6 max-w-[52ch] text-balance text-body-lg text-white/85">
              A neutral escrow account for marketplace, social, and DM deals. Money sits in a
              segregated ZUNO vault — the seller can't touch it until you confirm the item arrived.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/auth/signup"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-medium text-primary-foreground transition-transform hover:opacity-95 active:scale-[0.98]"
              >
                Get Started <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/how-it-works"
                className="inline-flex h-12 items-center gap-2 px-4 text-[15px] font-medium text-white underline underline-offset-4 hover:text-primary"
              >
                See how escrow works
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 01 — THE PROBLEM. Four plain-spoken cards, then a
   plain statement that bridges into the solution.     */

function ChapterProblem() {
  const tiles: { lines: ChatLine[]; note: string; title: string; body: string }[] = [
    {
      lines: [{ from: "me", text: "Sent the 12,000. Shipping today?" }],
      note: "Last seen 3 days ago",
      title: "Send money, then hope",
      body: "Full payment goes to a stranger before anything ships. If the parcel never comes, there's no chargeback — just a screenshot war.",
    },
    {
      lines: [
        { from: "them", text: "Have you sold to anyone I know?" },
        { from: "me", text: "You'll have to trust me" },
      ],
      note: "New chat",
      title: "Every deal starts from zero",
      body: "No shared record either side can point to. Trust gets rebuilt from scratch in every single chat thread.",
    },
    {
      lines: [
        { from: "me", text: "I can ship this afternoon" },
        { from: "them", text: "How do I know you're real?" },
      ],
      note: "Seen",
      title: "Honest sellers look risky too",
      body: "From the buyer's side, a legitimate seller and a scammer are indistinguishable — so good sellers lose sales for a stranger's crimes.",
    },
    {
      lines: [
        { from: "me", text: "It never arrived" },
        { from: "them", text: "I sent it. Not my problem" },
      ],
      note: "Blocked",
      title: "Disputes have no referee",
      body: "When something goes wrong, it's two people arguing in a DM. Nobody neutral is holding the money — or the facts.",
    },
  ];
  return (
    <section className="relative bg-background py-24 lg:py-40">
      <div className="mx-auto max-w-[1240px] px-6 lg:px-8">
        <Reveal className="max-w-[640px]">
          <ChapterMark n={1} title="The problem" />
          <h2 className="text-editorial-lg mt-6 max-w-[20ch]">
            Commerce moved into chat. Trust never followed it there.
          </h2>
        </Reveal>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:mt-20">
          {tiles.map((t, i) => (
            <Reveal key={t.title} delay={(i % 2) * 70}>
              <div className="flex h-full flex-col rounded-[16px] bg-surface-2 p-7 lg:p-9">
                <ChatScrap lines={t.lines} note={t.note} />
                <h3 className="text-editorial-sm mt-10">{t.title}</h3>
                <p className="mt-2 max-w-[46ch] text-muted-foreground">{t.body}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <p className="text-editorial-md mt-20 max-w-[24ch] lg:ml-auto lg:mt-32">
            The deal doesn't need more trust. It needs a third place for the money to sit.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 02 — THE SOLUTION. Dark room: the two sides of every deal
   on the left, the money's route between them on the right.     */

function ChapterSolution() {
  const sides = [
    {
      title: "I'm buying",
      body: "Pay a seller you've never met without wiring money on hope. Fund the ZUNO vault, track the deal, and only release funds once the item actually arrives.",
      to: "/for-buyers",
      cta: "See how buying works",
    },
    {
      title: "I'm selling",
      body: "Start the deal on ZUNO instead of sharing your bank details. Buyers pay because the money is protected, and you ship knowing the payout is already secured.",
      to: "/for-sellers",
      cta: "See how selling works",
    },
  ] as const;

  return (
    <section
      className="relative overflow-hidden py-24 text-white lg:py-40"
      style={{ background: "var(--room-navy)" }}
    >
      <div className="relative mx-auto max-w-[1240px] px-6 lg:px-8">
        <Reveal>
          <ChapterMark n={2} title="The solution" />
          <h2 className="text-editorial-lg mt-6 max-w-[18ch] text-white">
            The neutral place both sides of a deal can trust.
          </h2>
        </Reveal>

        <div className="mt-14 grid items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div className="order-2 lg:order-1">
            {sides.map((s, i) => (
              <Reveal key={s.title} delay={60 + i * 60}>
                <div className="border-t border-white/15 py-8 lg:py-10">
                  <h3 className="text-editorial-md">{s.title}</h3>
                  <p className="mt-3 max-w-[46ch] text-white/70">{s.body}</p>
                  <Link
                    to={s.to}
                    className="mt-5 inline-flex items-center gap-1.5 font-medium text-white underline underline-offset-4 hover:text-primary"
                  >
                    {s.cta} <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={120} className="order-1 lg:order-2">
            <div className="rounded-[16px] bg-surface-2 px-2 py-6 sm:px-6">
              <VaultFlow />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 03 — HOW IT WORKS. Three moves, lit up by scroll.      */

function ChapterVault() {
  return (
    <section className="relative overflow-hidden bg-background py-24 lg:py-40">
      <div className="mx-auto max-w-[1240px] px-6 lg:px-8">
        <Reveal>
          <ChapterMark n={3} title="How it works" />
          <h2 className="text-editorial-lg mt-6 max-w-[20ch]">
            Three moves. The money is never in the wrong hands.
          </h2>
          <p className="mt-5 max-w-[56ch] text-body-lg text-muted-foreground">
            ZUNO sits between buyer and seller as the temporary custodian of the funds. Each side
            can see exactly where the money is, at every moment. The {FEE_PERCENT}% fee is split
            between buyer and seller.
          </p>
        </Reveal>

        <VaultSteps />

        <Reveal className="relative mt-4">
          <img
            src={handoverPhoto}
            alt="A buyer taking a parcel from a courier at her front door"
            width={1600}
            height={1064}
            loading="lazy"
            decoding="async"
            className="h-[340px] w-full rounded-[16px] object-cover object-[50%_30%] sm:h-[480px] lg:h-[620px]"
          />
          <p className="absolute bottom-4 left-4 flex items-center gap-3 rounded-full bg-[var(--room-navy)] py-3 pl-3 pr-5 text-sm font-medium text-white sm:bottom-6 sm:left-6">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-4 w-4" strokeWidth={2.5} />
            </span>
            Delivery confirmed. Funds released.
          </p>
        </Reveal>

        <Reveal delay={120}>
          <Link
            to="/how-it-works"
            className="mt-12 inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:opacity-70"
          >
            Read the full step-by-step <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 04 — PRINCIPLES. The heading stays put while the list moves. */

function ChapterPrinciples() {
  return (
    <section className="relative bg-background py-24 lg:py-40">
      <div className="mx-auto grid max-w-[1240px] gap-12 px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:px-8">
        <Reveal className="lg:sticky lg:top-32 lg:self-start">
          <ChapterMark n={4} title="Principles" />
          <h2 className="text-editorial-lg mt-6 max-w-[14ch]">
            Rules that hold for every single deal.
          </h2>
        </Reveal>
        <Reveal delay={80}>
          <Principles />
        </Reveal>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 05 — FOR SELLERS.                                      */

function ChapterSellers() {
  return (
    <section className="relative bg-background pb-24 lg:pb-40">
      <div className="mx-auto max-w-[1240px] px-6 lg:px-8">
        <Reveal>
          <ChapterMark n={5} title="For sellers" />
          <h2 className="text-editorial-lg mt-6 max-w-[20ch]">
            Win the buyers who were about to walk away.
          </h2>
        </Reveal>
        <SellerGrid />
        <Reveal delay={80}>
          <Link
            to="/for-sellers"
            className="mt-10 inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:opacity-70"
          >
            More about selling with ZUNO <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CHAPTER 06 — THE PROOF. Ledger rows, not cards: mono figures,
   right-aligned, hairline rules — the audit-trail idea made
   literal in the layout itself.                                 */

function LedgerRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof ShieldCheck;
}) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-border py-6">
      <div className="flex items-center gap-3">
        {Icon ? <Icon className="h-5 w-5 shrink-0" strokeWidth={1.5} /> : null}
        <span className="text-[17px]">{label}</span>
      </div>
      <span className="shrink-0 font-mono text-[15px] text-muted-foreground">{value}</span>
    </div>
  );
}

function ChapterProof() {
  return (
    <section className="relative bg-background py-24 lg:py-40">
      <div className="mx-auto max-w-[1240px] px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <Reveal className="lg:sticky lg:top-28 lg:self-start">
            <ChapterMark n={6} title="The proof" />
            <h2 className="text-editorial-lg mt-6 max-w-[16ch]">
              We won't ask you to trust the brand. Read the ledger.
            </h2>
            <p className="mt-5 text-muted-foreground">
              ZUNO is pre-launch, so instead of manufacturing testimonials, here's the mechanism
              itself — stated as plainly as we can put it.
            </p>
            <p className="mt-5 text-sm text-muted-foreground">
              ZUNO operates under Kenyan consumer protection and payment services frameworks and is
              progressing toward CBK Payment Service Provider licensing. Status and licensing
              partner disclosed on request — see{" "}
              <Link
                to="/security"
                className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
              >
                Security &amp; compliance
              </Link>
              .
            </p>
          </Reveal>

          <Reveal delay={80}>
            <div>
              <LedgerRow
                icon={ShieldCheck}
                label="Funds segregated from ZUNO's operating account"
                value="100%"
              />
              <LedgerRow
                icon={ScrollText}
                label="Timestamped audit trail on every transaction"
                value="Always on"
              />
              <LedgerRow
                icon={RadioTower}
                label="TLS in transit · encrypted at rest"
                value="By default"
              />
              <LedgerRow
                icon={Scale}
                label="Disputes reviewed by a human, evidence-first"
                value="Not automatic"
              />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────────────── */
/* CLOSE — Night sky with a gold horizon, and the waitlist.       */

function ChapterBegin() {
  return (
    <section
      className="relative isolate overflow-hidden py-28 text-center text-white lg:py-40"
      style={{ background: "var(--room-navy)" }}
    >
      <div aria-hidden className="starfield -z-10" />
      <div aria-hidden className="starfield starfield-far -z-10" />
      <div aria-hidden className="gold-horizon absolute inset-0 -z-10" />
      <div className="relative mx-auto max-w-[720px] px-6">
        <Reveal>
          <h2 className="text-editorial-xl text-white">Stop taking the leap of faith.</h2>
          <p className="mx-auto mt-5 max-w-[48ch] text-body-lg text-white/80">
            ZUNO opens to a small group of buyers and sellers first. Join the list to get in early,
            or create your account now.
          </p>
          <WaitlistForm />
          <Link
            to="/auth/signup"
            className="mt-6 inline-flex items-center gap-1 text-[15px] font-medium text-white underline underline-offset-4 hover:text-primary"
          >
            Create an account <ArrowRight className="h-4 w-4" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
