import { queryClient } from "@/lib/queryClient";
import { queryKeys } from "./queryKeys";

export async function invalidateGuiasQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.guias });
}

export async function invalidateTransporteQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.transporte });
}

export async function invalidatePlantillasQueries(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.plantillas }),
    queryClient.invalidateQueries({ queryKey: ["plantillas", "page"] }),
  ]);
}

export async function invalidateToursQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.tours });
}

export async function invalidateDashboardQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
}

export async function invalidateComprasQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.compras });
}

export async function invalidateVagosQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ["vagos"] });
}

export async function invalidateConfiguracionQueries(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.configuracion });
}

export async function invalidateCatalogQueries(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.metodosPagoActivos }),
    queryClient.invalidateQueries({ queryKey: queryKeys.terrenosActivos }),
    queryClient.invalidateQueries({ queryKey: queryKeys.estadosGuiaActivos }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tiposVehiculoActivos }),
    queryClient.invalidateQueries({ queryKey: queryKeys.relacionesEmergenciaActivas }),
    queryClient.invalidateQueries({ queryKey: queryKeys.nivelesExperienciaActivos }),
    queryClient.invalidateQueries({ queryKey: queryKeys.categoriasCompraActivas }),
    queryClient.invalidateQueries({ queryKey: queryKeys.administracion }),
  ]);
}

/** Invalidates tours lists, calendar windows and dashboard metrics after operational changes. */
export async function invalidateOperationalQueries(): Promise<void> {
  await Promise.all([invalidateToursQueries(), invalidateDashboardQueries(), invalidateComprasQueries()]);
}
