import { Reveal } from "@/components/site/Reveal";
import sellerPhoto from "@/assets/for-sellers-slide-2.jpg";

const CARD = "flex h-full flex-col overflow-hidden rounded-[16px] p-7 lg:p-9";

export function SellerGrid() {
  return (
    <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3">
      <Reveal className="sm:col-span-2">
        <img
          src={sellerPhoto}
          alt="A market trader smiling at her phone beside crates of tomatoes"
          width={1600}
          height={1052}
          loading="lazy"
          decoding="async"
          className="h-[300px] w-full rounded-[16px] object-cover object-[50%_35%] sm:h-[420px] lg:h-[480px]"
        />
      </Reveal>

      <Reveal delay={70} className="sm:col-span-2 lg:col-span-1">
        <div className={CARD + " bg-[var(--room-navy)] text-white lg:h-[480px]"}>
          <h3 className="text-editorial-sm">Every order in one place.</h3>
          <p className="mt-2 text-white/70">
            Amounts, status and history for each deal, without scrolling back through chats.
          </p>
          <div className="relative mt-8 h-[300px] lg:h-auto lg:flex-1">
            <img
              src="/marquee/phone-mockup-escrow.png"
              alt="ZUNO app home screen showing money protected in escrow, active orders and recent transactions"
              loading="lazy"
              decoding="async"
              draggable={false}
              className="absolute inset-x-0 top-0 mx-auto w-full max-w-[270px] select-none"
            />
          </div>
        </div>
      </Reveal>

      {[
        {
          title: "See the money before you ship.",
          body: "The buyer funds the vault first. You pack the parcel knowing the payment is already held for this deal.",
        },
        {
          title: "Keep your bank details private.",
          body: "Send a ZUNO deal, not an account number.",
        },
        {
          title: "Sell where you already sell.",
          body: "WhatsApp, Instagram, Facebook or TikTok. Start the deal on ZUNO when they're ready to pay.",
        },
      ].map((c, i) => (
        <Reveal
          key={c.title}
          delay={i * 70}
          className={i === 0 ? "sm:col-span-2 lg:col-span-1" : ""}
        >
          <div className={CARD + " bg-surface-2 lg:min-h-[260px] lg:justify-between"}>
            <h3 className="text-editorial-sm max-w-[16ch]">{c.title}</h3>
            <p className="mt-4 text-muted-foreground">{c.body}</p>
          </div>
        </Reveal>
      ))}
    </div>
  );
}
