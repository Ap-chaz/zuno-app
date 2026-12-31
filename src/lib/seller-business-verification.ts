import { useAuth } from "@/hooks/useAuth";
import type { SellerVerificationTier } from "@/types/models";

/**
 * The seller's business level as the SERVER reports it (Tier 2 = business verified by an admin).
 * Nothing here can be changed from the browser.
 */
export function useSellerTier(): SellerVerificationTier {
  const { user } = useAuth();
  return (user?.sellerTier ?? 0) >= 2 ? "verified" : "unverified";
}
