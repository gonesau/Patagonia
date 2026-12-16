import { inscripcionesService } from "@/services/inscripcionesService";
import type { TourOcurrencia } from "@/types/tour.types";

/** Prefers the denormalized counter; falls back to a live count when missing. */
export async function resolveInscritosActivos(tour: TourOcurrencia): Promise<number> {
  if (typeof tour.inscritosActivos === "number") {
    return tour.inscritosActivos;
  }
  return inscripcionesService.countActivas(tour.id);
}
