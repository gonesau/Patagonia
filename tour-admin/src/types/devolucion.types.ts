import type { ComprobanteAdjunto } from "@/types/comprobante.types";

export type EstadoDevolucion = "aplicada";

export interface Devolucion {
  id: string;
  inscripcionId: string;
  tourId: string;
  vagoId: string;
  pagoOrigenId?: string;
  monto: number;
  motivo: string;
  metodoPagoId?: string;
  metodoPago: string;
  fecha: Date;
  comprobanteUrl?: string;
  comprobantes?: ComprobanteAdjunto[];
  estado: EstadoDevolucion;
  registradoPor: string;
  creadoEn?: Date;
}
