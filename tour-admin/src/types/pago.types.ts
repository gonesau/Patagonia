import type { ComprobanteAdjunto } from "@/types/comprobante.types";

export interface Pago {
  id: string;
  inscripcionId: string;
  tourId: string;
  vagoId: string;
  monto: number;
  montoDevuelto?: number;
  metodoPagoId?: string;
  metodoPago: string;
  fecha: Date;
  comprobanteUrl?: string;
  comprobantes?: ComprobanteAdjunto[];
  notas?: string;
  registradoPor: string;
  creadoEn?: Date;
}
