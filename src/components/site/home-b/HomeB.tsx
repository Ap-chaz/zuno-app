import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { FEE_PERCENT } from "@/lib/fees";
import { Link, type LinkProps } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleHelp,
  FileText,
  Handshake,
  Percent,
  RotateCcw,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { FactsMarquee } from "@/components/site/home/FactsMarquee";
import { VaultFlow } from "@/components/site/home/VaultFlow";
import { ChatCarousel } from "@/components/site/home-b/ChatCarousel";
import { DealRecord } from "@/components/site/home-b/DealRecord";
import { HeroFilm } from "@/components/site/home-b/HeroFilm";
import alvan from "@/assets/team-alvan.jpg";
import benson from "@/assets/team-benson.jpg";
import chris from "@/assets/team-chris.jpg";
import prince from "@/assets/team-prince.jpg";
import handoverPhoto from "@/assets/for-buyers-slide-2.jpg";
import sellerPhoto from "@/assets/for-sellers-slide-2.jpg";
import whatsapp from "@/assets/logos/whatsapp.svg";
import instagram from "@/assets/logos/instagram.svg";
import facebook from "@/assets/logos/facebook.svg";
import tiktok from "@/assets/logos/tiktok.svg";
import mpesa from "@/assets/logos/mpesa.svg";
import intasend from "@/assets/logos/intasend.png";

/* Option B: the homepage laid out much closer to Mollie's rhythm, with ZUNO's
   own name, colours, photos, copy and illustrations. Preview with /?look=b */

const LINKS: { to: LinkProps["to"]; label: string; icon: LucideIcon }[] = [
  { to: "/for-buyers", label: "Buying safely", icon: ShoppingBag },
  { to: "/for-sellers", label: "Selling safely", icon: Store },
  { to: "/how-it-works", label: "How escrow works", icon: Handshake },
  { to: "/pricing", label: "Pricing and fees", icon: Percent },
  { to: "/security", label: "Security", icon: ShieldCheck },
  { to: "/dispute-policy", label: "Disputes", icon: Scale },
  { to: "/refund-policy", label: "Refunds", icon: RotateCcw },
  { to: "/help", label: "Help", icon: CircleHelp },
];

/* Official marks, in their own colours. Only list payment methods checkout
   really offers: with IntaSend that is the M-Pesa prompt.
   Keep at least five here, or the loop is short enough to show one twice. */
const LOGOS = [
  { src: whatsapp, size: "h-14 lg:h-[72px]" },
  { src: mpesa, size: "h-16 lg:h-[84px]" },
  { src: instagram, size: "h-14 lg:h-[68px]" },
  { src: facebook, size: "h-14 lg:h-[68px]" },
  { src: intasend, size: "h-9 lg:h-12" },
  { src: tiktok, size: "h-14 lg:h-[68px]" },
];

const LEDGER = [
  ["Client funds kept apart from ZUNO's own money", "100%"],
  ["Timestamped audit trail on every deal", "Always on"],
  ["Encrypted in transit and at rest", "By default"],
];

function GoldLink({ to, children }: { to: LinkProps["to"]; children: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 font-medium text-[var(--gold-text)] underline decoration-1 underline-offset-[6px] hover:opacity-70"
    >
      {children} <ChevronRight className="h-4 w-4" />
    </Link>
  );
}

