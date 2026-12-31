import type { InputHTMLAttributes, ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Search, type LucideIcon } from "lucide-react";
import { DashHeader, DashPage } from "@/components/zuno/dash/parts";
import { useAuth } from "@/hooks/useAuth";

// Shared pieces for every signed-in page. Sizes follow DESIGN-dashboard.md.
export const inputClass =
  "w-full rounded-[12px] border border-foreground/25 bg-background px-4 py-3 text-[16px] outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground disabled:opacity-60";
const wide =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-[15px] font-semibold transition-opacity disabled:opacity-60 ";
export const wideGold = wide + "bg-primary text-gold-foreground hover:opacity-85";
export const wideSoft = wide + "bg-surface-2 hover:opacity-75";
export const wideRed = wide + "bg-destructive/10 text-destructive hover:opacity-75";
export const textLink = "font-semibold underline underline-offset-4";
export const sandBox = "rounded-[16px] bg-surface-2 p-5 sm:p-6";

/**
 * A row of pills on one line. On phones and tablets it runs to the screen edges and swipes
 * sideways; with a mouse (computers) it may wrap, so nothing is out of reach.
 */
export const swipeRow =
  "hide-scrollbar -mx-5 -my-1 flex gap-2 overflow-x-auto overscroll-x-contain px-5 py-1 *:shrink-0 sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:px-0";

/** A signed-in page: back button or logo, bell and account, one title, then the content. */
export function Page({
  title,
  back,
  right,
  children,
}: {
  title: string;
  back?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user } = useAuth();
  const seller =
    pathname.startsWith("/seller") || (!pathname.startsWith("/app") && user?.role === "seller");
  return (
    <DashPage>
      <DashHeader
        side={seller ? "seller" : "buyer"}
        left={
          <Link
            to={(back ?? (seller ? "/seller" : "/app")) as never}
            aria-label="Back"
            className={
              "grid h-12 w-12 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80 " +
              (back ? "" : "lg:invisible")
            }
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
        }
      />
      <div className="mt-8 flex items-center justify-between gap-4 lg:mt-10">
        <h1 className="min-w-0 break-words text-[24px] leading-tight tracking-[-0.03em]">
          {title}
        </h1>
        {right}
      </div>
      <div className="mt-6">{children}</div>
    </DashPage>
  );
}

export function Heading({ children, first }: { children: ReactNode; first?: boolean }) {
  return (
    <h2 className={"text-[18px] tracking-[-0.025em] " + (first ? "" : "mt-10")}>{children}</h2>
  );
}

export function SearchBox({
  label,
  ...rest
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="relative block">
      <Search
        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        className={inputClass + " rounded-full pl-12"}
        {...rest}
      />
    </label>
  );
}

