import { describe, expect, it } from "vitest";
import { sanitizarCuentaBancaria, validarCuentaBancaria } from "./cuentaBancaria.utils";

const valida = { banco: "Agrícola", titular: "Ana Pérez", tipoCuenta: "ahorro" as const, numeroCuenta: "123 456 789" };

describe("cuentaBancaria.utils", () => {
  it("sanitiza espacios en el número y recorta textos", () => {
    expect(sanitizarCuentaBancaria({ ...valida, banco: "  Agrícola " }).numeroCuenta).toBe("123456789");
    expect(sanitizarCuentaBancaria({ ...valida, banco: "  Agrícola " }).banco).toBe("Agrícola");
  });

  it("acepta una cuenta válida", () => {
    expect(validarCuentaBancaria(valida)).toEqual({});
  });

  it("rechaza campos vacíos y números inválidos", () => {
    const errores = validarCuentaBancaria({ ...valida, banco: " ", titular: "", numeroCuenta: "12ab" });
    expect(errores.banco).toBeDefined();
    expect(errores.titular).toBeDefined();
    expect(errores.numeroCuenta).toBeDefined();
    expect(validarCuentaBancaria({ ...valida, numeroCuenta: "123" }).numeroCuenta).toBeDefined();
  });
});
