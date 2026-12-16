import { ESTADOS_TOUR } from "@/types/estadoTour.types";
import { getEstadoTourColor } from "@/theme/estadoTourStyles";

export function EstadoTourLegend() {
  return (
    <ul aria-label="Leyenda de estados" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-content-secondary">
      {ESTADOS_TOUR.map((estado) => (
        <li key={estado.id} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: getEstadoTourColor(estado.id) }}
          />
          {estado.nombre}
        </li>
      ))}
    </ul>
  );
}
