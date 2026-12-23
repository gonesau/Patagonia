import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Table } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { toursService } from "@/services/toursService";
import { pagosService } from "@/services/pagosService";
import { devolucionesService } from "@/services/devolucionesService";
import { calcularNetoCaja } from "@/domain/ledgerInscripcion";
import { comprasService } from "@/services/comprasService";
import { inscripcionesService } from "@/services/inscripcionesService";
import { calculateTourMargin } from "@/utils/financiero.utils";
import { generateVagosListPdf } from "@/utils/pdf.utils";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { registerAuditLog } from "@/services/auditoriaService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import type { TourOcurrencia } from "@/types/tour.types";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Compra } from "@/types/compra.types";
import { DetalleFinancieroTourSection } from "./components/DetalleFinancieroTourSection";

function startOfCurrentMonth(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

function endOfCurrentMonth(): string {
  const d = new Date();
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`;
}

export function ReportesPage() {
  const { profile } = useAuth();
  const { canViewFinancial } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [toursCatalog, setToursCatalog] = useState<TourOcurrencia[]>([]);
  const [selectedTourId, setSelectedTourId] = useState<string>("");
  const tourParam = searchParams.get("tour");
  const finanzasTourId =
    selectedTourId || (tourParam && toursCatalog.some((t) => t.id === tourParam) ? tourParam : "");
  const [tourDetalle, setTourDetalle] = useState<TourOcurrencia | null>(null);
  const [inscripcionesFinanzas, setInscripcionesFinanzas] = useState<Inscripcion[]>([]);
  const [comprasFinanzas, setComprasFinanzas] = useState<Compra[]>([]);
  const [finanzasError, setFinanzasError] = useState<string | null>(null);
  const [finanzasLoading, setFinanzasLoading] = useState<boolean>(false);

  const [fechaDesde, setFechaDesde] = useState<string>(() => startOfCurrentMonth());
  const [fechaHasta, setFechaHasta] = useState<string>(() => endOfCurrentMonth());
  const [soloRealizados, setSoloRealizados] = useState<boolean>(true);
  const [rows, setRows] = useState<Array<[string, string, string, string, string]>>([]);
  const [comprasGeneralesTotal, setComprasGeneralesTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const page = await toursService.listPage({ pageSize: 200 });
        setToursCatalog(
          page.items.sort((a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime()),
        );
      } catch (error) {
        setFinanzasError(toServiceErrorMessage(error));
      }
    };
    void loadCatalog();
  }, []);

  const handleFinanzasTourIdChange = (nextTourId: string) => {
    setSelectedTourId(nextTourId);
    if (tourParam) {
      const next = new URLSearchParams(searchParams);
      next.delete("tour");
      setSearchParams(next, { replace: true });
    }
    if (!nextTourId) {
      setTourDetalle(null);
      setInscripcionesFinanzas([]);
      setComprasFinanzas([]);
      setFinanzasLoading(false);
    }
  };

  useEffect(() => {
    if (!finanzasTourId) {
      return;
    }
    let cancelled = false;
    const load = async () => {
      setFinanzasLoading(true);
      setFinanzasError(null);
      try {
        const [tour, inscripcionesData, comprasData] = await Promise.all([
          toursService.getById(finanzasTourId),
          inscripcionesService.listByTour(finanzasTourId, { canViewFinancials: canViewFinancial }),
          comprasService.listByTour(finanzasTourId),
        ]);
        if (cancelled) {
          return;
        }
        setTourDetalle(tour);
        setInscripcionesFinanzas(inscripcionesData);
        setComprasFinanzas(comprasData);
      } catch (error) {
        if (!cancelled) {
          setFinanzasError(toServiceErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setFinanzasLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [finanzasTourId, canViewFinancial]);

  const finanzasMetrics = useMemo(() => {
    if (!finanzasTourId || !tourDetalle) {
      return null;
    }
    const activas = inscripcionesFinanzas.filter((i) => i.estado !== "cancelado");
    const inscripcionesActivas = activas.length;
    const ingresosRecibidos = inscripcionesFinanzas.reduce((total, item) => total + item.montoPagado, 0);
    const ingresosEsperados = activas.reduce((total, item) => total + (item.montoTotal ?? tourDetalle.precioVenta), 0);
    const costoCompras = comprasFinanzas.reduce((total, item) => total + item.monto, 0);
    const financial = calculateTourMargin(
      ingresosRecibidos,
      tourDetalle.costoTransporte ?? 0,
      costoCompras,
      tourDetalle.costosExtras ?? 0,
      ingresosEsperados,
    );
    let pagadoCompleto = 0;
    let pagoParcial = 0;
    let sinPagar = 0;
    let montoRecaudado = 0;
    let montoPendiente = 0;
    for (const inscripcion of activas) {
      montoRecaudado += inscripcion.montoPagado;
      montoPendiente += Math.max(0, inscripcion.montoTotal - inscripcion.montoPagado);
      if (inscripcion.estadoPago === "completo") {
        pagadoCompleto += 1;
      } else if (inscripcion.estadoPago === "parcial") {
        pagoParcial += 1;
      } else {
        sinPagar += 1;
      }
    }
    return {
      inscripcionesActivas,
      cupoMaximo: tourDetalle.cupoMaximo,
      ingresosEsperados,
      ingresosRecibidos,
      costoCompras,
      costoTransporte: tourDetalle.costoTransporte ?? 0,
      costosExtras: tourDetalle.costosExtras ?? 0,
      pagadoCompleto,
      pagoParcial,
      sinPagar,
      montoRecaudado,
      montoPendiente,
      ...financial,
    };
  }, [finanzasTourId, tourDetalle, inscripcionesFinanzas, comprasFinanzas]);

  const totales = useMemo(() => {
    let ing = 0;
    let costo = 0;
    let margen = 0;
    for (const row of rows) {
      ing += Number.parseFloat(row[1].replace(/[^0-9.-]/g, "")) || 0;
      costo += Number.parseFloat(row[2].replace(/[^0-9.-]/g, "")) || 0;
      margen += Number.parseFloat(row[3].replace(/[^0-9.-]/g, "")) || 0;
    }
    return { ingresos: ing, costos: costo, margen };
  }, [rows]);

  const buildReport = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const desde = new Date(`${fechaDesde}T00:00:00`);
      const hasta = new Date(`${fechaHasta}T23:59:59`);
      if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime()) || desde > hasta) {
        setErrorMessage("Revise el rango de fechas.");
        return;
      }
      const hastaExclusive = new Date(hasta.getTime() + 1);
      const [tours, pagosPeriodo, devolucionesPeriodo, comprasPeriodo] = await Promise.all([
        toursService.listBetween(desde, hastaExclusive),
        pagosService.listBetweenFechas(desde, hasta),
        devolucionesService.listBetweenFechas(desde, hasta),
        comprasService.listBetweenFechas(desde, hasta),
      ]);
      const filtered = tours.filter((tour) => !soloRealizados || tour.estado === "realizado");
      const pagosByTour = new Map<string, number>();
      for (const pago of pagosPeriodo) {
        pagosByTour.set(pago.tourId, (pagosByTour.get(pago.tourId) ?? 0) + pago.monto);
      }
      const devolucionesByTour = new Map<string, number>();
      for (const devolucion of devolucionesPeriodo) {
        devolucionesByTour.set(devolucion.tourId, (devolucionesByTour.get(devolucion.tourId) ?? 0) + devolucion.monto);
      }
      const comprasByTour = new Map<string, number>();
      let comprasGeneralesSum = 0;
      for (const compra of comprasPeriodo) {
        if (!compra.tourId) {
          comprasGeneralesSum += compra.monto;
          continue;
        }
        comprasByTour.set(compra.tourId, (comprasByTour.get(compra.tourId) ?? 0) + compra.monto);
      }
      const reportRows = filtered.map((tour) => {
        const ingresos = calcularNetoCaja(pagosByTour.get(tour.id) ?? 0, devolucionesByTour.get(tour.id) ?? 0);
        const costoCompras = comprasByTour.get(tour.id) ?? 0;
        const margin = calculateTourMargin(
          ingresos,
          tour.costoTransporte ?? 0,
          costoCompras,
          tour.costosExtras ?? 0,
        );
        const fecha = new Date(tour.fechaInicio).toLocaleDateString("es-SV");
        return [
          tour.nombre,
          `$${ingresos.toFixed(2)}`,
          `$${margin.costoTotal.toFixed(2)}`,
          `$${margin.margenGanancia.toFixed(2)}`,
          fecha,
        ] as [string, string, string, string, string];
      });
      setRows(reportRows);
      setComprasGeneralesTotal(comprasGeneralesSum);
    } catch (error) {
      setErrorMessage(toServiceErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const exportReport = async () => {
    if (!profile) {
      return;
    }
    const columnas = ["Tour", "Ingresos", "Costos", "Margen", "Fecha salida"];
    const footerRows: string[][] = [
      ["Totales", `$${totales.ingresos.toFixed(2)}`, `$${totales.costos.toFixed(2)}`, `$${totales.margen.toFixed(2)}`, ""],
      ["Compras generales (no tour)", `$${comprasGeneralesTotal.toFixed(2)}`, "", "", ""],
    ];
    try {
      const pdf = await generateVagosListPdf(
        "Reporte financiero",
        [...rows.map((r) => [...r]), ...footerRows],
        columnas,
      );
      const safeDesde = fechaDesde.replaceAll("-", "");
      const safeHasta = fechaHasta.replaceAll("-", "");
      pdf.save(`reporte_financiero_${safeDesde}_${safeHasta}.pdf`);
      void registerAuditLog({
        usuarioId: profile.id,
        usuarioEmail: profile.email,
        accion: "export",
        entidad: "reporte_financiero",
        entidadId: `${fechaDesde}_${fechaHasta}`,
      });
    } catch (error) {
      console.error("[ReportesPage] Error al exportar PDF:", error);
      setErrorMessage(toServiceErrorMessage(error));
    }
  };

  return (
    <>
      <PageHeader
        title="Reportes Financieros"
        description="Detalle y finanzas por ocurrencia, y consolidado por rango de fechas."
      />

      <DetalleFinancieroTourSection
        toursCatalog={toursCatalog}
        finanzasTourId={finanzasTourId}
        onFinanzasTourIdChange={handleFinanzasTourIdChange}
        finanzasError={finanzasError}
        finanzasLoading={finanzasLoading}
        finanzasMetrics={finanzasMetrics}
        tourDetalle={finanzasTourId ? tourDetalle : null}
      />

      <Card>
        <h2 className="mb-3 font-heading text-lg text-content">Reporte consolidado</h2>
        <p className="mb-4 text-sm text-content-secondary">Ingresos, costos y margen por ocurrencia en un rango de fechas.</p>
        <div className="mb-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Input label="Desde" type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />
          <Input label="Hasta" type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} />
          <label className="flex items-end gap-2 pb-2 text-sm text-content md:col-span-2">
            <input
              type="checkbox"
              checked={soloRealizados}
              onChange={(e) => setSoloRealizados(e.target.checked)}
              className="h-4 w-4 rounded border-separator"
            />
            Solo tours realizados
          </label>
        </div>
        {errorMessage ? <p className="mb-3 text-sm text-signal-danger">{errorMessage}</p> : null}
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <Button
            className="inline-flex items-center justify-center gap-2"
            onClick={() => void buildReport()}
            disabled={isLoading}
          >
            <FileSpreadsheet size={16} strokeWidth={1.8} />
            {isLoading ? "Generando..." : "Generar reporte"}
          </Button>
          <Button
            className="inline-flex items-center justify-center gap-2"
            variant="secondary"
            onClick={() => void exportReport()}
            disabled={!rows.length}
          >
            <FileDown size={16} strokeWidth={1.8} />
            Exportar PDF
          </Button>
        </div>
        <div className="mb-3 rounded-md bg-accent/10 p-3 text-sm text-content">
          Compras generales (no asociadas a tour): ${comprasGeneralesTotal.toFixed(2)}
        </div>
        <Table
          emptyMessage="No hay datos para el rango seleccionado."
          headers={["Tour", "Ingresos", "Costos", "Margen", "Fecha salida"]}
          rows={rows.map((row, index) => ({
            key: `${row[0]}-${row[4]}-${index}`,
            cells: [row[0], row[1], row[2], row[3], row[4]],
          }))}
        />
        {rows.length > 0 ? (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-separator bg-card-muted p-3 text-sm font-medium text-content sm:grid-cols-4">
            <div>
              <span className="block text-xs text-content-secondary">Ingresos</span>
              <span className="font-mono">${totales.ingresos.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-xs text-content-secondary">Costos</span>
              <span className="font-mono">${totales.costos.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-xs text-content-secondary">Margen</span>
              <span className="font-mono">${totales.margen.toFixed(2)}</span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="block text-xs text-content-secondary">Totales</span>
              <span>{rows.length} tours</span>
            </div>
          </div>
        ) : null}
      </Card>
    </>
  );
}