export function HomeB() {
  return (
    <div className="zuno-site zuno-b relative z-10 bg-background text-foreground">
      <HeroFilm />
      <FactsMarquee compact />

      <nav aria-label="Explore ZUNO" className="b-wrap">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-border bg-border lg:grid-cols-4">
          {LINKS.map((l) => (
            <li key={l.label} className="bg-background">
              <Link
                to={l.to}
                className="flex h-full items-center gap-3 px-4 py-5 text-[15px] transition-colors hover:bg-surface-2 sm:px-6 sm:text-[16px]"
              >
                <l.icon className="h-5 w-5 shrink-0" strokeWidth={1.5} />
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="b-wrap mt-24 grid grid-cols-1 gap-6 lg:mt-28 lg:grid-cols-2 lg:gap-8">
        <Reveal>
          <div className="flex h-[520px] flex-col overflow-hidden rounded-[16px] bg-surface-2 lg:h-[580px]">
            <div className="p-7 lg:p-10">
              <p className="label-mono text-muted-foreground">For buyers</p>
              <h2 className="b-h3 mt-4 max-w-[17ch]">Find it anywhere. Pay for it safely.</h2>
              <p className="mt-4">
                <GoldLink to="/for-buyers">See how buying works</GoldLink>
              </p>
            </div>
            <p className="sr-only">
              Agree a deal on WhatsApp, Instagram, Facebook or TikTok. Pay with M-Pesa, processed by
              IntaSend.
            </p>
            <div aria-hidden className="my-auto -rotate-6">
              <div className="marquee-track flex w-max">
                {[0, 1].flatMap((copy) =>
                  LOGOS.map((logo) => (
                    <span
                      key={`${copy}-${logo.src}`}
                      className="grid h-28 w-36 shrink-0 place-items-center lg:h-36 lg:w-48"
                    >
                      <img src={logo.src} alt="" className={"w-auto max-w-none " + logo.size} />
                    </span>
                  )),
                )}
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={80}>
          <div className="relative h-[520px] overflow-clip rounded-[16px] bg-[var(--room-navy)] text-white lg:h-[580px]">
            <img
              src={sellerPhoto}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-xl"
            />
            <div className="relative p-7 lg:p-10">
              <p className="label-mono text-white/80">For sellers</p>
              <h2 className="b-h3 mt-4 max-w-[17ch]">See the money before you ship</h2>
              <Link
                to="/for-sellers"
                className="mt-4 inline-flex items-center gap-1 font-medium text-primary underline decoration-1 underline-offset-[6px] hover:opacity-80"
              >
                See how selling works <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="b-wrap mt-6 lg:mt-8">
        <Reveal>
          <div className="rounded-[16px] bg-surface-2 px-5 py-14 text-center lg:py-20">
            <p className="label-mono text-muted-foreground">The vault</p>
            <h2 className="b-h2 mx-auto mt-4 max-w-[18ch]">
              One safe place between both sides of the deal
            </h2>
            <div className="-mx-3 mt-8 sm:mx-0 lg:mt-12">
              <VaultFlow />
            </div>
            <ul className="mx-auto mt-8 max-w-[590px] border-b border-border">
              {[
                "The buyer pays in, and the seller sees it's real",
                "The seller ships while ZUNO holds the money",
                "The buyer confirms, and the seller is paid",
              ].map((t) => (
                <li key={t} className="border-t border-border py-4">
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-10">
              <GoldLink to="/how-it-works">Read the full step-by-step</GoldLink>
            </p>
          </div>
        </Reveal>
      </section>

      <section className="mt-24 lg:mt-32">
        <Reveal>
          <DealRecord />
        </Reveal>
      </section>

      <section className="mt-28 lg:mt-44">
        <Reveal className="b-wrap text-center">
          <p className="label-mono text-muted-foreground">Why it exists</p>
          <h2 className="b-h2 mx-auto mt-4 max-w-[20ch]">
            You&apos;ve seen these chats. They needed a vault.
          </h2>
        </Reveal>
        <ChatCarousel />
      </section>

      <section className="b-wrap mt-28 lg:mt-44">
        <Reveal>
          <div className="relative isolate overflow-clip rounded-[16px] bg-[var(--room-navy)] px-5 pb-8 pt-20 text-center text-white lg:pb-14 lg:pt-32">
            <img
              src={handoverPhoto}
              alt=""
              loading="lazy"
              className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover opacity-[0.38] blur-xl"
            />
            <h2 className="b-h2 mx-auto max-w-[18ch]">
              Don&apos;t trust the brand. Read the ledger.
            </h2>
            <p className="mx-auto mt-5 max-w-[50ch] text-white/85">
              ZUNO is pre-launch, so there are no testimonials to show you. Here is how it works
              instead, stated as plainly as we can.
            </p>
            <Link
              to="/security"
              className="mt-6 inline-flex items-center gap-1 font-medium text-primary underline decoration-1 underline-offset-[6px] hover:opacity-80"
            >
              Security and compliance <ChevronRight className="h-4 w-4" />
            </Link>
            <dl className="mx-auto mt-16 max-w-[780px] rounded-[14px] border border-white/15 bg-black/30 px-5 text-left backdrop-blur-md sm:px-7 lg:mt-28">
              {LEDGER.map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between gap-6 border-t border-white/10 py-4 first:border-t-0"
                >
                  <dt>{k}</dt>
                  <dd className="shrink-0 font-mono text-[14px] text-white/85">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
      </section>

      <section className="b-wrap mt-28 text-center lg:mt-36">
        <Reveal>
          <div className="flex justify-center -space-x-2">
            {[
              [alvan, "50% 20%", "Alvan"],
              [benson, "50% 8%", "Benson"],
              [prince, "50% 20%", "Prince"],
              [chris, "60% 12%", "Chris"],
            ].map(([src, pos, name]) => (
              <img
                key={name}
                src={src}
                alt={name}
                loading="lazy"
                className="h-14 w-14 rounded-full border-2 border-background object-cover"
                style={{ objectPosition: pos }}
              />
            ))}
          </div>
          <h2 className="b-h2 mt-6">Talk to the people building it</h2>
          <p className="mx-auto mt-4 max-w-[44ch] text-muted-foreground">
            Your money is a serious thing to ask about. Message us and one of us will answer.
          </p>
          <div className="mx-auto mt-14 grid max-w-[960px] gap-8 text-left sm:grid-cols-3">
            {[
              { t: "WhatsApp", d: "+254 714 637 437", href: "https://wa.me/254714637437" },
              { t: "Email", d: SUPPORT_EMAIL, href: SUPPORT_MAILTO },
            ].map((c) => (
              <a key={c.t} href={c.href} className="border-l border-border pl-5 hover:opacity-70">
                <span className="block text-[20px]">{c.t}</span>
                <span className="mt-1 block text-[15px] text-muted-foreground">{c.d}</span>
              </a>
            ))}
            <Link to="/help" className="border-l border-border pl-5 hover:opacity-70">
              <span className="block text-[20px]">Help centre</span>
              <span className="mt-1 block text-[15px] text-muted-foreground">Common questions</span>
            </Link>
          </div>
        </Reveal>
      </section>

      <section className="b-wrap mt-28 pb-24 lg:mt-36 lg:pb-32">
        <Reveal>
          <div className="grid gap-12 rounded-[16px] bg-surface-2 p-7 sm:p-10 lg:grid-cols-[1.9fr_1fr] lg:py-20">
            <div>
              <h2 className="b-h2 max-w-[17ch]">Protect your next deal with ZUNO</h2>
              <p className="mt-8">
                <GoldLink to="/auth/signup">Create an account</GoldLink>
              </p>
            </div>
            <div className="self-start border-l border-border pl-6 lg:mt-3">
              <p className="text-[20px]">{FEE_PERCENT}% per deal</p>
              <p className="mt-1 text-[15px] text-muted-foreground">
                Split equally between buyer and seller.
              </p>
              <Link
                to="/pricing"
                className="mt-4 inline-flex items-center gap-1 font-medium underline decoration-1 underline-offset-[6px] hover:opacity-70"
              >
                <FileText className="h-4 w-4" strokeWidth={1.5} /> See pricing
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
