import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Handshake,
  Package,
  PackageCheck,
  TriangleAlert,
  Truck,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/zuno/Logo";
import { NotificationBell } from "@/components/zuno/NotificationBell";
import { useAuth } from "@/hooks/useAuth";
import { useHideBalances } from "@/hooks/useHideBalances";
import { getAvatarInitial, getFirstName } from "@/lib/user-display";
import type { TxStatus } from "@/types/models";

// Sizes and spacing follow DESIGN-dashboard.md. Change them there first.
const pill =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition-opacity disabled:opacity-60 ";
export const goldPill = pill + "bg-primary text-gold-foreground hover:opacity-85";
export const softPill = pill + "bg-surface-2 hover:opacity-75";

export const statusIcon: Record<TxStatus, LucideIcon> = {
  Pending: CreditCard,
  Funded: Package,
  Protected: Package,
  "In transit": Truck,
  Inspection: PackageCheck,
  Completed: Check,
  Disputed: TriangleAlert,
  Refunded: Undo2,
  Resolved: Handshake,
  Cancelled: X,
};

/**
 * Scrolling page body, one centred column. `relative` keeps hidden (sr-only) elements inside it:
 * without that they stretch the whole page and leave empty space underneath.
 */
export function DashPage({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex-1 overflow-y-auto px-5 pb-14 pt-5 sm:px-8 lg:-mx-2 lg:px-3 lg:pt-1">
      <div className="mx-auto max-w-[884px]">{children}</div>
    </div>
  );
}

/** Bell and account, with the logo on phones or a back button on inner pages. */
export function DashHeader({ side, left }: { side: "buyer" | "seller"; left?: ReactNode }) {
  const { user } = useAuth();
  const buyer = side === "buyer";
  return (
    <header className="flex min-h-12 items-center justify-between gap-4">
      {left ?? (
        <div className="lg:invisible">
          <Logo />
        </div>
      )}
      <div className="flex items-center gap-3 sm:gap-5">
        <NotificationBell to={buyer ? "/app/notifications" : "/seller/notifications"} />
        <Link
          to={buyer ? "/app/account" : "/seller/account"}
          aria-label="Account"
          className="flex items-center gap-2 text-[14px] font-medium transition-opacity hover:opacity-75"
        >
          <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-[16px] font-semibold">
            {getAvatarInitial(user)}
          </span>
          <span className="hidden sm:block">{getFirstName(user)}</span>
          <ChevronDown className="hidden h-4 w-4 sm:block" aria-hidden />
        </Link>
      </div>
    </header>
  );
}

/**
 * Top of a home page: one outlined panel with the balance, then the shortcuts under a thin line.
 * The first shortcut is the main action: a gold circle on phones, a gold button beside the balance on bigger screens.
 */
