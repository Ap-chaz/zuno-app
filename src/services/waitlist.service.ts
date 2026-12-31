import { apiClient } from "@/lib/api/client";
import { mockResolve } from "@/lib/api/mock-adapter";
import { env } from "@/config/env";

export const waitlistService = {
  /** Resolves only once the API has accepted the address; rejects with ApiError otherwise. */
  async join(email: string): Promise<void> {
    if (env.useMockApi) {
      await mockResolve({ ok: true });
      return;
    }
    await apiClient.post("/waitlist", { email: email.trim().toLowerCase(), source: "homepage" });
  },
};
