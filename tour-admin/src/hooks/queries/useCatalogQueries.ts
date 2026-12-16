import { useQuery } from "@tanstack/react-query";
import { categoriasCompraService } from "@/services/categoriasCompraService";
import { estadosGuiaService } from "@/services/estadosGuiaService";
import { guiasService } from "@/services/guiasService";
import { metodosPagoService } from "@/services/metodosPagoService";
import { nivelesExperienciaService } from "@/services/nivelesExperienciaService";
import { plantillasService } from "@/services/plantillasService";
import { relacionesEmergenciaService } from "@/services/relacionesEmergenciaService";
import { terrenosService } from "@/services/terrenosService";
import { tiposVehiculoService } from "@/services/tiposVehiculoService";
import { transporteService } from "@/services/transporteService";
import { CATALOG_STALE_TIME_MS } from "@/lib/queryClient";
import { queryKeys } from "./queryKeys";

export function useGuiasQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.guias,
    queryFn: () => guiasService.list(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useTransporteQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.transporte,
    queryFn: () => transporteService.list(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useMetodosPagoActivosQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.metodosPagoActivos,
    queryFn: () => metodosPagoService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function usePlantillasQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.plantillas,
    queryFn: () => plantillasService.list(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function usePlantillasPageQuery(pageSize = 200, isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.plantillasPage(pageSize),
    queryFn: async () => {
      const result = await plantillasService.listPage({ pageSize });
      return result.items;
    },
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useTerrenosActivosQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.terrenosActivos,
    queryFn: () => terrenosService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useEstadosGuiaActivosQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.estadosGuiaActivos,
    queryFn: () => estadosGuiaService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useTiposVehiculoActivosQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.tiposVehiculoActivos,
    queryFn: () => tiposVehiculoService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useRelacionesEmergenciaActivasQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.relacionesEmergenciaActivas,
    queryFn: () => relacionesEmergenciaService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useNivelesExperienciaActivosQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.nivelesExperienciaActivos,
    queryFn: () => nivelesExperienciaService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}

export function useCategoriasCompraActivasQuery(isEnabled = true) {
  return useQuery({
    queryKey: queryKeys.categoriasCompraActivas,
    queryFn: () => categoriasCompraService.listActive(),
    staleTime: CATALOG_STALE_TIME_MS,
    enabled: isEnabled,
  });
}
