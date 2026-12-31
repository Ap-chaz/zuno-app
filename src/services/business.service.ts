import { env } from "@/config/env";
import { apiClient } from "@/lib/api/client";
import { mockResolve } from "@/lib/api/mock-adapter";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { authService } from "@/services/auth.service";

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What a business can say it sells. The server keeps the same list (app/services/business.py). */
export const BUSINESS_CATEGORIES = [
  "Phones & electronics",
  "Computers",
  "Fashion",
  "Beauty",
  "Home & furniture",
  "Food & groceries",
  "Vehicles & parts",
  "Services",
  "Other",
] as const;

export const NETWORKS = ["instagram", "facebook", "tiktok", "whatsapp"] as const;
export type Social = Record<(typeof NETWORKS)[number], string>;

export interface BusinessStatus {
  status: "NONE" | "SUBMITTED" | "APPROVED" | "REJECTED" | "REMOVED";
  /** The owner's own ID is approved. */
  canApply: boolean;
  reason?: string;
  /** Shown on Verified Sellers right now. */
  listed: boolean;
  business: {
    name: string;
    registrationNumber: string;
    kraPin: string;
    category: string;
    location: string;
    about: string;
    /** Handles, as typed names: "wanjiru.shoes". WhatsApp is a number. */
    social: Social;
  };
}

export interface BusinessApplication {
  name: string;
  registrationNumber: string;
  kraPin: string;
  category: string;
  location: string;
  certificate: File;
}

/** What the business can change itself. */
export type BusinessProfile = Pick<
  BusinessStatus["business"],
  "category" | "location" | "about" | "social"
>;

export type Period = 7 | 30 | 90 | 365;

export interface Takings {
  earned: number;
  sales: number;
}

export interface BusinessOverview {
  days: Period;
  current: Takings;
  /** The same length of time just before. */
  previous: Takings;
  averageSale: number;
  customers: number;
  returningCustomers: number;
  held: number;
  coming: number;
  hoursToShip?: number;
  problems: number;
  /** One entry per bar: a day, a week (90 days) or a month (365). `from` is YYYY-MM-DD. */
  series: (Takings & { from: string })[];
  topProducts: (Takings & { name: string })[];
}

export interface StatementRow {
  id: string;
  date: string;
  item: string;
  buyer: string;
  price: number;
  /** Missing for a settled dispute, where the two sides agreed who gets what. */
  fee?: number;
  received: number;
  paid: boolean;
  mpesaReference?: string;
}

export interface Statement {
  rows: StatementRow[];
  price: number;
  fees: number;
  received: number;
}

// ── Pretend data for the demo build ──────────────────────────
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
let mockStatus: BusinessStatus["status"] | null = null;
const mockBusiness: BusinessStatus["business"] = {
  name: "Wanjiru Crafts",
  registrationNumber: "BN-7KCE2A9",
  kraPin: "P051234567X",
  category: "Fashion",
  location: "Moi Avenue, Nairobi",
  about: "Handmade shoes, bags and headwraps.",
  social: { instagram: "wanjiru.crafts", facebook: "", tiktok: "wanjirucrafts", whatsapp: "" },
};

function mockOverview(days: Period): BusinessOverview {
  const [bars, size] = days === 365 ? [12, 30] : days === 90 ? [13, 7] : [days, 1];
  const series = Array.from({ length: bars }, (_, i) => {
    const sales = size === 1 ? [1, 0, 2, 1, 3, 0, 2][(i * 3) % 7] : size + ((i * 5) % 9);
    return { from: day((bars - 1 - i) * size), sales, earned: sales * (1700 + ((i * 370) % 1100)) };
  });
  const earned = series.reduce((n, s) => n + s.earned, 0);
  const sales = series.reduce((n, s) => n + s.sales, 0);
  return {
    days,
    current: { earned, sales },
    previous: { earned: Math.round(earned * 0.84), sales: Math.round(sales * 0.9) },
    averageSale: Math.round(earned / sales),
    customers: Math.round(sales * 0.7),
    returningCustomers: Math.round(sales * 0.2),
    held: 18400,
    coming: 5460,
    hoursToShip: 19,
    problems: 1,
    series,
    topProducts: [
      { name: "Leather sandals", sales: Math.round(sales * 0.5), earned: Math.round(earned * 0.55) },
      { name: "Canvas tote bag", sales: Math.round(sales * 0.35), earned: Math.round(earned * 0.3) },
      { name: "Ankara headwrap", sales: Math.round(sales * 0.15), earned: Math.round(earned * 0.15) },
    ],
  };
}

