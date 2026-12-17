import { describe, expect, it } from "vitest";
import {
  calcularExpiracionLink,
  codigoTokenInvalido,
  debeOmitirConfirmacionEmail,
  evaluarToken,
  normalizarDuiRegistro,
  normalizarTelefonoRegistro,
  parsearIdentificador,
  camposConsultaIdentidad,
  planificarCompletarRegistro,
  puedeCompletarPorCupo,
  resolverVinculacion,
  validarAltaPublica,
  buscarCoincidenciasEnlace,
  coincideCredenciales,
  enmascararDui,
  enmascararEmail,
  esFechaNacimientoValida,
  extraerCredencialesEnlace,
  filtrarParchesSobreVacios,
  parchesCamposVacios,
  tourAdmiteRegistro,
  tourVisibleParaInscrito,
  validarCamposOpcionales,
  variantesDuiAlmacenado,
  type CandidatoIdentidad,
  type CredencialesEnlace,
} from "./registroIdentidad.js";

const ahoraBase = new Date("2026-09-08T12:00:00.000Z");

describe("validarAltaPublica", () => {
  it("acepta un alta sin email cuando hay teléfono válido", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", telefono: "7012-3456" }, ahoraBase)).toBeNull();
  });

  it("exige teléfono aunque haya email", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", email: "ana@mail.com" }, ahoraBase)).toMatch(/teléfono es obligatorio/);
  });

  it("valida el formato del email solo cuando se indica", () => {
    expect(validarAltaPublica({ nombre: "Ana", apellido: "Lopez", telefono: "70123456", email: "ana@" }, ahoraBase)).toMatch(/correo/);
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
  tourDisponible: true,
  ahora: ahoraBase,
  credencialesEnlace: null as CredencialesEnlace | null,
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

  it("genera las formas con y sin guion con las que pudo guardarse un DUI", () => {
    expect(variantesDuiAlmacenado("012345678")).toEqual(["012345678", "01234567-8"]);
    expect(variantesDuiAlmacenado("123")).toEqual(["123"]);
  });
});

const credenciales: CredencialesEnlace = { dui: "012345678", email: "maria@example.com" };

describe("vinculacion por DUI y correo", () => {
  it("extrae credenciales solo si hay un DUI y un correo, en cualquier orden", () => {
    const dui = parsearIdentificador("01234567-8");
    const email = parsearIdentificador("Maria@Example.com");
    const telefono = parsearIdentificador("7000-1111");
    expect(extraerCredencialesEnlace(dui, email)).toEqual(credenciales);
    expect(extraerCredencialesEnlace(email, dui)).toEqual(credenciales);
    expect(extraerCredencialesEnlace(dui, null)).toBeNull();
    expect(extraerCredencialesEnlace(dui, telefono)).toBeNull();
    expect(extraerCredencialesEnlace(dui, dui)).toBeNull();
  });

  it("exige que DUI y correo coincidan a la vez con el mismo perfil", () => {
    const perfil = candidato({ id: "1" });
    expect(coincideCredenciales(perfil, credenciales)).toBe(true);
    expect(coincideCredenciales(perfil, { ...credenciales, email: "otro@example.com" })).toBe(false);
    expect(coincideCredenciales(perfil, { ...credenciales, dui: "999999999" })).toBe(false);
    expect(coincideCredenciales(candidato({ id: "2", email: undefined }), credenciales)).toBe(false);
  });

  it("no mezcla el DUI de un perfil con el correo de otro", () => {
    const candidatos = [
      candidato({ id: "1", email: "uno@example.com" }),
      candidato({ id: "2", dui: "111111111", email: "maria@example.com" }),
    ];
    expect(buscarCoincidenciasEnlace(candidatos, credenciales)).toEqual([]);
  });

  it("resuelve igual cuando no existe, no coincide o faltan credenciales", () => {
    const sinPerfil = resolverVinculacion(credenciales, []);
    const noCoincide = resolverVinculacion(credenciales, [candidato({ id: "1", email: "otro@example.com" })]);
    const sinCredenciales = resolverVinculacion(null, [candidato({ id: "1" })]);
    expect(sinPerfil).toEqual({ resultado: "ninguno" });
    expect(noCoincide).toEqual(sinPerfil);
    expect(sinCredenciales).toEqual(sinPerfil);
  });

  it("resuelve unico solo con coincidencia exacta y perfil activo", () => {
    const resolucion = resolverVinculacion(credenciales, [candidato({ id: "1" })]);
    expect(resolucion).toEqual({ resultado: "unico", camposFaltantes: expect.any(Array) });
    expect(JSON.stringify(resolucion)).not.toMatch(/Maria|Gomez|previewNombre/);
    expect(resolverVinculacion(credenciales, [candidato({ id: "1", activo: false })])).toEqual({ resultado: "ninguno" });
    expect(resolverVinculacion(credenciales, [candidato({ id: "1", eliminadoDefinitivamente: true })])).toEqual({
      resultado: "ninguno",
    });
  });

  it("trata un duplicado exacto como no vinculable", () => {
    const duplicados = [candidato({ id: "1" }), candidato({ id: "2" })];
    expect(resolverVinculacion(credenciales, duplicados)).toEqual({ resultado: "ninguno" });
  });
});

