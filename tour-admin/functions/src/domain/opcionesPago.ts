export const DOMINIOS_WOMPI_PERMITIDOS: readonly string[] = ["wompi.sv"];

export const METODOS_PAGO_PREFERIDOS = ["tarjeta", "transferencia", "efectivo"] as const;
export type MetodoPagoPreferido = (typeof METODOS_PAGO_PREFERIDOS)[number];

export interface CuentaBancariaPublica {
  banco: string;
  titular: string;
  tipoCuenta: "ahorro" | "corriente";
  numeroCuenta: string;
}

export interface OpcionesPago {
  montoTotal: number;
  conceptoSugerido: string;
  linkPagoWompi?: string;
  cuentas: CuentaBancariaPublica[];
  instruccionesEfectivo?: string;
}

export interface DatosPagoAlmacenados {
  cuentas: CuentaBancariaPublica[];
  instruccionesEfectivo?: string;
}

export interface TourParaPago {
  nombre: string;
  precioVenta?: number;
  linkPagoWompi?: string;
}

export function esMetodoPagoPreferido(valor: unknown): valor is MetodoPagoPreferido {
  return typeof valor === "string" && (METODOS_PAGO_PREFERIDOS as readonly string[]).includes(valor);
}

function hostCoincideConDominio(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
}

export function esLinkWompiValido(valor: unknown): valor is string {
  if (typeof valor !== "string") {
    return false;
  }
  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return DOMINIOS_WOMPI_PERMITIDOS.some((dominio) => hostCoincideConDominio(host, dominio));
}

function redondearMonto(valor: unknown): number {
  const monto = Number(valor);
  if (!Number.isFinite(monto) || monto <= 0) {
    return 0;
  }
  return Math.round(monto * 100) / 100;
}

export function construirOpcionesPago(input: { tour: TourParaPago; datos: DatosPagoAlmacenados }): OpcionesPago {
  const instrucciones = input.datos.instruccionesEfectivo?.trim();
  return {
    montoTotal: redondearMonto(input.tour.precioVenta),
    conceptoSugerido: `${input.tour.nombre} - tu nombre completo`,
    ...(esLinkWompiValido(input.tour.linkPagoWompi) ? { linkPagoWompi: input.tour.linkPagoWompi.trim() } : {}),
    cuentas: input.datos.cuentas,
    ...(instrucciones ? { instruccionesEfectivo: instrucciones } : {}),
  };
}
