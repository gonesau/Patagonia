import { useQuery } from "@tanstack/react-query";
import { comprasService } from "@/services/comprasService";
import { OPERATIONAL_STALE_TIME_MS } from "@/lib/queryClient";
import { queryKeys } from "./queryKeys";

const COMPRAS_DASHBOARD_PAGE_SIZE = 200;

/** First page of purchases for the Compras dashboard (avoids unbounded listAll). */
export function useComprasAllQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.compras,
    queryFn: async () => {
      const page = await comprasService.listPage({ pageSize: COMPRAS_DASHBOARD_PAGE_SIZE });
      return page.items;
    },
    staleTime: OPERATIONAL_STALE_TIME_MS,
    enabled: isEnabled,
  });
}
