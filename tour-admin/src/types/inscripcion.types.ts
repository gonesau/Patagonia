import type { MetodoPagoPreferido } from "./opcionesPago.types";

export interface Inscripcion {
  id: string;
  vagoId: string;
  vagoNombre: string;
  vagoEmail?: string;
  vagoTelefono?: string;
  estado: "inscrito" | "confirmado" | "cancelado";
  montoTotal: number;
  montoCobrado?: number;
  montoDevuelto?: number;
  montoPagado: number;
  estadoPago: "pendiente" | "parcial" | "completo";
  inscritoEn?: Date;
  origen?: "link_registro";
  metodoPagoPreferido?: MetodoPagoPreferido;
  metodoPagoPreferidoEn?: Date;
}
