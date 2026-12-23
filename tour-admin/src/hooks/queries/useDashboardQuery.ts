import { useQuery } from "@tanstack/react-query";
import type { Role } from "@/domain/roles";
import { getDashboardMetrics, type PeriodFilter } from "@/services/dashboardService";
import { OPERATIONAL_STALE_TIME_MS } from "@/lib/queryClient";
import type { UsuarioSistema } from "@/types/usuario.types";
import { queryKeys } from "./queryKeys";

export function useDashboardQuery(
  profile: UsuarioSistema | null,
  period: PeriodFilter,
  roleDefinition?: Role | null,
) {
  return useQuery({
    queryKey: queryKeys.dashboard(period, profile?.rol, profile?.guiaId),
    queryFn: () =>
      getDashboardMetrics(
        { rol: profile!.rol, guiaId: profile!.guiaId, roleDefinition },
        period,
      ),
    enabled: profile !== null,
    staleTime: OPERATIONAL_STALE_TIME_MS,
  });
}
