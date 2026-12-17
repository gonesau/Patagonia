import { describe, expect, it } from "vitest";
import { validarCampo, validarCampos, validarIdentidadEnlace } from "./registroPublicoValidacion";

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

  it("exige DUI y correo a la vez para vincular el perfil", () => {
    expect(validarIdentidadEnlace({ dui: "", email: "" })).toEqual({
      dui: expect.stringMatching(/DUI/),
      email: expect.stringMatching(/correo/),
    });
    expect(validarIdentidadEnlace({ dui: "01234567-8", email: "" })).toEqual({ email: expect.any(String) });
    expect(validarIdentidadEnlace({ dui: "", email: "ana@mail.com" })).toEqual({ dui: expect.any(String) });
  });

  it("rechaza DUI incompleto y correo mal formado al vincular", () => {
    const errores = validarIdentidadEnlace({ dui: "1234", email: "ana@" });
    expect(errores.dui).toMatch(/9 dígitos/);
    expect(errores.email).toMatch(/nombre@ejemplo\.com/);
  });

  it("acepta DUI con o sin guion y correo con espacios laterales", () => {
    expect(validarIdentidadEnlace({ dui: "01234567-8", email: " ana@mail.com " })).toEqual({});
    expect(validarIdentidadEnlace({ dui: "012345678", email: "ana@mail.com" })).toEqual({});
  });
});