describe("enmascaramiento para logs", () => {
  it("oculta casi todo el DUI y el usuario del correo", () => {
    expect(enmascararDui("012345678")).toBe("*******78");
    expect(enmascararDui("12")).toBe("***");
    expect(enmascararEmail("maria@example.com")).toBe("m***@example.com");
    expect(enmascararEmail("sin-arroba")).toBe("***");
  });
});

describe("parches de campos vacios", () => {
  const datos = {
    nombre: "x",
    apellido: "y",
    telefono: "70009999",
    telefonoWhatsapp: "7111-2222",
    genero: "femenino",
    contactoEmergenciaNombre: "Nuevo",
    contactoEmergenciaRelacion: "Madre",
    contactoEmergenciaTel: "7333-4444",
    restriccionesMedicas: "ninguna",
    fechaNacimiento: "1990-05-01",
  };

  it("nunca sobrescribe valores existentes", () => {
    const completo = candidato({
      id: "1",
      telefonoWhatsapp: "70000000",
      genero: "masculino",
      contactoEmergenciaNombre: "Existente",
      contactoEmergenciaRelacion: "Padre",
      contactoEmergenciaTel: "70001234",
      restriccionesMedicas: "asma",
    });
    expect(parchesCamposVacios(completo, datos)).toEqual({});
  });

  it("completa solo los campos que estan vacios", () => {
    const parcial = candidato({ id: "1", telefono: undefined, fechaNacimientoPresente: false, genero: "masculino" });
    expect(parchesCamposVacios(parcial, datos)).toEqual({
      telefono: "70009999",
      telefonoNormalizado: "70009999",
      telefonoWhatsapp: "71112222",
      telefonoWhatsappNormalizado: "71112222",
      contactoEmergenciaNombre: "Nuevo",
      contactoEmergenciaRelacion: "Madre",
      contactoEmergenciaTel: "73334444",
      restriccionesMedicas: "ninguna",
      fechaNacimiento: "1990-05-01",
    });
  });

  it("descarta parches sobre campos que ya tienen valor en el documento actual", () => {
    const parches = { telefono: "1", telefonoNormalizado: "1", genero: "f", emailNormalizado: "a@b.co" };
    const actual = { telefono: "70001111", genero: "", email: "viejo@b.co" };
    expect(filtrarParchesSobreVacios(actual, parches)).toEqual({ genero: "f" });
  });
});

describe("validacion de entrada compartida", () => {
  it("rechaza saltos de linea en el correo aunque esten al final", () => {
    expect(parsearIdentificador("ana@mail.com\n")).toBeNull();
    expect(parsearIdentificador("ana@mail.com\r\nBcc: x@y.com")).toBeNull();
    expect(validarCamposOpcionales({ email: "ana@mail.com\r\n" }, ahoraBase)).toMatch(/correo/);
  });

  it("limita las longitudes y los saltos de linea en textos de una linea", () => {
    expect(validarCamposOpcionales({ nombre: "a".repeat(81) }, ahoraBase)).toMatch(/demasiado largo/);
    expect(validarCamposOpcionales({ email: `${"a".repeat(250)}@mail.com` }, ahoraBase)).toMatch(/correo/);
    expect(validarCamposOpcionales({ contactoEmergenciaNombre: "Ana\nBcc" }, ahoraBase)).toMatch(/no permitidos/);
    expect(validarCamposOpcionales({ restriccionesMedicas: "linea1\nlinea2" }, ahoraBase)).toBeNull();
    expect(validarCamposOpcionales({ restriccionesMedicas: "a".repeat(1001) }, ahoraBase)).toMatch(/demasiado largo/);
  });

  it("valida el formato del DUI y de los telefonos opcionales", () => {
    expect(validarCamposOpcionales({ dui: "123" }, ahoraBase)).toMatch(/DUI/);
    expect(validarCamposOpcionales({ telefonoWhatsapp: "123" }, ahoraBase)).toMatch(/WhatsApp/);
    expect(validarCamposOpcionales({ contactoEmergenciaTel: "123" }, ahoraBase)).toMatch(/emergencia/);
    expect(validarCamposOpcionales({ dui: "01234567-8", telefono: "7012-3456" }, ahoraBase)).toBeNull();
  });

  it("acepta solo fechas de nacimiento reales y pasadas", () => {
    expect(esFechaNacimientoValida("1990-05-01", ahoraBase)).toBe(true);
    expect(esFechaNacimientoValida("1990-02-30", ahoraBase)).toBe(false);
    expect(esFechaNacimientoValida("no-fecha", ahoraBase)).toBe(false);
    expect(esFechaNacimientoValida("2030-01-01", ahoraBase)).toBe(false);
    expect(esFechaNacimientoValida("1850-01-01", ahoraBase)).toBe(false);
    expect(validarCamposOpcionales({ fechaNacimiento: "1990-02-30" }, ahoraBase)).toMatch(/fecha/);
  });
});

