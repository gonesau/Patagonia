import { useMemo } from "react";
import { CircleDollarSign } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Table } from "@/components/ui/Table";
import type { Devolucion } from "@/types/devolucion.types";
import type { Inscripcion } from "@/types/inscripcion.types";
import type { Pago } from "@/types/pago.types";

interface HistorialPagosPanelProps {
  pagos: Pago[];
  devoluciones: Devolucion[];
  inscripciones: Inscripcion[];
}

interface MovimientoHistorial {
  id: string;
  fecha: Date;
  inscripcionId: string;
  tipo: "Pago" | "Devolución";
  monto: number;
  metodo: string;
  comprobanteUrl?: string;
  detalle?: string;
}

function firstComprobanteUrl(item: { comprobanteUrl?: string; comprobantes?: Array<{ url: string }> }): string | undefined {
  if (item.comprobanteUrl) {
    return item.comprobanteUrl;
  }
  return item.comprobantes?.[0]?.url;
}

export function HistorialPagosPanel({ pagos, devoluciones, inscripciones }: HistorialPagosPanelProps) {
  const paymentRows = useMemo(() => {
    const movimientos: MovimientoHistorial[] = [
      ...pagos.map((pago) => ({
        id: pago.id,
        fecha: new Date(pago.fecha),
        inscripcionId: pago.inscripcionId,
        tipo: "Pago" as const,
        monto: pago.monto,
        metodo: pago.metodoPago,
        comprobanteUrl: firstComprobanteUrl(pago),
        detalle: pago.notas,
      })),
      ...devoluciones.map((devolucion) => ({
        id: devolucion.id,
        fecha: new Date(devolucion.fecha),
        inscripcionId: devolucion.inscripcionId,
        tipo: "Devolución" as const,
        monto: devolucion.monto,
        metodo: devolucion.metodoPago,
        comprobanteUrl: firstComprobanteUrl(devolucion),
        detalle: devolucion.motivo,
      })),
    ];

    return movimientos
      .sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
      .map((movimiento) => {
        const inscripcion = inscripciones.find((item) => item.id === movimiento.inscripcionId);
        const nombre = inscripcion ? inscripcion.vagoNombre : movimiento.inscripcionId.slice(0, 8);
        const montoLabel =
          movimiento.tipo === "Devolución"
            ? `-$${movimiento.monto.toFixed(2)}`
            : `$${movimiento.monto.toFixed(2)}`;
        return {
          key: movimiento.id,
          cells: [
            nombre,
            movimiento.tipo,
            montoLabel,
            movimiento.metodo,
            movimiento.fecha.toLocaleDateString("es-SV"),
            movimiento.comprobanteUrl ? (
              <a
                className="text-primary underline-offset-2 hover:underline"
                href={movimiento.comprobanteUrl}
                rel="noreferrer"
                target="_blank"
                title={movimiento.detalle}
              >
                Ver
              </a>
            ) : (
              "—"
            ),
          ],
        };
      });
  }, [pagos, devoluciones, inscripciones]);

  return (
    <Card>
      <h3 className="mb-3 flex items-center gap-2 font-heading text-lg">
        <CircleDollarSign size={18} strokeWidth={1.8} />
        Historial de pagos
      </h3>
      <Table
        emptyMessage="Aún no hay pagos ni devoluciones registrados."
        headers={["Vago", "Movimiento", "Monto", "Método", "Fecha", "Comprobante"]}
        rows={paymentRows}
      />
    </Card>
  );
}
