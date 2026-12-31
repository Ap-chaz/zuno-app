import { calculateFlatFee, FEE_PERCENT } from "@/lib/fees";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Reveal } from "@/components/site/Reveal";
import { WaitlistForm } from "@/components/site/home/WaitlistForm";
import { FeeSlider } from "@/components/site/home-c/FeeSlider";
import { Moves } from "@/components/site/home-c/Moves";
import { VaultHero } from "@/components/site/home-c/VaultHero";
import coins from "@/assets/c/coins.webp";

/* Option C: Revolut's structure and restraint, with ZUNO's own logo, colours,
   typeface, copy and rendered pictures. Preview with /?look=c */

const CHAT = [
  { me: true, text: "Is the jacket still available?" },
  { me: false, text: "Yes, 3,500. Can you pay first?" },
  { me: true, text: "I'll pay through ZUNO" },
  { me: false, text: "Perfect, I'll ship today" },
];

const UPDATES = [
  ["KES 3,500 is in the vault", "Safe to ship"],
  ["Parcel delivered", "Waiting for the buyer"],
  [
    "You've been paid",
    `KES ${calculateFlatFee(3500).sellerPayout.toLocaleString("en-KE")} is yours`,
  ],
];

const FACTS = [
  ["Kept apart", "Client funds sit separately from ZUNO's own money."],
  ["On the record", "Every step of a deal is timestamped, for both sides."],
  ["Encrypted", "Your details are protected in transit and at rest."],
  ["Judged by people", "Disputes are reviewed by a person, starting with the evidence."],
];

export function HomeC() {
  return (
    <div className="zuno-site zuno-c relative bg-background text-foreground">
      <p className="c-strip absolute inset-x-0 top-0 z-20 grid h-10 place-items-center px-4 text-[14px] font-medium">
        <span>
          Opening to a small first group.{" "}
          <a href="#join" className="underline underline-offset-4">
            Join the list
          </a>
        </span>
      </p>

      <VaultHero />

      <section className="c-wrap py-24 lg:py-32">
        <Reveal className="mb-10 text-center lg:mb-12">
          <h2 className="c-h1">You make the last move</h2>
        </Reveal>
        <Moves />
      </section>

      <section className="c-wrap grid gap-5 lg:grid-cols-2">
        <Reveal>
          <div className="flex h-full min-h-[600px] flex-col rounded-[28px] bg-[var(--c-mist)] p-7 sm:p-10">
            <h2 className="c-h2 max-w-[12ch]">Start in any chat</h2>
            <p className="mt-4 max-w-[38ch] text-[17px] leading-relaxed text-muted-foreground">
              WhatsApp, Instagram, Facebook, TikTok. Find it wherever you like, and settle it here.
            </p>
            <div className="mt-auto flex flex-col gap-2 pt-12">
              {CHAT.map((c) => (
                <p
                  key={c.text}
                  className={
                    "w-fit max-w-[85%] rounded-[20px] px-5 py-3 text-[16px] " +
                    (c.me ? "self-end bg-foreground text-background" : "bg-white")
                  }
                >
                  {c.text}
                </p>
              ))}
            </div>
            <Link to="/for-buyers" className="c-btn mt-10 w-fit bg-foreground text-background">
              Buy with ZUNO
            </Link>
          </div>
        </Reveal>
        <Reveal delay={80}>
          <div className="flex h-full min-h-[600px] flex-col rounded-[28px] bg-primary p-7 sm:p-10">
            <h2 className="c-h2 max-w-[13ch]">Ship when the money&apos;s there</h2>
            <p className="mt-4 max-w-[38ch] text-[17px] leading-relaxed">
              No more screenshots of payments that never land. You see it in the vault first.
            </p>
            <ul className="mt-auto space-y-2 pt-12">
              {UPDATES.map(([a, b]) => (
                <li key={a} className="flex items-center gap-4 rounded-[20px] bg-white px-5 py-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground text-primary">
                    <Check className="h-5 w-5" strokeWidth={2.5} />
                  </span>
                  <span>
                    <span className="block text-[16px] font-semibold">{a}</span>
                    <span className="block text-[15px] text-muted-foreground">{b}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/for-sellers" className="c-btn mt-10 w-fit bg-foreground text-background">
              Sell with ZUNO
            </Link>
          </div>
        </Reveal>
      </section>

      <section className="mt-24 bg-[var(--room-navy)] text-white lg:mt-32">
        <div className="c-wrap grid items-center gap-12 py-20 lg:grid-cols-2 lg:py-32">
          <Reveal>
            <h2 className="c-h1 max-w-[9ch]">{FEE_PERCENT}%, split in half</h2>
            <p className="mt-6 max-w-[38ch] text-[18px] leading-relaxed text-white/80">
              One fee per deal, shared equally by buyer and seller. Slide to see what each side
              pays.
            </p>
            <Link to="/pricing" className="c-btn mt-8 bg-white text-[var(--room-navy)]">
              See pricing
            </Link>
          </Reveal>
          <Reveal delay={80}>
            <FeeSlider />
          </Reveal>
        </div>
      </section>

      <section className="c-wrap py-24 lg:py-32">
        <Reveal>
          <h2 className="c-h1 max-w-[14ch]">We&apos;re new. So check our work.</h2>
          <dl className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
            {FACTS.map(([t, d]) => (
              <div key={t} className="border-t border-foreground pt-5">
                <dt className="text-[20px] font-medium tracking-[-0.01em]">{t}</dt>
                <dd className="mt-2 text-[16px] leading-relaxed text-muted-foreground">{d}</dd>
              </div>
            ))}
          </dl>
          <Link to="/security" className="c-btn mt-12 bg-[var(--c-mist)]">
            Security and compliance
          </Link>
        </Reveal>
      </section>

      <section id="join" className="scroll-mt-20 px-3 pb-3 sm:px-5 sm:pb-5">
        <div className="relative isolate flex min-h-[640px] flex-col items-center overflow-hidden rounded-[28px] bg-[var(--room-navy)] px-5 pt-20 text-center text-white lg:min-h-[820px] lg:pt-28">
          <img
            src={coins}
            alt=""
            loading="lazy"
            className="absolute inset-0 -z-10 h-full w-full object-cover object-bottom"
          />
          <h2 className="c-h1 max-w-[14ch]">Be there when the vault opens</h2>
          <WaitlistForm />
          <Link
            to="/auth/signup"
            className="mt-6 text-[16px] font-medium underline underline-offset-4 hover:opacity-80"
          >
            Or create an account now
          </Link>
        </div>
      </section>
    </div>
  );
}
