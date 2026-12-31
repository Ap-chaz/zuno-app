import { apiClient } from "@/lib/api/client";
import { toIso } from "@/lib/api/mappers";

export interface MerchantKey {
  id: number;
  label: string;
  mode: "test" | "live";
  public_key: string;
  secret_key_prefix: string;
  webhook_url: string | null;
  webhook_secret_prefix: string;
  allowed_origins: string[];
  is_active: boolean;
  created_at: string;
}

export interface WebhookLog {
  id: number;
  event: string;
  transaction_id: string;
  mode: "test" | "live";
  status: "PENDING" | "DELIVERED" | "FAILED";
  attempts: number;
  last_error: string | null;
  created_at: string;
}

export interface KeyInput {
  label: string;
  webhook_url: string | null;
  allowed_origins: string[];
}

const root = "/seller/developers/keys";

export const developersService = {
  list: async () => {
    const res = await apiClient.get<{
      keys: MerchantKey[];
      webhook_logs: WebhookLog[];
      can_go_live: boolean;
    }>(root);
    return {
      ...res,
      webhook_logs: res.webhook_logs.map((l) => ({ ...l, created_at: toIso(l.created_at) })),
    };
  },
  create: (input: KeyInput & { mode: "test" | "live" }) =>
    apiClient.post<{ key: MerchantKey; secret_key: string; webhook_secret: string }>(root, input),
  update: (id: number, input: Partial<KeyInput> & { rotate_webhook_secret?: true }) =>
    apiClient.patch<{ key: MerchantKey; webhook_secret?: string }>(`${root}/${id}`, input),
  revoke: (id: number) => apiClient.delete<{ ok: boolean }>(`${root}/${id}`),
};
