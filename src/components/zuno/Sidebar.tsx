import { Link, useRouterState } from "@tanstack/react-router";
import { Code, HelpCircle, Settings, Store } from "lucide-react";
import { buyerNavItems, sellerNavItems } from "@/components/zuno/nav-items";
import { Logo } from "@/components/zuno/Logo";
import { useLanguage } from "@/hooks/useLanguage";
import { useSellerTier } from "@/lib/seller-business-verification";

const linkBase =
  "flex min-w-0 items-center gap-4 rounded-full px-3 py-3 text-[15px] transition-colors";
const linkActive = "font-semibold text-foreground";
const linkIdle = "text-muted-foreground hover:text-foreground";

/**
 * Persistent left navigation (lg+). Fixed 240px width (set by AppShell).
 *
 * Layout: flex column, `justify-between`.
 *  - top:    logo + primary navigation, tightly grouped
 *  - bottom: secondary links (Settings, Help), anchored to the base
 */
export function Sidebar({ variant = "buyer" }: { variant?: "buyer" | "seller" }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useLanguage();
  const business = useSellerTier() === "verified" && variant === "seller";
  const items = (variant === "seller" ? sellerNavItems : buyerNavItems).filter(
    (item) => business || !item.business,
  );
  const root = variant === "seller" ? "/seller" : "/app";

  const secondary = [
    ...(business ? [{ to: "/seller/business", label: t("nav_business"), icon: Store }] : []),
    ...(variant === "seller"
      ? [{ to: "/seller/developers", label: t("nav_developers"), icon: Code }]
      : []),
    { to: `${root}/settings`, label: t("nav_settings"), icon: Settings },
    { to: variant === "seller" ? "/seller/help" : "/help", label: t("nav_help"), icon: HelpCircle },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-6 overflow-y-auto px-6 py-9">
      <div className="min-w-0">
        <div className="flex items-center gap-2 px-3">
          <Logo />
          {variant === "seller" && (
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-semibold">
              {business ? "Business" : "Seller"}
            </span>
          )}
        </div>

        <nav aria-label={variant === "seller" ? "Seller navigation" : "Main navigation"} className="mt-12 flex flex-col">
          {items.map(({ to, labelKey, icon: Icon, matchPrefix }) => {
            const prefix = matchPrefix || to;
            const isActive = pathname === to || (to !== root && pathname.startsWith(prefix));
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? "page" : undefined}
                className={`${linkBase} ${isActive ? linkActive : linkIdle}`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(labelKey)}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="min-w-0">
        <nav aria-label="Secondary navigation" className="flex flex-col">
          {secondary.map(({ to, label, icon: Icon }) => {
            const isActive = pathname === to || pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                aria-current={isActive ? "page" : undefined}
                className={`${linkBase} ${isActive ? linkActive : linkIdle}`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
