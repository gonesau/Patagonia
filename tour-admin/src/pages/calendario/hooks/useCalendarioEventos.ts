import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toursService } from "@/services/toursService";
import { queryKeys } from "@/hooks/queries/queryKeys";
import { usePermissions } from "@/hooks/usePermissions";
import { resolveInscritosActivos } from "@/utils/inscritosActivos";
import type { TourOcurrencia } from "@/types/tour.types";
import type { UsuarioSistema } from "@/types/usuario.types";

export interface CalendarRange {
  start: Date;
  end: Date;
}

export interface CalendarTourEvent {
  id: string;
  nombre: string;
  start: Date;
  end: Date;
  estado: TourOcurrencia["estado"];
  guiaIds: string[];
  inscritos: number;
  cupoMaximo: number;
}

function resolveGuiaIds(tour: TourOcurrencia): string[] {
  if (tour.guiaIds?.length) {
    return tour.guiaIds;
  }
  return tour.guiaId ? [tour.guiaId] : [];
}

async function loadCalendarEvents(
  range: CalendarRange,
  profile: UsuarioSistema | null,
  options: { restrictToAssignedGuia: boolean },
): Promise<CalendarTourEvent[]> {
  const tours = await toursService.listBetween(range.start, range.end, {
    guiaId: options.restrictToAssignedGuia ? (profile?.guiaId ?? "") : undefined,
    viewerRole: profile?.rol,
  });
  return Promise.all(
    tours.map(async (tour) => ({
      id: tour.id,
      nombre: tour.nombre,
      start: new Date(tour.fechaInicio),
      end: new Date(tour.fechaFin),
      estado: tour.estado,
      guiaIds: resolveGuiaIds(tour),
      inscritos: await resolveInscritosActivos(tour),
      cupoMaximo: tour.cupoMaximo,
    })),
  );
}

export function useCalendarioEventos(range: CalendarRange | null, profile: UsuarioSistema | null) {
  const { restrictsAssignedTours } = usePermissions();
  return useQuery({
    queryKey: queryKeys.toursBetween(
      range?.start.toISOString() ?? "",
      range?.end.toISOString() ?? "",
      profile?.rol,
      restrictsAssignedTours ? profile?.guiaId : undefined,
    ),
    queryFn: () =>
      loadCalendarEvents(range as CalendarRange, profile, {
        restrictToAssignedGuia: restrictsAssignedTours,
      }),
    enabled: range !== null && profile !== null,
    placeholderData: keepPreviousData,
  });
}
