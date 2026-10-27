import type { Inscripcion } from "@/types/inscripcion.types";

export const MOTIVO_DEVOLUCION_MIN_LENGTH = 10;
export const MONTO_TOLERANCIA = 0.01;

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LedgerError";
  }
}

export interface SaldosInscripcion {
  montoCobrado: number;
  montoDevuelto: number;
  montoPagado: number;
  estadoPago: Inscripcion["estadoPago"];
}

export interface MontosInscripcionInput {
  montoTotal: number;
  montoPagado?: number;
  montoCobrado?: number;
  montoDevuelto?: number;
}

export function redondearMonto(monto: number): number {
  if (!Number.isFinite(monto)) {
    return 0;
  }
  return Math.round((monto + Number.EPSILON) * 100) / 100;
}

export function calcularNetoCaja(totalCobrado: number, totalDevuelto: number): number {
  return Math.max(0, redondearMonto(redondearMonto(totalCobrado) - redondearMonto(totalDevuelto)));
}

export function resolverEstadoPago(montoPagado: number, montoTotal: number): Inscripcion["estadoPago"] {
  const neto = redondearMonto(montoPagado);
  const total = redondearMonto(montoTotal);
  if (neto <= MONTO_TOLERANCIA) {
    return "pendiente";
  }
  if (neto + MONTO_TOLERANCIA >= total) {
    return "completo";
  }
  return "parcial";
}

export function normalizarSaldosInscripcion(input: MontosInscripcionInput): SaldosInscripcion {
  const montoDevuelto = redondearMonto(input.montoDevuelto ?? 0);
  const montoCobrado =
    typeof input.montoCobrado === "number"
      ? redondearMonto(input.montoCobrado)
      : redondearMonto((input.montoPagado ?? 0) + montoDevuelto);
  const montoPagado = calcularNetoCaja(montoCobrado, montoDevuelto);
  return {
    montoCobrado,
    montoDevuelto,
    montoPagado,
    estadoPago: resolverEstadoPago(montoPagado, input.montoTotal),
  };
}

export function aplicarPago(input: MontosInscripcionInput, monto: number): SaldosInscripcion {
  const actual = normalizarSaldosInscripcion(input);
  const cobrado = redondearMonto(actual.montoCobrado + redondearMonto(monto));
  return normalizarSaldosInscripcion({
    montoTotal: input.montoTotal,
    montoCobrado: cobrado,
    montoDevuelto: actual.montoDevuelto,
  });
}

export function aplicarDevolucion(input: MontosInscripcionInput, monto: number): SaldosInscripcion {
  const actual = normalizarSaldosInscripcion(input);
  const devuelto = redondearMonto(actual.montoDevuelto + redondearMonto(monto));
  return normalizarSaldosInscripcion({
    montoTotal: input.montoTotal,
    montoCobrado: actual.montoCobrado,
    montoDevuelto: devuelto,
  });
}

export function saldoPendiente(input: MontosInscripcionInput): number {
  const actual = normalizarSaldosInscripcion(input);
  return Math.max(0, redondearMonto(input.montoTotal - actual.montoPagado));
}

export function remanenteDevolviblePago(montoPago: number, montoYaDevuelto: number): number {
  return Math.max(0, redondearMonto(redondearMonto(montoPago) - redondearMonto(montoYaDevuelto)));
}

function assertMontoPositivo(monto: number, etiqueta: string): number {
  const redondeado = redondearMonto(monto);
  if (!Number.isFinite(monto) || redondeado <= 0) {
    throw new LedgerError(`El monto de la ${etiqueta} debe ser mayor a 0.`);
  }
  return redondeado;
}

export function validarRegistroPago(
  input: MontosInscripcionInput & { estado?: Inscripcion["estado"]; estadoInscripcion?: Inscripcion["estado"] },
  monto: number,
): SaldosInscripcion {
  const estadoInscripcion = input.estadoInscripcion ?? input.estado;
  if (estadoInscripcion === "cancelado") {
    throw new LedgerError("No se pueden registrar pagos en una inscripción cancelada.");
  }
  const montoPago = assertMontoPositivo(monto, "pago");
  const pendiente = saldoPendiente(input);
  if (montoPago > pendiente + MONTO_TOLERANCIA) {
    throw new LedgerError(`El monto no puede ser mayor al saldo pendiente ($${pendiente.toFixed(2)}).`);
  }
  return aplicarPago(input, montoPago);
}

export interface CambioMontoAcordado extends SaldosInscripcion {
  montoTotal: number;
}

export function validarCambioMontoAcordado(
  input: MontosInscripcionInput & { estado?: Inscripcion["estado"] },
  nuevoMonto: number,
): CambioMontoAcordado {
  if (input.estado === "cancelado") {
    throw new LedgerError("No se puede cambiar el monto de una inscripción cancelada.");
  }
  const montoTotal = redondearMonto(nuevoMonto);
  if (!Number.isFinite(nuevoMonto) || montoTotal < 0) {
    throw new LedgerError("El monto acordado debe ser un número igual o mayor a 0.");
  }
  const actual = normalizarSaldosInscripcion(input);
  if (montoTotal + MONTO_TOLERANCIA < actual.montoPagado) {
    throw new LedgerError(
      `El monto acordado no puede ser menor a lo ya cobrado ($${actual.montoPagado.toFixed(2)}). Registra una devolución primero.`,
    );
  }
  return { ...normalizarSaldosInscripcion({ ...input, montoTotal }), montoTotal };
}

export function validarMotivoDevolucion(motivo: string): string {
  const limpio = motivo.trim();
  if (limpio.length < MOTIVO_DEVOLUCION_MIN_LENGTH) {
    throw new LedgerError(
      `El motivo de la devolución es obligatorio y debe tener al menos ${MOTIVO_DEVOLUCION_MIN_LENGTH} caracteres.`,
    );
  }
  return limpio;
}

export function validarRegistroDevolucion(
  input: MontosInscripcionInput,
  monto: number,
  motivo: string,
  remanentePagoOrigen?: number,
): SaldosInscripcion {
  validarMotivoDevolucion(motivo);
  const montoDevolucion = assertMontoPositivo(monto, "devolución");
  const disponible = normalizarSaldosInscripcion(input).montoPagado;
  if (montoDevolucion > disponible + MONTO_TOLERANCIA) {
    throw new LedgerError(`La devolución no puede superar el neto cobrado ($${disponible.toFixed(2)}).`);
  }
  if (remanentePagoOrigen !== undefined && montoDevolucion > redondearMonto(remanentePagoOrigen) + MONTO_TOLERANCIA) {
    throw new LedgerError(
      `La devolución no puede superar el remanente del pago de origen ($${redondearMonto(remanentePagoOrigen).toFixed(2)}).`,
    );
  }
  return aplicarDevolucion(input, montoDevolucion);
}
