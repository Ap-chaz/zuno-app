import { apiClient } from "@/lib/api/client";
import { toIso } from "@/lib/api/mappers";
import { calculateFlatFee } from "@/lib/fees";

/** Checkout on sellers' own websites: the shopper has no account, only a session or a private link. */
export interface PayState {
  session_id: string;
  mode: "test" | "live";
  status: "OPEN" | "PAID" | "EXPIRED";
  transaction_id: string | null;
  api_ref: string | null;
  deal_status: string | null;
  last_failure: string | null;
  test_deal_url?: string;
}

export interface CheckoutSession extends PayState {
  seller: { name: string; verified: boolean };
  item_name: string;
  item_description: string | null;
  redirect_url: string | null;
  fee_breakdown: { item_price: number; buyer_fee_share: number; buyer_pays: number };
  buyer?: { name: string | null; phone: string | null; email: string | null };
}

export type GuestDealStatus =
  | "FUNDED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "INSPECTION"
  | "COMPLETED"
  | "DISPUTED"
  | "RESOLVED"
  | "REFUNDED";

export interface GuestDeal {
  id: string;
  status: GuestDealStatus;
  is_test: boolean;
  item_name: string;
  api_ref: string | null;
  tracking_number: string | null;
  courier_name: string | null;
  shipping_receipt_url: string | null;
  payment_reference: string | null;
  funded_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  inspection_ends_at: string | null;
  completed_at: string | null;
  amount: number;
  buyer_fee_share: number;
  buyer_pays: number;
  seller: { name: string; verified: boolean };
  dispute: { status: string; resolution: string | null; buyer_gets: number } | null;
}

const session = (id: string) => `/v1/checkout/sessions/${encodeURIComponent(id)}`;
const deal = (id: string) => `/v1/deals/${encodeURIComponent(id)}`;

/** The demo on the public Developers page. It never talks to the server. */
export const DEMO_SESSION = "demo";
export const DEMO_ORDER = { item: "Leather bag", price: 2500 };

function demoSession(): CheckoutSession {
  const fee = calculateFlatFee(DEMO_ORDER.price);
  return {
    session_id: DEMO_SESSION,
    mode: "test",
    status: "OPEN",
    transaction_id: null,
    api_ref: null,
    deal_status: null,
    last_failure: null,
    seller: { name: "Pretend Shop", verified: true },
    item_name: DEMO_ORDER.item,
    item_description: null,
    redirect_url: null,
    fee_breakdown: {
      item_price: fee.itemPrice,
      buyer_fee_share: fee.buyerFeeShare,
      buyer_pays: fee.buyerDeposit,
    },
  };
}

type PayAnswer = PayState & { instruction?: string; authorization_url?: string };

export const checkoutService = {
  get: async (id: string): Promise<CheckoutSession> =>
    id === DEMO_SESSION ? demoSession() : apiClient.get<CheckoutSession>(session(id)),
  pay: async (
    id: string,
    buyer: { name: string; phone: string; email: string },
  ): Promise<PayAnswer> => {
    if (id !== DEMO_SESSION) return apiClient.post<PayAnswer>(`${session(id)}/pay`, buyer);
    await new Promise((done) => setTimeout(done, 1500));
    return { ...demoSession(), status: "PAID", deal_status: "FUNDED" };
  },
  status: (id: string) => apiClient.get<PayState>(`${session(id)}/status`),

  deal: async (id: string, sig: string): Promise<GuestDeal> => {
    const path = `${deal(id)}?sig=${encodeURIComponent(sig)}`;
    const { deal: d } = await apiClient.get<{ deal: GuestDeal }>(path);
    const time = (v: string | null) => (v ? toIso(v) : null);
    return {
      ...d,
      funded_at: time(d.funded_at),
      shipped_at: time(d.shipped_at),
      delivered_at: time(d.delivered_at),
      inspection_ends_at: time(d.inspection_ends_at),
      completed_at: time(d.completed_at),
    };
  },
  confirm: (id: string, sig: string) => apiClient.post(`${deal(id)}/confirm`, { sig }),
  approve: (id: string, sig: string) => apiClient.post(`${deal(id)}/approve`, { sig }),
  dispute: (id: string, sig: string, category: string, description: string) =>
    apiClient.post(`${deal(id)}/dispute`, { sig, category, description }),
};
