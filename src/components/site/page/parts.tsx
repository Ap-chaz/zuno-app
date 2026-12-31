import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight, Plus } from "lucide-react";
import whatsapp from "@/assets/logos/whatsapp-plain.svg";
import instagram from "@/assets/logos/instagram.svg";
import facebook from "@/assets/logos/facebook.svg";
import tiktok from "@/assets/logos/tiktok.svg";

/* Building blocks shared by every public page except the homepage. */

type To = LinkProps["to"];

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="zuno-site zuno-b zuno-inner relative z-10 bg-background pb-24 pt-20 text-foreground lg:pb-32 lg:pt-24">
      {children}
    </div>
  );
}

export function GoldButton({ to, children }: { to: To; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex h-[52px] items-center rounded-full bg-primary px-7 text-[16px] font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90"
    >
      {children}
    </Link>
  );
}

export function TextLink({ to, children }: { to: To; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 font-medium underline decoration-1 underline-offset-[6px] hover:opacity-70"
    >
      {children} <ChevronRight className="h-4 w-4" />
    </Link>
  );
}

/** One strong action beside one quiet link. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">{children}</div>;
}

/** Page opening on a rounded panel that runs up behind the menu: a photo that is
    already blurred in the file, under a navy tint that keeps the text readable.
    Title on the left, explanation and actions on the right, both from the top. */
export function Room({
  photo,
  title,
  children,
}: {
  photo: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-dark-top className="-mt-20 p-2 sm:p-4 lg:-mt-24">
      <div className="p-room nav-on-dark relative isolate overflow-clip rounded-[24px] sm:rounded-[28px]">
        <img
          src={photo}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />
        <div aria-hidden className="p-room-tint absolute inset-0 -z-10" />
        <div className="hero-enter grid gap-6 px-5 pb-12 pt-32 sm:px-10 sm:pb-16 sm:pt-40 lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-20 lg:px-16 lg:pb-24 lg:pt-44">
          <h1 className="p-title">{title}</h1>
          <div className="text-[18px] leading-[1.6] text-muted-foreground lg:pt-2">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** Thin-ruled columns. Used instead of rows of boxed cards. */
export function Facts({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="grid gap-x-10 gap-y-10 md:grid-cols-3">
      {items.map((f) => (
        <li key={f.title} className="border-t border-foreground pt-5">
          <h3 className="text-[20px] leading-snug tracking-[-0.015em]">{f.title}</h3>
          <p className="mt-2 max-w-[42ch] text-muted-foreground">{f.body}</p>
        </li>
      ))}
    </ul>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="border-b border-border">
      {items.map((it) => (
        <details key={it.q} className="p-faq border-t border-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[18px] font-medium">
            {it.q}
            <Plus aria-hidden className="p-faq-mark h-5 w-5 shrink-0" strokeWidth={1.75} />
          </summary>
          <p className="max-w-[62ch] pb-6 text-muted-foreground">{it.a}</p>
        </details>
      ))}
    </div>
  );
}

/** Title on the left, questions on the right. */
export function FaqSection({
  title,
  items,
  children,
}: {
  title: string;
  items: { q: string; a: string }[];
  children?: ReactNode;
}) {
  return (
    <section className="b-wrap mt-24 grid gap-8 lg:mt-36 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
      <div>
        <h2 className="b-h2 max-w-[12ch]">{title}</h2>
        {children}
      </div>
      <Faq items={items} />
    </section>
  );
}

/** A whole photo beside a navy message. Stacks on phones. */
export function PhotoStory({
  photo,
  alt,
  position,
  title,
  children,
}: {
  photo: string;
  alt: string;
  position?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid overflow-hidden rounded-[20px] bg-[var(--room-navy)] text-white lg:grid-cols-2">
      <div className="relative aspect-[4/3] sm:aspect-[3/2] lg:aspect-auto lg:min-h-[32rem]">
        <img
          src={photo}
          alt={alt}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: position }}
        />
      </div>
      <div className="flex flex-col justify-between gap-12 p-7 sm:p-10 lg:p-16">
        <h2 className="b-h2">{title}</h2>
        <div className="max-w-[48ch] text-[17px] leading-[1.7] text-white/80">{children}</div>
      </div>
    </div>
  );
}

/** A message on a full, softly blurred photo. The photo is blurred in the file. */
export function PhotoBanner({
  photo,
  title,
  children,
}: {
  photo: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="b-wrap mt-24 lg:mt-36">
      <div className="relative isolate grid gap-6 overflow-clip rounded-[20px] bg-neutral-800 px-7 py-16 text-white sm:px-10 sm:py-20 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-20 lg:px-16 lg:py-32">
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />
        <div aria-hidden className="absolute inset-0 -z-10 bg-black/55" />
        <h2 className="b-h2 max-w-[15ch]">{title}</h2>
        <div className="max-w-[44ch] text-[18px] leading-[1.6]">{children}</div>
      </div>
    </section>
  );
}

export function Closing({
  title,
  body,
  cta,
  link,
}: {
  title: string;
  body: string;
  cta: string;
  link: { to: To; label: string };
}) {
  return (
    <section className="b-wrap mt-24 lg:mt-36">
      <div className="grid gap-8 rounded-[16px] bg-surface-2 p-7 sm:p-10 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-20 lg:p-16">
        <h2 className="b-h2 max-w-[16ch]">{title}</h2>
        <div>
          <p className="max-w-[44ch] text-muted-foreground">{body}</p>
          <Actions>
            <GoldButton to="/auth/signup">{cta}</GoldButton>
            <TextLink to={link.to}>{link.label}</TextLink>
          </Actions>
        </div>
      </div>
    </section>
  );
}

const CHANNELS = [
  { src: whatsapp, name: "WhatsApp" },
  { src: instagram, name: "Instagram" },
  { src: facebook, name: "Facebook" },
  { src: tiktok, name: "TikTok" },
];

export function Channels({ title }: { title: string }) {
  return (
    <section className="b-wrap mt-16 lg:mt-24">
      <div className="grid gap-8 rounded-[20px] bg-surface-2 p-7 sm:p-10 md:grid-cols-[1fr_auto] md:items-center md:gap-10 lg:px-16 lg:py-12">
        <h2 className="b-h3 max-w-[22ch]">{title}</h2>
        <ul className="flex items-center justify-between gap-4 sm:justify-start sm:gap-8 lg:gap-12">
          {CHANNELS.map((c) => (
            <li key={c.name}>
              <img src={c.src} alt={c.name} className="size-12 object-contain lg:size-14" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Numbered columns under thin rules. */
export function Numbered({
  items,
  cols,
}: {
  items: { title: string; body: string }[];
  cols: string;
}) {
  return (
    <ol className={"mt-10 grid gap-x-10 gap-y-10 lg:mt-14 " + cols}>
      {items.map((s, i) => (
        <li key={s.title} className="border-t border-foreground pt-5">
          <span aria-hidden className="text-[20px] font-medium text-[var(--gold-text)]">
            {i + 1}
          </span>
          <h3 className="mt-6 text-[20px] leading-snug tracking-[-0.015em]">{s.title}</h3>
          <p className="mt-2 max-w-[42ch] text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
