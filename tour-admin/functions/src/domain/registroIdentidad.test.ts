import { describe, expect, it } from "vitest";
import {
  calcularExpiracionLink,
  codigoTokenInvalido,
  debeOmitirConfirmacionEmail,
  enmascararNombre,
  evaluarToken,
  normalizarDuiRegistro,
  normalizarTelefonoRegistro,
  parsearIdentificador,
  camposConsultaIdentidad,
  planificarCompletarRegistro,
  puedeCompletarPorCupo,
  resolverIdentidad,
  validarAltaPublica,
  type CandidatoIdentidad,
} from "./registroIdentidad.js";

describe("validarAltaPublica", () => {
  it("acepta un alta sin email cuando hay teléfono válido", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", telefono: "7012-3456" })).toBeNull();
  });

  it("exige teléfono aunque haya email", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", email: "ana@mail.com" })).toMatch(/teléfono es obligatorio/);
  });

  it("valida el formato del email solo cuando se indica", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", telefono: "70123456", email: "ana@" })).toMatch(/correo/);
  });
});

function candidato(partial: Partial<CandidatoIdentidad> & Pick<CandidatoIdentidad, "id">): CandidatoIdentidad {
  return {
    nombre: "Maria",
    apellido: "Gomez",
    activo: true,
    eliminadoDefinitivamente: false,
    fechaNacimientoPresente: true,
    email: "maria@example.com",
    telefono: "70001111",
    dui: "012345678",
    ...partial,
  };
}

const basePlan = {
  tokenEstado: "valido" as const,
  inscritosActivos: 1,
  cupoMaximo: 10,
  tourCancelado: false,
  identificador: parsearIdentificador("01234567-8"),
  candidatos: [] as CandidatoIdentidad[],
  decision: "crear" as const,
  datos: {
    nombre: "Ana",
    apellido: "Lopez",
    telefono: "70002222",
  },
  inscripciones: [],
};

describe("parsearIdentificador", () => {
  it("detecta DUI, email y telefono", () => {
    expect(parsearIdentificador("01234567-8")).toEqual({ tipo: "dui", valor: "012345678" });
    expect(parsearIdentificador("  Ana@Mail.com ")).toEqual({ tipo: "email", valor: "ana@mail.com" });
    expect(parsearIdentificador("7000-1111")).toEqual({ tipo: "telefono", valor: "70001111" });
    expect(parsearIdentificador("+503 7000 1111")).toEqual({ tipo: "telefono", valor: "70001111" });
  });

  it("consulta email y telefono en sus propios campos", () => {
    expect(camposConsultaIdentidad("email")).toEqual(["email", "emailNormalizado"]);
    expect(camposConsultaIdentidad("telefono")).toEqual([
      "telefono",
      "telefonoNormalizado",
      "telefonoWhatsapp",
      "telefonoWhatsappNormalizado",
    ]);
  });

  it("rechaza valores incompletos", () => {
    expect(parsearIdentificador("123")).toBeNull();
    expect(parsearIdentificador("no-es-correo")).toBeNull();
    expect(normalizarDuiRegistro("123")).toBeNull();
    expect(normalizarTelefonoRegistro("123")).toBeNull();
  });
});

describe("resolverIdentidad", () => {
  it("resuelve ninguno, unico y ambiguo sin listar nombres de mas", () => {
    const id = parsearIdentificador("70001111");
    expect(resolverIdentidad(id, []).resultado).toBe("ninguno");
    const unico = resolverIdentidad(id, [candidato({ id: "1" })]);
    expect(unico).toMatchObject({ resultado: "unico", previewNombre: "Maria G." });
    const ambiguo = resolverIdentidad(id, [candidato({ id: "1" }), candidato({ id: "2", nombre: "Pedro" })]);
    expect(ambiguo).toEqual({ resultado: "ambiguo" });
  });

  it("ignora vagos inactivos o eliminados", () => {
    const id = parsearIdentificador("maria@example.com");
    const resultado = resolverIdentidad(id, [
      candidato({ id: "1", activo: false }),
      candidato({ id: "2", eliminadoDefinitivamente: true }),
    ]);
    expect(resultado.resultado).toBe("ninguno");
  });
});

describe("token y cupo", () => {
  it("expira a los 7 dias o al inicio del tour, lo que ocurra primero", () => {
    const creado = new Date("2026-09-01T12:00:00.000Z");
    const tourCercano = new Date("2026-09-03T12:00:00.000Z");
    const tourLejano = new Date("2026-10-01T12:00:00.000Z");
    expect(calcularExpiracionLink(creado, tourCercano)).toEqual(tourCercano);
    expect(calcularExpiracionLink(creado, tourLejano).toISOString()).toBe("2026-09-08T12:00:00.000Z");
  });

  it("no considera valido un token usado, revocado o vencido", () => {
    const ahora = new Date("2026-09-08T12:00:00.000Z");
    expect(evaluarToken({ estado: "usado", expiraEn: ahora, ahora })).toBe("usado");
    expect(evaluarToken({ estado: "revocado", expiraEn: ahora, ahora })).toBe("revocado");
    expect(evaluarToken({ estado: "pendiente", expiraEn: ahora, ahora })).toBe("expirado");
    expect(codigoTokenInvalido("usado")).toBe("TOKEN_USADO");
  });

  it("valida cupo sin reservar el link", () => {
    expect(puedeCompletarPorCupo(9, 10)).toBe(true);
    expect(puedeCompletarPorCupo(10, 10)).toBe(false);
  });
});

describe("planificarCompletarRegistro", () => {
  it("no consume el token si no hay cupo o el viajero ya esta inscrito", () => {
    const sinCupo = planificarCompletarRegistro({
      ...basePlan,
      inscritosActivos: 10,
      cupoMaximo: 10,
    });
    expect(sinCupo).toMatchObject({ codigo: "SIN_CUPO", consumirToken: false });

    const yaInscrito = planificarCompletarRegistro({
      ...basePlan,
      decision: "enlazar",
      candidatos: [candidato({ id: "v1" })],
      inscripciones: [{ vagoId: "v1", estado: "inscrito" }],
    });
    expect(yaInscrito).toMatchObject({ codigo: "YA_INSCRITO", consumirToken: false });
  });

  it("pide confirmacion si el DUI del formulario nuevo ya existe", () => {
    const plan = planificarCompletarRegistro({
      ...basePlan,
      candidatos: [candidato({ id: "v1", nombre: "Maria", apellido: "Gomez" })],
      datos: { nombre: "Ana", apellido: "Lopez", telefono: "70002222", dui: "012345678" },
    });
    expect(plan).toMatchObject({ tipo: "requiere_confirmacion", previewNombre: "Maria G.", consumirToken: false });
  });

  it("enmascara el nombre del recurrente", () => {
    expect(enmascararNombre("Maria Elena", "gomez")).toBe("Maria G.");
  });
});

describe("confirmacion de email", () => {
  it("omite el correo sin email y no afirma monto cero", () => {
    expect(debeOmitirConfirmacionEmail("", 0)).toEqual({ omitir: true, incluirMonto: false });
    expect(debeOmitirConfirmacionEmail("ana@mail.com", 0)).toEqual({ omitir: false, incluirMonto: false });
    expect(debeOmitirConfirmacionEmail("ana@mail.com", 25)).toEqual({ omitir: false, incluirMonto: true });
  });
});