export const businessService = {
  async status(): Promise<BusinessStatus> {
    if (env.useMockApi) {
      const user = authService.getStoredSession()?.user;
      const status = (user?.sellerTier ?? 0) >= 2 ? "APPROVED" : (mockStatus ?? "NONE");
      return mockResolve({
        status,
        canApply: user?.kycStatus === "verified",
        listed: status === "APPROVED",
        business: { ...mockBusiness },
      });
    }
    const r = await apiClient.get<Raw>("/business");
    const b = r.business ?? {};
    return {
      status: r.status,
      canApply: r.can_apply === true,
      reason: r.reason ?? undefined,
      listed: r.listed === true,
      business: {
        name: b.name ?? "",
        registrationNumber: b.registration_number ?? "",
        kraPin: b.kra_pin ?? "",
        category: b.category ?? "",
        location: b.location ?? "",
        about: b.about ?? "",
        social: Object.fromEntries(NETWORKS.map((n) => [n, b.social?.[n] ?? ""])) as Social,
      },
    };
  },

  async apply(a: BusinessApplication): Promise<void> {
    if (env.useMockApi) {
      mockStatus = "SUBMITTED";
      return mockResolve(undefined);
    }
    const form = new FormData();
    form.append("business_name", a.name);
    form.append("registration_number", a.registrationNumber);
    form.append("kra_pin", a.kraPin);
    form.append("category", a.category);
    form.append("location", a.location);
    const isPhoto = a.certificate.type.startsWith("image/");
    form.append("certificate", isPhoto ? await shrinkPhoto(a.certificate) : a.certificate);
    await apiClient.postForm("/business/apply", form);
  },

  async saveProfile(p: BusinessProfile): Promise<void> {
    if (env.useMockApi) {
      Object.assign(mockBusiness, p);
      return mockResolve(undefined);
    }
    await apiClient.put("/business/profile", p);
  },

  async overview(days: Period): Promise<BusinessOverview> {
    if (env.useMockApi) return mockResolve(mockOverview(days));
    const r = await apiClient.get<Raw>(`/business/overview?days=${days}`);
    return {
      days,
      current: r.current,
      previous: r.previous,
      averageSale: r.average_sale,
      customers: r.customers,
      returningCustomers: r.returning_customers,
      held: r.held,
      coming: r.coming,
      hoursToShip: r.hours_to_ship ?? undefined,
      problems: r.problems,
      series: r.series,
      topProducts: r.top_products,
    };
  },

  /** `month` is YYYY-MM. */
  async statement(month: string): Promise<Statement> {
    if (env.useMockApi) {
      const rows: StatementRow[] = [
        { id: "ZUNO5UI6OP7AS8", date: `${month}-04`, item: "Leather sandals", buyer: "Aisha Noor", price: 2800, fee: 70, received: 2730, paid: true, mpesaReference: "SLX4K2P9QA" },
        { id: "ZUNO7HG6FD5SA1", date: `${month}-11`, item: "Canvas tote bag", buyer: "Kevin Mwangi", price: 1500, fee: 38, received: 1462, paid: true, mpesaReference: "SLY7M1T3RB" },
        { id: "ZUNO1QW2ER3TY4", date: `${month}-19`, item: "Leather sandals", buyer: "Grace Achieng", price: 5600, fee: 140, received: 5460, paid: false },
      ];
      return mockResolve({ rows, price: 9900, fees: 248, received: 9652 });
    }
    const r = await apiClient.get<Raw>(`/business/statement?month=${month}`);
    return {
      rows: (r.rows as Raw[]).map((x) => ({
        id: x.id,
        date: x.date,
        item: x.item,
        buyer: x.buyer ?? "",
        price: x.price,
        fee: x.fee ?? undefined,
        received: x.received,
        paid: x.paid === true,
        mpesaReference: x.mpesa_reference ?? undefined,
      })),
      price: r.price,
      fees: r.fees,
      received: r.received,
    };
  },
};
