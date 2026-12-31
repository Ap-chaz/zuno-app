import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  ChartNoAxesColumn,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Receipt,
  ShieldCheck,
  Store,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Logo } from "@/components/zuno/Logo";
import { ThemeToggle } from "@/components/zuno/ThemeToggle";
import { DashPage } from "@/components/zuno/dash/parts";
import { Field, inputClass, wideGold, wideRed, wideSoft } from "@/components/zuno/dash/ui";
import { adminLogout } from "@/lib/admin-auth";
import type { TxStatus } from "@/types/models";

// Shared pieces for the /admin pages. Sizes follow DESIGN-dashboard.md.
export const dialogBox =
  "max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-[16px] sm:rounded-[16px]";

export const adminNav: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/kyc", label: "Identity checks", icon: BadgeCheck },
  { to: "/admin/businesses", label: "Business checks", icon: Building2 },
  { to: "/admin/disputes", label: "Disputes", icon: TriangleAlert },
  { to: "/admin/payouts", label: "Payouts", icon: Wallet },
  { to: "/admin/transactions", label: "Deals", icon: Receipt },
  { to: "/admin/buyers", label: "Buyers", icon: Users },
  { to: "/admin/seller-accounts", label: "Sellers", icon: Store },
  { to: "/admin/support", label: "Support", icon: LifeBuoy },
  { to: "/admin/notifications", label: "Announcements", icon: Megaphone },
  { to: "/admin/analytics", label: "Analytics", icon: ChartNoAxesColumn },
  { to: "/admin/security", label: "Sign-in security", icon: ShieldCheck },
];

/** Each deal status in plain words, with the matching icon from `statusIcon`. */
export const dealStatus: Record<string, { label: string; icon: TxStatus }> = {
  PENDING: { label: "Waiting for payment", icon: "Pending" },
  FUNDED: { label: "Paid, not shipped", icon: "Funded" },
  IN_TRANSIT: { label: "On the way", icon: "In transit" },
  DELIVERED: { label: "Being checked", icon: "Inspection" },
  INSPECTION: { label: "Being checked", icon: "Inspection" },
  DISPUTED: { label: "In dispute", icon: "Disputed" },
  COMPLETED: { label: "Finished", icon: "Completed" },
  REFUNDED: { label: "Refunded", icon: "Refunded" },
  RESOLVED: { label: "Dispute settled", icon: "Resolved" },
  CANCELLED: { label: "Cancelled", icon: "Cancelled" },
};

function logOut() {
  adminLogout();
  window.location.reload();
}

const link =
  "flex min-w-0 items-center gap-4 rounded-full px-3 py-2.5 text-[15px] transition-colors ";
const idle = "text-muted-foreground hover:text-foreground";

export function AdminSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-6 overflow-y-auto px-6 py-9">
      <div className="min-w-0">
        <div className="flex items-center gap-2 px-3">
          <Logo />
          <AdminTag />
        </div>
        <nav aria-label="Admin navigation" className="mt-10 flex flex-col">
          {adminNav.map(({ to, label, icon: Icon }) => {
            const active =
              pathname.replace(/\/$/, "") === to ||
              (to === "/admin/seller-accounts" && pathname.startsWith("/admin/sellers"));
            return (
              <Link
                key={to}
                to={to as never}
                aria-current={active ? "page" : undefined}
                className={link + (active ? "font-semibold text-foreground" : idle)}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      <button type="button" onClick={logOut} className={link + idle}>
        <LogOut className="h-5 w-5 shrink-0" aria-hidden /> Log out
      </button>
    </div>
  );
}

function AdminTag() {
  return (
    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-semibold">Admin</span>
  );
}

/** An admin page. Without a title it is the overview: logo instead of a back arrow. */
export function AdminPage({
  title,
  intro,
  children,
}: {
  title?: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <DashPage>
      <header className="flex min-h-12 items-center justify-between gap-4">
        {title ? (
          <Link
            to="/admin"
            aria-label="Back"
            className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80 lg:invisible"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
        ) : (
          <div className="flex items-center gap-2 lg:invisible">
            <Logo />
            <AdminTag />
          </div>
        )}
        <div className="flex items-center gap-3">
          <ThemeToggle className="h-12 w-12" />
          <button
            type="button"
            onClick={logOut}
            aria-label="Log out"
            className="grid h-12 w-12 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80 lg:hidden"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </div>
      </header>
      {title && (
        <div className="mt-8 lg:mt-10">
          <h1 className="text-[24px] leading-tight tracking-[-0.03em]">{title}</h1>
          {intro && <p className="mt-2 max-w-[60ch] text-[14px] text-muted-foreground">{intro}</p>}
        </div>
      )}
      <div className={title ? "mt-6" : ""}>{children}</div>
    </DashPage>
  );
}

export interface Ask {
  title: string;
  text: ReactNode;
  confirm: string;
  /** Red button, for steps that hurt someone or can't be undone. */
  danger?: boolean;
  fields?: {
    name: string;
    label: string;
    hint?: string;
    initial?: string;
    multiline?: boolean;
    numeric?: boolean;
  }[];
  /** Returns what is wrong, or nothing when the answers are fine. */
  check?: (values: Record<string, string>) => string | undefined;
  run: (values: Record<string, string>) => void;
}

/** Asks before anything serious happens. Replaces the browser's own pop-up boxes. */
export function AskDialog({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  return (
    <Dialog open={ask !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={dialogBox}>
        {ask && <AskForm key={ask.title} ask={ask} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function AskForm({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((ask.fields ?? []).map((f) => [f.name, f.initial ?? ""])),
  );
  const [problem, setProblem] = useState<string>();
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const wrong = ask.check?.(values);
        if (wrong) return setProblem(wrong);
        onClose();
        ask.run(values);
      }}
    >
      <DialogHeader className="pr-6 text-left">
        <DialogTitle>{ask.title}</DialogTitle>
        <DialogDescription>{ask.text}</DialogDescription>
      </DialogHeader>
      {ask.fields && (
        <div className="mt-5 space-y-4">
          {ask.fields.map((f) => {
            const props = {
              value: values[f.name],
              onChange: (e: { target: { value: string } }) => {
                setProblem(undefined);
                setValues((v) => ({ ...v, [f.name]: e.target.value }));
              },
              className: inputClass,
            };
            return (
              <Field key={f.name} label={f.label} hint={f.hint}>
                {f.multiline ? (
                  <textarea rows={3} {...props} />
                ) : (
                  <input inputMode={f.numeric ? "numeric" : undefined} {...props} />
                )}
              </Field>
            );
          })}
        </div>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-[14px] font-medium text-destructive">
          {problem}
        </p>
      )}
      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        <button type="submit" className={(ask.danger ? wideRed : wideGold) + " sm:order-2"}>
          {ask.confirm}
        </button>
        <button type="button" onClick={onClose} className={wideSoft}>
          Go back
        </button>
      </div>
    </form>
  );
}
