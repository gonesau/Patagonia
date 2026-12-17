import type { CuentaBancariaInput } from "./cuentaBancaria.types";

export type MetodoPagoPreferido = "tarjeta" | "transferencia" | "efectivo";

export const ETIQUETA_METODO_PAGO_PREFERIDO: Readonly<Record<MetodoPagoPreferido, string>> = {
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  efectivo: "Efectivo",
};

export type CuentaBancariaPublica = CuentaBancariaInput;

export interface OpcionesPago {
  montoTotal: number;
  conceptoSugerido: string;
  linkPagoWompi?: string;
  cuentas: CuentaBancariaPublica[];
  instruccionesEfectivo?: string;
}
