import { describe, expect, it } from "vitest";
import { construirOpcionesPago, esLinkWompiValido, esMetodoPagoPreferido } from "./opcionesPago.js";

describe("esLinkWompiValido", () => {
  it("acepta https en wompi.sv y sus subdominios", () => {
    expect(esLinkWompiValido("https://checkout.wompi.sv/l/abc123")).toBe(true);
    expect(esLinkWompiValido("https://wompi.sv/pago")).toBe(true);
  });

  it("rechaza http, otros dominios y subdominios engañosos", () => {
    expect(esLinkWompiValido("http://checkout.wompi.sv/l/abc")).toBe(false);
    expect(esLinkWompiValido("https://wompi.sv.evil.com/l/abc")).toBe(false);
    expect(esLinkWompiValido("https://evilwompi.sv/l/abc")).toBe(false);
    expect(esLinkWompiValido("https://wompi.sv@evil.com/l/abc")).toBe(false);
    expect(esLinkWompiValido("javascript:alert(1)")).toBe(false);
  });

  it("rechaza valores no textuales o vacíos", () => {
    expect(esLinkWompiValido(undefined)).toBe(false);
    expect(esLinkWompiValido("")).toBe(false);
    expect(esLinkWompiValido("no es una url")).toBe(false);
  });
});

describe("esMetodoPagoPreferido", () => {
  it("solo acepta los tres métodos definidos", () => {
    expect(esMetodoPagoPreferido("tarjeta")).toBe(true);
    expect(esMetodoPagoPreferido("bitcoin")).toBe(false);
    expect(esMetodoPagoPreferido(undefined)).toBe(false);
  });
});

describe("construirOpcionesPago", () => {
  const cuentas = [{ banco: "Agrícola", titular: "Patagonia", tipoCuenta: "ahorro" as const, numeroCuenta: "123456" }];

  it("incluye link válido, cuentas y efectivo", () => {
    const opciones = construirOpcionesPago({
      tour: { nombre: "Cascada", precioVenta: 19.999, linkPagoWompi: "https://checkout.wompi.sv/l/x" },
      datos: { cuentas, instruccionesEfectivo: "  Pagá en oficina " },
    });
    expect(opciones).toMatchObject({
      montoTotal: 20,
      linkPagoWompi: "https://checkout.wompi.sv/l/x",
      instruccionesEfectivo: "Pagá en oficina",
    });
    expect(opciones.cuentas).toHaveLength(1);
  });

  it("omite link inválido y monto cero", () => {
    const opciones = construirOpcionesPago({
      tour: { nombre: "Cascada", precioVenta: 0, linkPagoWompi: "https://evil.com/x" },
      datos: { cuentas: [] },
    });
    expect(opciones.linkPagoWompi).toBeUndefined();
    expect(opciones.montoTotal).toBe(0);
    expect(opciones.instruccionesEfectivo).toBeUndefined();
  });
});
