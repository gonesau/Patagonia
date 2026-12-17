import { guiasService } from "@/services/guiasService";
import { inscripcionesService } from "@/services/inscripcionesService";
import { pagosService } from "@/services/pagosService";
import { devolucionesService } from "@/services/devolucionesService";
import { calcularNetoCaja, resolverEstadoPago } from "@/domain/ledgerInscripcion";
import { toursService } from "@/services/toursService";
import { transporteService } from "@/services/transporteService";
import { formatPhone } from "@/utils/inputMasks";
import { ServiceError } from "@/services/serviceErrors";
import type { TourVagosPdfData } from "@/utils/pdf.utils";

// The report also reads pagos and devoluciones, which Firestore only serves to roles with verFinanzas.
const FINANCIAL_REPORT_ACCESS = { canViewFinancials: true };

function toDateTime(value: Date): string {
  return new Intl.DateTimeFormat("es-SV", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(value);
}

const currencyUsd = new Intl.NumberFormat("es-SV", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCurrencyUsd(value: number): string {
  return currencyUsd.format(value);
}

function formatContact(email?: string, telefono?: string): string {
  const parts = [email?.trim(), telefono?.trim() ? formatPhone(telefono) : undefined].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : "—";
}

export async function buildTourVagosReport(tourId: string): Promise<TourVagosPdfData> {
  const [selectedTour, inscripciones, pagos, devoluciones] = await Promise.all([
    toursService.getById(tourId),
    inscripcionesService.listByTour(tourId, FINANCIAL_REPORT_ACCESS),
    pagosService.listByTour(tourId),
    devolucionesService.listByTour(tourId),
  ]);

  if (!selectedTour) {
    throw new ServiceError("No se encontró el tour seleccionado para generar el PDF.");
  }

  const selectedGuideIds =
    selectedTour.guiaIds && selectedTour.guiaIds.length > 0
      ? selectedTour.guiaIds
      : selectedTour.guiaId
        ? [selectedTour.guiaId]
        : [];
  const [guides, transport] = await Promise.all([
    Promise.all(selectedGuideIds.map((guideId) => guiasService.getById(guideId))),
    selectedTour.transporteId ? transporteService.getById(selectedTour.transporteId) : Promise.resolve(null),
  ]);
  const guideNames = guides
    .filter((guide): guide is NonNullable<typeof guide> => Boolean(guide))
    .map((guide) => `${guide.nombre} ${guide.apellido}`);
  const paymentsByInscription = pagos.reduce<Record<string, typeof pagos>>((accumulator, payment) => {
    if (!accumulator[payment.inscripcionId]) {
      accumulator[payment.inscripcionId] = [];
    }
    accumulator[payment.inscripcionId].push(payment);
    return accumulator;
  }, {});
  const refundsByInscription = devoluciones.reduce<Record<string, typeof devoluciones>>((accumulator, refund) => {
    if (!accumulator[refund.inscripcionId]) {
      accumulator[refund.inscripcionId] = [];
    }
    accumulator[refund.inscripcionId].push(refund);
    return accumulator;
  }, {});

  let pagadoCompleto = 0;
  let parcial = 0;
  let sinPagar = 0;
  let recaudado = 0;
  let pendiente = 0;

  const rows = inscripciones
    .filter((i) => i.estado !== "cancelado")
    .map((inscripcion) => {
      const inscriptionPayments = (paymentsByInscription[inscripcion.id] ?? []).sort(
        (first, second) => new Date(first.fecha).getTime() - new Date(second.fecha).getTime(),
      );
      const inscriptionRefunds = refundsByInscription[inscripcion.id] ?? [];
      const netoCobrado = calcularNetoCaja(
        inscriptionPayments.reduce((total, payment) => total + payment.monto, 0),
        inscriptionRefunds.reduce((total, refund) => total + refund.monto, 0),
      );
      const estadoPago = resolverEstadoPago(netoCobrado, inscripcion.montoTotal);
      const saldo = Math.max(inscripcion.montoTotal - netoCobrado, 0);
      recaudado += netoCobrado;
      pendiente += saldo;
      if (estadoPago === "completo") {
        pagadoCompleto += 1;
      } else if (estadoPago === "parcial") {
        parcial += 1;
      } else {
        sinPagar += 1;
      }
      const paymentMethods = Array.from(new Set(inscriptionPayments.map((item) => item.metodoPago).filter(Boolean)));

      return {
        fullName: saldo > 0.01 ? `* ${inscripcion.vagoNombre}` : inscripcion.vagoNombre,
        contact: formatContact(inscripcion.vagoEmail, inscripcion.vagoTelefono),
        advance: formatCurrencyUsd(netoCobrado),
        complement: formatCurrencyUsd(saldo),
        paymentMethods: paymentMethods.length > 0 ? paymentMethods.join(", ") : "Sin pagos",
      };
    });

  return {
    tourName: selectedTour.nombre,
    scheduledDateTime: toDateTime(new Date(selectedTour.fechaInicio)),
    guidesLabel: guideNames.length > 0 ? guideNames.join(", ") : "Guía no asignado",
    rows,
    footer: {
      totalVagos: rows.length,
      pagadoCompleto,
      parcial,
      sinPagar,
      recaudado,
      pendiente,
    },
    transportDetails: transport
      ? [
          `Empresa: ${transport.empresa}`,
          `Motorista: ${transport.motorista}`,
          `Vehículo: ${transport.marca} ${transport.modelo} (${transport.placa})`,
          `Capacidad: ${transport.capacidad} personas`,
        ]
      : ["No hay transporte asignado para este tour."],
  };
}
