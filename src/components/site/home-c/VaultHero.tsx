import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import hero from "@/assets/c/hero.webp";
import heroTall from "@/assets/c/hero-tall.webp";

/* A full-screen picture that closes down into a phone as you scroll.
   One number, --p (0 to 1), drives everything; the maths lives in styles.css
   under ".c-hero". Without motion it simply stays full-screen. */
export function VaultHero() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const travel = el.offsetHeight - window.innerHeight;
      const p = travel > 0 ? -el.getBoundingClientRect().top / (travel * 0.8) : 0;
      el.style.setProperty("--p", String(Math.min(1, Math.max(0, p))));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <section ref={ref} className="c-hero">
      <div className="c-hero-stage">
        <div className="c-hero-picture">
          <picture>
            <source media="(max-width: 63.99rem) and (max-aspect-ratio: 2/3)" srcSet={heroTall} />
            <img
              src={hero}
              alt="A navy ZUNO vault with a gold dial, between stacks of gold coins and two parcels"
              fetchPriority="high"
            />
          </picture>
        </div>

        <div className="c-hero-copy c-wrap text-white">
          <h1 className="c-display">
            Hold the money. <span className="block lg:inline">Not the risk.</span>
          </h1>
          <p className="mt-4 max-w-[34ch] text-[17px] leading-relaxed text-white/85 lg:mt-8">
            Pay someone you&apos;ve never met. ZUNO keeps the money until your item arrives.
          </p>
          <Link to="/auth/signup" className="c-btn mt-5 bg-white lg:mt-6 text-[var(--room-navy)]">
            Get started
          </Link>
        </div>

        <div className="c-hero-after c-wrap">
          <h2 className="c-h1 mx-auto max-w-[16ch] text-center">
            Paid in. <span className="block sm:inline">Not paid out.</span>
          </h2>
        </div>

        <div className="c-phone text-center text-white">
          <p className="text-[15px] font-medium text-white/80">In the vault</p>
          <p className="mt-1 whitespace-nowrap text-[38px] font-semibold leading-tight tracking-[-0.03em]">
            KES 12,000
          </p>
          <p className="mx-auto mt-3 w-fit rounded-full bg-white px-4 py-2 text-[14px] font-medium text-[var(--room-navy)]">
            Held until you confirm
          </p>
        </div>
      </div>
    </section>
  );
}
