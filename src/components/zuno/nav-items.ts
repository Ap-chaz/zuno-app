import {
  AlertTriangle,
  ChartNoAxesColumn,
  Home,
  Inbox,
  LayoutDashboard,
  Store,
  Truck,
  Wallet,
} from "lucide-react";
import type { ComponentType } from "react";
import type { TranslationKey } from "@/lib/i18n/translations";

export type NavItem = {
  to: string;
  labelKey: TranslationKey;
  icon: ComponentType<{ className?: string }>;
  matchPrefix?: string;
  /** Only in the menu of verified businesses. */
  business?: boolean;
};

export const buyerNavItems: NavItem[] = [
  { to: "/app", labelKey: "nav_home", icon: Home },
  { to: "/app/sellers", labelKey: "nav_sellers", icon: Store },
  { to: "/app/track", labelKey: "nav_tracking", icon: Truck, matchPrefix: "/app/track" },
  {
    to: "/app/disputes",
    labelKey: "nav_disputes",
    icon: AlertTriangle,
    matchPrefix: "/app/dispute",
  },
];

export const sellerNavItems: NavItem[] = [
  { to: "/seller", labelKey: "nav_overview", icon: LayoutDashboard },
  { to: "/seller/contracts", labelKey: "nav_requests", icon: Inbox },
  { to: "/seller/deliveries", labelKey: "nav_orders", icon: Truck },
  { to: "/seller/transactions", labelKey: "nav_payouts", icon: Wallet },
  { to: "/seller/sales", labelKey: "nav_sales", icon: ChartNoAxesColumn, business: true },
  {
    to: "/seller/disputes",
    labelKey: "nav_disputes",
    icon: AlertTriangle,
    matchPrefix: "/seller/dispute",
  },
];
