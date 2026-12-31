import { apiClient } from "@/lib/api/client";
import { mockResolve, mockReject } from "@/lib/api/mock-adapter";
import { env } from "@/config/env";
import { sellers as seedSellers } from "@/lib/zuno-data";
import { BUSINESS_CATEGORIES } from "@/services/business.service";
import type { Seller } from "@/types/models";

// The last one stands for a seller who is not a business: found only by name, never listed.
const MOCK_SELLERS: Seller[] = [
  ...seedSellers,
  { id: "mary-achieng", name: "Mary Achieng", initials: "MA", rating: 0, reviews: 0, category: "", verified: false, idChecked: true, deals: 3, tagline: "", color: "" },
];

const PALETTE = ["#7c3aed", "#d4a017", "#0ea5e9", "#10b981", "#f43f5e", "#f97316"];

function mapSeller(r: Record<string, any>): Seller { // eslint-disable-line @typescript-eslint/no-explicit-any
  const name = String(r.display_name ?? r.business_name ?? r.full_name ?? "Seller");
  const id = String(r.id);
  return {
    id,
    name,
    initials: name.split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase(),
    rating: Number(r.average_rating ?? 0),
    reviews: Number(r.total_ratings ?? 0),
    category: String(r.category ?? ""),
    location: r.location ?? undefined,
    verified: r.is_business === true,
    verificationTier: r.is_business === true ? "verified" : "unverified",
    idChecked: Boolean(r.is_verified),
    links: r.links ?? undefined,
    deals: Number(r.completed_transactions ?? 0),
    tagline: String(r.bio ?? ""),
    color: PALETTE[Number(id) % PALETTE.length],
  };
}

export const SELLER_CATEGORIES = ["All", ...BUSINESS_CATEGORIES] as const;

export const sellersService = {
  /**
   * Finding the seller for a new deal. Shows verified businesses until two letters of a name are
   * typed, then every active seller with that name.
   */
  async searchBookable(query: string, limit = 10): Promise<Seller[]> {
    const q = query.trim();
    if (env.useMockApi) {
      const needle = q.toLowerCase();
      return mockResolve(MOCK_SELLERS.filter((s) => (s.verified || needle.length > 1) && s.name.toLowerCase().includes(needle)).slice(0, limit));
    }
    const params = new URLSearchParams({ all: "1", limit: String(limit) });
    if (q) params.set("q", q);
    const rows = await apiClient.getList<Record<string, any>>(`/sellers?${params.toString()}`, "sellers"); // eslint-disable-line @typescript-eslint/no-explicit-any
    return rows.map(mapSeller);
  },

  async getById(id: string): Promise<Seller> {
    if (env.useMockApi) {
      const found = MOCK_SELLERS.find((s) => s.id === id);
      if (!found) return mockReject(`Seller ${id} not found`, 404, "NOT_FOUND");
      return mockResolve(found);
    }
    const r = await apiClient.get<{ seller: Record<string, any> }>(`/sellers/${id}`); // eslint-disable-line @typescript-eslint/no-explicit-any
    return mapSeller(r.seller);
  },

  /** Verified Sellers: verified businesses only, by name or social media handle. */
  async search(query: string, category = "All"): Promise<Seller[]> {
    const q = query.trim();
    if (env.useMockApi) {
      const needle = q.toLowerCase();
      return mockResolve(
        MOCK_SELLERS.filter(
          (s) =>
            s.verified &&
            (category === "All" || s.category === category) &&
            (s.name + " " + s.tagline).toLowerCase().includes(needle),
        ),
      );
    }
    const params = new URLSearchParams({ limit: "100" });
    if (q) params.set("q", q);
    if (category !== "All") params.set("category", category);
    const rows = await apiClient.getList<Record<string, any>>(`/sellers?${params}`, "sellers"); // eslint-disable-line @typescript-eslint/no-explicit-any
    return rows.map(mapSeller);
  },

  /** Admin-only: suspend hides a seller from buyer listings regardless of verification tier. */
  async toggleSuspend(id: string, suspended: boolean): Promise<Seller> {
    if (env.useMockApi) {
      const found = MOCK_SELLERS.find((s) => s.id === id);
      if (!found) return mockReject(`Seller ${id} not found`, 404, "NOT_FOUND");
      found.suspended = suspended;
      return mockResolve(found);
    }
    // Real suspension is an admin action on the user account.
    if (suspended) await apiClient.post(`/admin/users/${id}/suspend`, { reason: "Suspended by admin", days: 30 });
    else await apiClient.post(`/admin/users/${id}/unsuspend`);
    return this.getById(id).catch(() => ({ id, suspended } as Seller));
  },
};