export function HomePanel({
  label,
  value,
  title,
  items,
}: {
  label: string;
  value: string;
  title: string;
  items: { icon: LucideIcon; label: string; to: string }[];
}) {
  const { hidden, setHidden } = useHideBalances();
  const HideIcon = hidden ? EyeOff : Eye;
  const main = items[0];
  return (
    <section className="mt-6 rounded-[16px] border border-border lg:mt-8">
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h1 className="text-[14px] font-normal leading-snug tracking-normal text-muted-foreground">
              {label}
            </h1>
            <button
              type="button"
              onClick={() => setHidden(!hidden)}
              aria-pressed={hidden}
              aria-label="Hide amounts"
              className="relative grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-2 hover:text-foreground"
            >
              <HideIcon className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <p className="mt-0.5 break-words text-[28px] font-semibold leading-tight tabular-nums tracking-[-0.03em]">
            {value}
          </p>
        </div>
        <Link to={main.to as never} className={goldPill + " shrink-0 max-sm:hidden"}>
          <main.icon className="h-4 w-4" aria-hidden /> {main.label}
        </Link>
      </div>
      <nav
        aria-label={title}
        className="border-t border-border px-1.5 pb-3 pt-3 sm:px-3 sm:pb-4 sm:pt-4"
      >
        <ul className="grid grid-cols-4 gap-y-1 sm:grid-cols-7">
          {items.map(({ icon: Icon, label: name, to }, i) => (
            <li key={to} className={"min-w-0 " + (i === 0 ? "sm:hidden" : "")}>
              <Link
                to={to as never}
                className="flex h-full flex-col items-center gap-2 rounded-[12px] px-0.5 py-2 text-center text-[12px] font-medium leading-[1.25] transition-colors hover:bg-surface-2/70"
              >
                <span
                  className={
                    "grid h-11 w-11 place-items-center rounded-full " +
                    (i === 0 ? "bg-primary text-gold-foreground" : "bg-surface-2")
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="max-w-[76px] break-words">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

export interface DashCard {
  id: string;
  icon: LucideIcon;
  /** Gold: waiting on you. Red: a problem. Plain: for information. */
  tone: "gold" | "red" | "plain";
  title: string;
  line: string;
  note?: string;
  figure?: string;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
}

const tones = {
  gold: "bg-primary text-gold-foreground",
  red: "bg-destructive text-white",
  plain: "bg-foreground/10",
};

/** What needs doing, as rows in one outlined box: icon, what to do, which deal, how much. */
export function Cards({ label, items }: { label: string; items: DashCard[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-[18px] tracking-[-0.025em]">{label}</h2>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[16px] border border-border">
        {items.map(({ id, icon: Icon, tone, title, line, note, figure, ...link }) => (
          <li key={id}>
            <Link
              to={link.to as never}
              params={link.params as never}
              search={link.search as never}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2/70 max-[359px]:gap-2.5 max-[359px]:px-3 sm:gap-4 sm:px-6"
            >
              <span className={"grid h-11 w-11 place-items-center rounded-full " + tones[tone]}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold leading-snug">{title}</span>
                <span className="block truncate text-[13px] leading-snug text-muted-foreground">
                  {line}
                </span>
                {note && (
                  <span className="block text-[13px] leading-snug text-muted-foreground">
                    {note}
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2 whitespace-nowrap text-[15px] font-semibold tabular-nums">
                {figure}
                <ChevronRight
                  className="h-4 w-4 text-muted-foreground max-[359px]:hidden"
                  aria-hidden
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Section({
  title,
  link,
  children,
}: {
  title: string;
  link?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="mt-12">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-[18px] tracking-[-0.025em]">{title}</h2>
        {link && (
          <Link
            to={link.to as never}
            className="text-[14px] font-semibold underline underline-offset-4"
          >
            {link.label}
          </Link>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function DealRow({
  icon: Icon,
  item,
  status,
  amount,
  detail,
  earned,
  to,
  params,
  onClick,
}: {
  icon: LucideIcon;
  item: string;
  status: string;
  amount: string;
  detail: string;
  /** Money that has come to the person reading is shown in green. */
  earned?: boolean;
  to?: string;
  params?: Record<string, string>;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-2">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 break-words text-[15px] font-semibold leading-snug">
          {item}
        </span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{status}</span>
      </span>
      <span className="whitespace-nowrap text-right">
        <span
          className={
            "block text-[15px] font-semibold tabular-nums " + (earned ? "text-success" : "")
          }
        >
          {amount}
        </span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{detail}</span>
      </span>
    </>
  );
  const row =
    "-mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[16px] px-3 py-4 text-left sm:gap-4";
  const active = row + " transition-colors hover:bg-surface-2/70";
  return (
    <li>
      {to ? (
        <Link to={to as never} params={params as never} className={active}>
          {inner}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={active}>
          {inner}
        </button>
      ) : (
        <div className={row}>{inner}</div>
      )}
    </li>
  );
}

/** The one picture on a home page. */
export function Banner({
  photo,
  label,
  title,
  cta,
  to,
}: {
  photo: string;
  label: string;
  title: string;
  cta?: string;
  to?: string;
}) {
  return (
    <section className="relative mt-12 flex min-h-[260px] flex-col justify-end overflow-hidden rounded-[16px] p-6 text-white sm:min-h-[300px] sm:p-9">
      <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-black/10" aria-hidden />
      <div className="relative">
        <p className="text-[14px] font-semibold">{label}</p>
        <h2 className="mt-1 max-w-[18ch] text-[26px] font-extrabold leading-[1.02] tracking-[-0.04em] text-white sm:text-[44px]">
          {title}
        </h2>
        {cta && to && (
          <Link to={to as never} className={goldPill + " mt-5"}>
            {cta}
          </Link>
        )}
      </div>
    </section>
  );
}