describe("disponibilidad del tour", () => {
  const futuro = new Date("2026-10-01T12:00:00.000Z");
  const pasado = new Date("2026-09-01T12:00:00.000Z");

  it("admite registro solo en tours vigentes, no cancelados ni eliminados y no iniciados", () => {
    expect(tourAdmiteRegistro({ cancelado: false, eliminado: false, fechaInicio: futuro }, ahoraBase)).toBe(true);
    expect(tourAdmiteRegistro({ cancelado: true, eliminado: false, fechaInicio: futuro }, ahoraBase)).toBe(false);
    expect(tourAdmiteRegistro({ cancelado: false, eliminado: true, fechaInicio: futuro }, ahoraBase)).toBe(false);
    expect(tourAdmiteRegistro({ cancelado: false, eliminado: false, fechaInicio: pasado }, ahoraBase)).toBe(false);
    expect(tourAdmiteRegistro({ cancelado: false, eliminado: false, fechaInicio: ahoraBase }, ahoraBase)).toBe(false);
  });

  it("un inscrito sigue viendo su tour iniciado pero no uno cancelado o eliminado", () => {
    expect(tourVisibleParaInscrito({ cancelado: false, eliminado: false })).toBe(true);
    expect(tourVisibleParaInscrito({ cancelado: true, eliminado: false })).toBe(false);
    expect(tourVisibleParaInscrito({ cancelado: false, eliminado: true })).toBe(false);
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
      credencialesEnlace: credenciales,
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
    expect(plan).toEqual({ tipo: "requiere_confirmacion", consumirToken: false });
  });

  it("rechaza con el mismo error generico cuando no existe o no coincide el par DUI y correo", () => {
    const enlace = { ...basePlan, decision: "enlazar" as const, credencialesEnlace: credenciales };
    const inexistente = planificarCompletarRegistro({ ...enlace, candidatos: [] });
    const soloDui = planificarCompletarRegistro({
      ...enlace,
      candidatos: [candidato({ id: "v1", email: "otro@example.com" })],
    });
    const soloEmail = planificarCompletarRegistro({ ...enlace, candidatos: [candidato({ id: "v1", dui: "999999999" })] });
    expect(inexistente).toMatchObject({ tipo: "error", codigo: "VINCULACION_FALLIDA", consumirToken: false });
    expect(soloDui).toEqual(inexistente);
    expect(soloEmail).toEqual(inexistente);
  });

  it("exige DUI y correo para enlazar y no acepta un solo identificador", () => {
    const plan = planificarCompletarRegistro({
      ...basePlan,
      decision: "enlazar",
      credencialesEnlace: null,
      candidatos: [candidato({ id: "v1" })],
    });
    expect(plan).toMatchObject({ tipo: "error", codigo: "IDENTIFICADOR_INVALIDO" });
  });

  it("aplica la misma validacion de entrada al enlazar", () => {
    const plan = planificarCompletarRegistro({
      ...basePlan,
      decision: "enlazar",
      credencialesEnlace: credenciales,
      candidatos: [candidato({ id: "v1" })],
      datos: { nombre: "", apellido: "", telefonoWhatsapp: "123" },
    });
    expect(plan).toMatchObject({ tipo: "error", codigo: "DATOS_INVALIDOS" });
  });

  it("vincula sin sobrescribir datos existentes y conserva las credenciales verificadas", () => {
    const plan = planificarCompletarRegistro({
      ...basePlan,
      decision: "enlazar",
      credencialesEnlace: credenciales,
      candidatos: [candidato({ id: "v1", genero: "masculino", telefonoWhatsapp: undefined })],
      datos: { nombre: "", apellido: "", genero: "femenino", telefonoWhatsapp: "7111-2222", telefono: "70009999" },
    });
    expect(plan).toEqual({
      tipo: "inscribir_existente",
      vagoId: "v1",
      credenciales,
      parches: { telefonoWhatsapp: "71112222", telefonoWhatsappNormalizado: "71112222" },
      consumirToken: true,
    });
  });

  it("no consume el token cuando el tour no esta disponible", () => {
    const plan = planificarCompletarRegistro({ ...basePlan, tourDisponible: false });
    expect(plan).toMatchObject({ tipo: "error", codigo: "TOUR_NO_DISPONIBLE", consumirToken: false });
  });
});

describe("confirmacion de email", () => {
  it("omite el correo sin email y no afirma monto cero", () => {
    expect(debeOmitirConfirmacionEmail("", 0)).toEqual({ omitir: true, incluirMonto: false });
    expect(debeOmitirConfirmacionEmail("ana@mail.com", 0)).toEqual({ omitir: false, incluirMonto: false });
    expect(debeOmitirConfirmacionEmail("ana@mail.com", 25)).toEqual({ omitir: false, incluirMonto: true });
  });
});
