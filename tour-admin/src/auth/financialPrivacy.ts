import type { Inscripcion } from "@/types/inscripcion.types";
import type { TourOcurrencia } from "@/types/tour.types";
import { canViewFinancial, getDefaultRoleById, type Role } from "@/domain/roles";
import type { UserRole } from "@/types/usuario.types";

function resolveFinancialAccess(
  roleOrDefinition: UserRole | Role | null | undefined,
): boolean {
  if (!roleOrDefinition) {
    return false;
  }
  if (typeof roleOrDefinition === "string") {
    return canViewFinancial(getDefaultRoleById(roleOrDefinition));
  }
  return canViewFinancial(roleOrDefinition);
}

export function stripTourFinancials(
  tour: TourOcurrencia,
  role: UserRole | Role | null | undefined,
): TourOcurrencia {
  if (resolveFinancialAccess(role)) {
    return tour;
  }
  return { ...tour, precioVenta: 0, costoTransporte: 0, costosExtras: 0 };
}

export function stripInscripcionFinancials(
  inscripcion: Inscripcion,
  role: UserRole | Role | null | undefined,
): Inscripcion {
  if (resolveFinancialAccess(role)) {
    return inscripcion;
  }
  return {
    ...inscripcion,
    montoTotal: 0,
    montoCobrado: 0,
    montoDevuelto: 0,
    montoPagado: 0,
    estadoPago: "pendiente",
  };
}
