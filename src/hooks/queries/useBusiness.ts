import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  businessService,
  type BusinessApplication,
  type BusinessProfile,
  type Period,
} from "@/services/business.service";

const all = ["business"] as const;

export const useBusiness = () =>
  useQuery({ queryKey: [...all, "status"], queryFn: () => businessService.status() });
export const useBusinessOverview = (days: Period, enabled = true) =>
  useQuery({
    queryKey: [...all, "overview", days],
    queryFn: () => businessService.overview(days),
    placeholderData: (old) => old,
    enabled,
  });
export const useStatement = (month: string) =>
  useQuery({ queryKey: [...all, "statement", month], queryFn: () => businessService.statement(month) });
function useChange<A>(run: (a: A) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => client.invalidateQueries({ queryKey: all }),
  });
}

export const useApplyForBusiness = () =>
  useChange((a: BusinessApplication) => businessService.apply(a));
export const useSaveBusiness = () => useChange((p: BusinessProfile) => businessService.saveProfile(p));
