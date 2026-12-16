import { Select, type SelectOption } from "@/components/ui/Select";
import { ESTADOS_TOUR } from "@/types/estadoTour.types";

interface CalendarioFiltrosProps {
  guiaOptions: SelectOption[];
  guiaFilter: string;
  estadoFilter: string;
  isGuiaFilterLocked: boolean;
  onGuiaFilterChange: (guiaId: string) => void;
  onEstadoFilterChange: (estado: string) => void;
}

const ESTADO_OPTIONS: SelectOption[] = ESTADOS_TOUR.map((estado) => ({ value: estado.id, label: estado.nombre }));

export function CalendarioFiltros({
  guiaOptions,
  guiaFilter,
  estadoFilter,
  isGuiaFilterLocked,
  onGuiaFilterChange,
  onEstadoFilterChange,
}: CalendarioFiltrosProps) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Select
        disabled={isGuiaFilterLocked}
        label="Filtrar por guía"
        onChange={(event) => onGuiaFilterChange(event.target.value)}
        options={guiaOptions}
        placeholderOption="Todos"
        value={guiaFilter}
      />
      <Select
        label="Filtrar por estado"
        onChange={(event) => onEstadoFilterChange(event.target.value)}
        options={ESTADO_OPTIONS}
        placeholderOption="Todos"
        value={estadoFilter}
      />
    </div>
  );
}
