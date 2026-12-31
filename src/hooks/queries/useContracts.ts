import { MIN_DEAL_KES } from "@/lib/fees";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contractsService } from "@/services/contracts.service";
import { transactionsService } from "@/services/transactions.service";
import { transactionKeys } from "@/hooks/queries/useTransactions";

export const contractKeys = { all: ["contracts"] as const };

export function useContracts() {
  return useQuery({ queryKey: contractKeys.all, queryFn: () => contractsService.list() });
}

export function useCreateContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: contractsService.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: contractKeys.all }),
  });
}

export function useRespondToContract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; action: "confirm" | "reject"; text: string }) => {
      if (input.action === "confirm") {
        await contractsService.confirm(input.id, input.text);
        // Agreed: create the payable transaction right away; the buyer is texted the link.
        try {
          return await contractsService.createTransaction(input.id);
        } catch {
          throw new Error(
            "You agreed, but the payment link wasn't made. Tap Send payment link to try again.",
          );
        }
      }
      await contractsService.reject(input.id, input.text);
      return null;
    },
    // Also after a failure: agreeing may have worked even when the next step didn't.
    onSettled: () => {
      qc.invalidateQueries({ queryKey: contractKeys.all });
      qc.invalidateQueries({ queryKey: transactionKeys.all });
    },
  });
}

/** Seller: make the payable deal for a request that was agreed but never got one. */
export function useCreateDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: contractsService.createTransaction,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: contractKeys.all });
      qc.invalidateQueries({ queryKey: transactionKeys.all });
    },
  });
}

export function useFeeQuote(amount: number) {
  return useQuery({
    queryKey: ["fee-quote", amount],
    queryFn: () => transactionsService.quote(amount),
    enabled: amount >= MIN_DEAL_KES,
    placeholderData: (prev) => prev,
  });
}