/** Filter pills on one line. The chosen one slides into view. */
export function Pills<T extends string>({
  label,
  items,
  value,
  onChange,
  count,
}: {
  label: string;
  items: readonly T[];
  value: T;
  onChange: (next: T) => void;
  count?: (item: T) => number;
}) {
  return (
    <div role="group" aria-label={label} className={swipeRow}>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={item === value}
          onClick={(e) => {
            onChange(item);
            e.currentTarget.scrollIntoView({
              inline: "center",
              block: "nearest",
              behavior: "smooth",
            });
          }}
          className={
            "min-h-10 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition-opacity hover:opacity-80 " +
            (item === value ? "bg-foreground text-background" : "bg-surface-2")
          }
        >
          {item}
          {count && <span className="ml-1.5 opacity-60">{count(item)}</span>}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-[14px] font-medium">{label}</span>
        {children}
      </label>
      {hint && <p className="mt-1.5 text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

const circleTones = {
  plain: "bg-surface-2",
  white: "bg-background",
  gold: "bg-primary text-gold-foreground",
  red: "bg-destructive text-white",
};

export function Circle({
  icon: Icon,
  tone = "plain",
  className = "",
}: {
  icon: LucideIcon;
  tone?: keyof typeof circleTones;
  className?: string;
}) {
  return (
    <span
      className={"grid h-12 w-12 shrink-0 place-items-center rounded-full " + circleTones[tone]}
    >
      <Icon className={"h-5 w-5 " + className} aria-hidden />
    </span>
  );
}

/** Two letters standing in for a person or shop. */
export function Initials({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-2 text-[15px] font-semibold"
    >
      {children}
    </span>
  );
}

export function Notice({
  icon: Icon,
  tone = "plain",
  children,
}: {
  icon: LucideIcon;
  tone?: "plain" | "red";
  children: ReactNode;
}) {
  return (
    <div
      className={
        "flex items-start gap-3 rounded-[16px] p-4 text-[14px] leading-snug " +
        (tone === "red" ? "bg-destructive/10 text-destructive" : "bg-surface-2")
      }
    >
      <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Tag({
  tone = "plain",
  children,
}: {
  tone?: "plain" | "gold" | "red";
  children: ReactNode;
}) {
  return (
    <span
      className={
        "shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold leading-tight " +
        {
          plain: "bg-surface-2",
          gold: "bg-primary text-gold-foreground",
          red: "bg-destructive/10 text-destructive",
        }[tone]
      }
    >
      {children}
    </span>
  );
}

export function RowGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 first:mt-0">
      <h2 className="text-[18px] tracking-[-0.025em]">{title}</h2>
      <ul className="mt-2">{children}</ul>
    </section>
  );
}

const rowClass =
  "-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-[16px] px-3 py-3 text-left transition-colors hover:bg-surface-2/70";

/** One line in a settings style list. Give it `to`, `href` or `onClick`. */
export function ListRow({
  icon,
  label,
  note,
  end,
  to,
  href,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  note?: string;
  end?: ReactNode;
  to?: string;
  href?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <Circle icon={icon} />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-semibold leading-snug">{label}</span>
        {note && (
          <span className="block text-[13px] leading-snug text-muted-foreground">{note}</span>
        )}
      </span>
      {end}
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to as never} className={rowClass}>
          {inner}
        </Link>
      ) : href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={rowClass}>
          {inner}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={rowClass}>
          {inner}
        </button>
      )}
    </li>
  );
}

/** Label and value pairs, with an optional bold total at the end. */
export function Lines({
  rows,
  total,
}: {
  rows: [label: string, value: ReactNode][];
  total?: [label: string, value: ReactNode];
}) {
  return (
    <dl className="text-[14px]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-6 py-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium">{value}</dd>
        </div>
      ))}
      {total && (
        <div className="mt-2 flex items-baseline justify-between gap-6 border-t border-foreground/15 pt-4">
          <dt className="font-semibold">{total[0]}</dt>
          <dd className="text-right text-[18px] font-semibold tabular-nums tracking-[-0.025em]">
            {total[1]}
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Figures side by side, as on the Account pages. */
export function Figures({
  items,
  wideFirst,
}: {
  items: [value: ReactNode, label: string][];
  /** Gives the first figure its own row on phones, for amounts of money. */
  wideFirst?: boolean;
}) {
  return (
    <dl
      className={
        "grid gap-2.5 sm:grid-cols-3 sm:gap-3 " +
        (wideFirst ? "grid-cols-2 max-sm:[&>:first-child]:col-span-2" : "grid-cols-3")
      }
    >
      {items.map(([value, label]) => (
        <div
          key={label}
          className="flex flex-col-reverse justify-end rounded-[16px] bg-surface-2 p-3.5 max-[359px]:p-2.5 sm:p-5"
        >
          <dt className="text-[13px] leading-snug text-muted-foreground">{label}</dt>
          <dd className="break-words text-[16px] font-semibold leading-tight tabular-nums tracking-[-0.025em] sm:text-[18px]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
