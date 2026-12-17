import { useTransporteQuery } from "@/hooks/queries/useCatalogQueries";
import type { Transporte } from "@/types/transporte.types";

const NO_UNITS: Transporte[] = [];

/** Loads the transport catalog only when the caller is allowed to read it (transporte.view). */
export function useTransporteUnits(isAllowedToLoad: boolean): Transporte[] {
  const transporteQuery = useTransporteQuery(isAllowedToLoad);
  return transporteQuery.data ?? NO_UNITS;
}
