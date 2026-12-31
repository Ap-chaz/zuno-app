import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";

/* One ZUNO deal told in short shots, playing silently behind the headline.
   There is a wide cut and an upright one for phones; the navy tone is part of
   the files. The poster shows first, and stays for slow connections, data
   saving, and anyone who has turned animations off.
   Clips: mixkit.co (Mixkit Stock Video Free License: 41173, 42137, 42128,
   42130) and pixabay.com (Pixabay Content License: 275172, 201010, 136906 in
   Kigali, 154252 in Nairobi). */
const UPRIGHT = "(max-width: 39.99rem) and (orientation: portrait)";
const film = (cut: "wide" | "tall") => `/videos/zuno-deal-${cut}.mp4`;
const poster = (cut: "wide" | "tall") => `/videos/zuno-deal-${cut}.webp`;

function pickFilm() {
  const net = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  const speed = net?.effectiveType ?? "4g";
  const upright = window.matchMedia(UPRIGHT).matches;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || net?.saveData || speed.endsWith("2g")) return null;
  return film(upright ? "tall" : "wide");
}

export function HeroFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => setSrc(pickFilm()), []);

  // Plays only while it is on screen, unless the visitor paused it.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (paused) {
      v.pause();
      return;
    }
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    });
    seen.observe(v);
    return () => seen.disconnect();
  }, [src, paused]);

  return (
    <section data-dark-top className="p-2 sm:p-4">
      <div className="relative isolate flex h-[calc(100svh-5rem)] min-h-[560px] flex-col overflow-clip rounded-[24px] bg-[var(--room-navy)] text-white sm:h-[calc(100svh-8.5rem)] sm:rounded-[28px]">
        <picture>
          <source media={UPRIGHT} srcSet={poster("tall")} />
          <img
            src={poster("wide")}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-10 h-full w-full object-cover"
          />
        </picture>
        {src && (
          <video
            ref={video}
            src={src}
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden
            onPlaying={() => setShowing(true)}
            className="absolute inset-0 -z-10 h-full w-full object-cover transition-opacity duration-700"
            style={{ opacity: showing ? 1 : 0 }}
          />
        )}
        <div aria-hidden className="b-film-tone absolute inset-0 -z-10" />

        <div className="b-film-wrap hero-enter pt-28 lg:pt-32">
          <p className="b-pill w-fit px-4 py-2 text-[14px] font-medium">
            Escrow for deals that start in chat
          </p>
          <div className="mt-5 grid gap-6 lg:mt-6 lg:grid-cols-[1fr_340px] lg:gap-10">
            <h1 className="b-film-title">
              <span className="block text-white/70">We hold the money</span>
              <span className="block">until it arrives.</span>
            </h1>
            <div className="lg:pt-2">
              <p className="text-[17px] font-medium leading-[1.6] text-white/90">
                <span className="block">Pay into a ZUNO vault by M-Pesa.</span>
                <span className="block">The seller sees it&apos;s real and ships.</span>
                <span className="block">You confirm, and they&apos;re paid.</span>
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link
                  to="/auth/signup"
                  className="inline-flex h-12 items-center rounded-full bg-primary px-5 text-[16px] sm:px-6 font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90"
                >
                  Get started
                </Link>
                <Link
                  to="/how-it-works"
                  className="b-pill inline-flex h-12 items-center border border-white/25 px-5 text-[16px] sm:px-6 font-medium transition-colors hover:bg-white/25"
                >
                  How it works
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-2 sm:bottom-7">
          <p className="b-pill flex h-11 items-center gap-2.5 px-5 text-[14px] font-medium [@media(max-height:700px)]:max-sm:hidden">
            <span aria-hidden className="h-2 w-2 rounded-full bg-primary" />
            Opening to a small first group
          </p>
          {src && (
            <button
              type="button"
              aria-label={paused ? "Play background film" : "Pause background film"}
              onClick={() => setPaused(!paused)}
              className="b-pill hidden h-11 w-11 place-items-center sm:grid"
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
