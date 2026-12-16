import { useQuery } from "@tanstack/react-query";
import { configuracionService } from "@/services/configuracionService";
import { CATALOG_STALE_TIME_MS } from "@/lib/queryClient";
import { queryKeys } from "./queryKeys";

export function useConfiguracionQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.configuracion,
    queryFn: () => configuracionService.get(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}
