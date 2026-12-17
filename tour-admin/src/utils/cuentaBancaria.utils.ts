import type { CuentaBancariaInput } from "@/types/cuentaBancaria.types";

export const MAX_INSTRUCCIONES_EFECTIVO = 500;
const MIN_LONGITUD_NUMERO_CUENTA = 6;
const MAX_LONGITUD_NUMERO_CUENTA = 30;
const MAX_LONGITUD_TEXTO = 80;

export type ErroresCuentaBancaria = Partial<Record<keyof CuentaBancariaInput, string>>;

export function normalizarNumeroCuenta(valor: string): string {
  return valor.replace(/\s+/g, "");
}

export function sanitizarCuentaBancaria(valor: CuentaBancariaInput): CuentaBancariaInput {
  return {
    banco: valor.banco.trim(),
    titular: valor.titular.trim(),
    tipoCuenta: valor.tipoCuenta,
    numeroCuenta: normalizarNumeroCuenta(valor.numeroCuenta),
  };
}

function validarTexto(valor: string, etiqueta: string): string | undefined {
  if (!valor) {
    return `${etiqueta} es obligatorio.`;
  }
  if (valor.length > MAX_LONGITUD_TEXTO) {
    return `${etiqueta} no puede superar ${MAX_LONGITUD_TEXTO} caracteres.`;
  }
  return undefined;
}

function validarNumeroCuenta(valor: string): string | undefined {
  if (!valor) {
    return "El número de cuenta es obligatorio.";
  }
  if (!/^[0-9-]+$/.test(valor)) {
    return "El número de cuenta solo puede tener dígitos y guiones.";
  }
  if (valor.length < MIN_LONGITUD_NUMERO_CUENTA || valor.length > MAX_LONGITUD_NUMERO_CUENTA) {
    return `El número de cuenta debe tener entre ${MIN_LONGITUD_NUMERO_CUENTA} y ${MAX_LONGITUD_NUMERO_CUENTA} caracteres.`;
  }
  return undefined;
}

export function validarCuentaBancaria(entrada: CuentaBancariaInput): ErroresCuentaBancaria {
  const cuenta = sanitizarCuentaBancaria(entrada);
  const errores: ErroresCuentaBancaria = {
    banco: validarTexto(cuenta.banco, "El banco"),
    titular: validarTexto(cuenta.titular, "El nombre del titular"),
    numeroCuenta: validarNumeroCuenta(cuenta.numeroCuenta),
  };
  return Object.fromEntries(Object.entries(errores).filter(([, mensaje]) => mensaje)) as ErroresCuentaBancaria;
}
