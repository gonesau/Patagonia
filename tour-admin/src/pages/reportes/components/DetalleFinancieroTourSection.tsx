import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { TourDetailPanel } from "@/pages/tours/components/TourDetailPanel";
import type { TourOcurrencia } from "@/types/tour.types";

export interface FinanzasTourMetrics {
  inscripcionesActivas: number;
  cupoMaximo: number;
  ingresosEsperados: number;
  ingresosRecibidos: number;
  costoCompras: number;
  costoTransporte: number;
  costosExtras: number;
  costoTotal: number;
  margenGanancia: number;
  margenPorcentajeSobreIngresos: number;
  pagadoCompleto: number;
  pagoParcial: number;
  sinPagar: number;
  montoRecaudado: number;
  montoPendiente: number;
}

interface DetalleFinancieroTourSectionProps {
  toursCatalog: TourOcurrencia[];
  finanzasTourId: string;
  onFinanzasTourIdChange: (tourId: string) => void;
  finanzasError: string | null;
  finanzasLoading: boolean;
  finanzasMetrics: FinanzasTourMetrics | null;
  tourDetalle: TourOcurrencia | null;
}

export function DetalleFinancieroTourSection({
  toursCatalog,
  finanzasTourId,
  onFinanzasTourIdChange,
  finanzasError,
  finanzasLoading,
  finanzasMetrics,
  tourDetalle,
}: DetalleFinancieroTourSectionProps) {
  return (
    <Card className="mb-6">
      <h2 className="mb-3 font-heading text-lg text-content">Detalle y finanzas por tour</h2>
      <p className="mb-3 text-sm text-content-secondary">
        Seleccione una ocurrencia para ver cupos, ingresos esperados y recibidos, costos y margen.
      </p>
      <div className="mb-4 max-w-xl">
        <Select
          label="Tour"
          options={toursCatalog.map((tour) => ({
            value: tour.id,
            label: `${tour.nombre} — ${new Date(tour.fechaInicio).toLocaleDateString("es-SV")} (${tour.estado})`,
          }))}
          placeholderOption="Seleccione un tour"
          value={finanzasTourId}
          onChange={(event) => onFinanzasTourIdChange(event.target.value)}
        />
      </div>
      {finanzasError ? <p className="mb-3 text-sm text-signal-danger">{finanzasError}</p> : null}
      {finanzasLoading ? <p className="text-sm text-content-secondary">Cargando datos del tour…</p> : null}
      {!finanzasLoading && finanzasTourId && finanzasMetrics && tourDetalle ? (
        <TourDetailPanel
          costoCompras={finanzasMetrics.costoCompras}
          costoTotal={finanzasMetrics.costoTotal}
          costosExtras={finanzasMetrics.costosExtras}
          costoTransporte={finanzasMetrics.costoTransporte}
          cupoMaximo={finanzasMetrics.cupoMaximo}
          ingresosEsperados={finanzasMetrics.ingresosEsperados}
          ingresosRecibidos={finanzasMetrics.ingresosRecibidos}
          inscripcionesActivas={finanzasMetrics.inscripcionesActivas}
          margenGanancia={finanzasMetrics.margenGanancia}
          margenPorcentajeSobreIngresos={finanzasMetrics.margenPorcentajeSobreIngresos}
          montoPendiente={finanzasMetrics.montoPendiente}
          montoRecaudado={finanzasMetrics.montoRecaudado}
          pagadoCompleto={finanzasMetrics.pagadoCompleto}
          pagoParcial={finanzasMetrics.pagoParcial}
          selectedTour={tourDetalle}
          sinPagar={finanzasMetrics.sinPagar}
        />
      ) : null}
      {!finanzasLoading && !finanzasTourId ? (
        <p className="text-sm text-content-secondary">Elija un tour en la lista para cargar los indicadores.</p>
      ) : null}
    </Card>
  );
}
