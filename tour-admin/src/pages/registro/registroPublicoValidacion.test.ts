import { describe, expect, it } from "vitest";
import { validarCampo, validarCampos, validarIdentificador } from "./registroPublicoValidacion";

const datosBase = { nombre: "Ana", apellido: "Lopez", telefono: "7012-3456" };

describe("registroPublicoValidacion", () => {
  it("acepta una inscripción sin email cuando hay teléfono", () => {
    expect(validarCampos({ ...datosBase, email: "" }, ["nombre", "apellido", "telefono", "email"])).toEqual({});
  });

  it("exige teléfono y explica el formato esperado", () => {
    expect(validarCampo("telefono", "")).toMatch(/obligatorio/);
    expect(validarCampo("telefono", "123")).toMatch(/8 dígitos/);
  });

  it("valida el email solo cuando se escribe", () => {
    expect(validarCampo("email", undefined)).toBeUndefined();
    expect(validarCampo("email", "ana@")).toMatch(/nombre@ejemplo\.com/);
    expect(validarCampo("email", "ana@mail.com")).toBeUndefined();
  });

  it("valida solo los campos visibles del paso", () => {
    const errores = validarCampos({ nombre: "", apellido: "", telefono: "" }, ["telefono"]);
    expect(Object.keys(errores)).toEqual(["telefono"]);
  });

  it("rechaza DUI incompleto y fechas futuras", () => {
    expect(validarCampo("dui", "1234")).toMatch(/9 dígitos/);
    expect(validarCampo("fechaNacimiento", "2999-01-01")).toMatch(/futura/);
  });

  it("pide un identificador para buscar el perfil", () => {
    expect(validarIdentificador("  ")).toBeDefined();
    expect(validarIdentificador("ana@mail.com")).toBeUndefined();
  });
});
