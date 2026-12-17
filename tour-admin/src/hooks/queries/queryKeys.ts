import type { PeriodFilter } from "@/services/dashboardService";
import type { UserRole } from "@/types/usuario.types";

export const queryKeys = {
  guias: ["guias"] as const,
  transporte: ["transporte"] as const,
  plantillas: ["plantillas"] as const,
  plantillasPage: (pageSize: number) => ["plantillas", "page", pageSize] as const,
  metodosPagoActivos: ["metodosPago", "activos"] as const,
  terrenosActivos: ["terrenos", "activos"] as const,
  estadosGuiaActivos: ["estadosGuia", "activos"] as const,
  tiposVehiculoActivos: ["tiposVehiculo", "activos"] as const,
  relacionesEmergenciaActivas: ["relacionesEmergencia", "activas"] as const,
  nivelesExperienciaActivos: ["nivelesExperiencia", "activos"] as const,
  categoriasCompraActivas: ["categoriasCompra", "activas"] as const,
  configuracion: ["configuracion"] as const,
  cuentasBancarias: ["cuentasBancarias"] as const,
  instruccionesEfectivo: ["configuracionPagos", "instruccionesEfectivo"] as const,
  tours: ["tours"] as const,
  toursPage: (role: UserRole | undefined, guiaId: string | undefined) =>
    ["tours", "page", role ?? "anon", guiaId ?? "all"] as const,
  toursBetween: (startIso: string, endIso: string, role: UserRole | undefined, guiaId: string | undefined) =>
    ["tours", "between", startIso, endIso, role ?? "anon", guiaId ?? "all"] as const,
  dashboard: (period: PeriodFilter, role: UserRole | undefined, guiaId: string | undefined) =>
    ["dashboard", period, role ?? "anon", guiaId ?? "all"] as const,
  compras: ["compras"] as const,
  vagosPage: (pageSize: number, search: string) => ["vagos", "page", pageSize, search] as const,
  administracion: ["administracion"] as const,
};
