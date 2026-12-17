import { describe, expect, it, vi } from "vitest";
import type { RegistroLogger } from "./registroLogger.js";
import {
  completarRegistroLink,
  consultarLinkRegistro,
  crearLinkRegistro,
  montoAcordadoInicial,
  registrarPreferenciaPago,
  RegistroNegocioError,
  resolverIdentidadRegistro,
  type InscripcionActivaDoc,
  type RegistroLinkDoc,
  type RegistroRepositorio,
  type TourRegistroDoc,
  type VagoRegistroDoc,
} from "./registroLinkCore.js";

describe("montoAcordadoInicial", () => {
  it("usa el precio de venta del tour redondeado a centavos", () => {
    expect(montoAcordadoInicial(45)).toBe(45);
    expect(montoAcordadoInicial(19.999)).toBe(20);
  });

  it("devuelve 0 cuando el tour no tiene un precio válido", () => {
    expect(montoAcordadoInicial(undefined)).toBe(0);
    expect(montoAcordadoInicial("abc")).toBe(0);
    expect(montoAcordadoInicial(-5)).toBe(0);
  });
});

function tourBase(): TourRegistroDoc {
  return {
    id: "tour-1",
    nombre: "Cascada",
    fechaInicio: new Date("2026-09-20T12:00:00.000Z"),
    cupoMaximo: 2,
    cancelado: false,
    eliminado: false,
  };
}

function repoMemoria(seed?: {
  vagos?: VagoRegistroDoc[];
  inscripciones?: InscripcionActivaDoc[];
  tour?: Partial<TourRegistroDoc>;
}): RegistroRepositorio & {
  links: RegistroLinkDoc[];
  preferencias: string[];
  creadas: InscripcionActivaDoc[];
  creados: number;
  ejecuciones: Array<Parameters<RegistroRepositorio["ejecutarCompletar"]>[0]>;
} {
  const links: RegistroLinkDoc[] = [];
  const preferencias: string[] = [];
  const ejecuciones: Array<Parameters<RegistroRepositorio["ejecutarCompletar"]>[0]> = [];
  const vagos = seed?.vagos ?? [];
  const inscripciones = seed?.inscripciones ?? [];
  const creadas: InscripcionActivaDoc[] = [];
  let creados = 0;
  return {
    links,
    preferencias,
    creadas,
    ejecuciones,
    get creados() {
      return creados;
    },
    async obtenerTour() {
      return { ...tourBase(), ...seed?.tour };
    },
    async crearLink(doc) {
      links.push(doc);
    },
    async obtenerLink(token) {
      return links.find((item) => item.token === token) ?? null;
    },
    async listarLinks() {
      return links;
    },
    async revocarLink(token) {
      const link = links.find((item) => item.token === token);
      if (link) {
        link.estado = "revocado";
      }
    },
    async buscarCandidatos(identificador) {
      return vagos.filter((item) => {
        if (identificador.tipo === "dui") {
          return item.dui === identificador.valor;
        }
        if (identificador.tipo === "email") {
          return item.email === identificador.valor;
        }
        return item.telefono === identificador.valor || item.telefonoWhatsapp === identificador.valor;
      });
    },
    async listarInscripciones() {
      return inscripciones;
    },
    async obtenerInscripcion(_tourId, inscripcionId) {
      return [...inscripciones, ...creadas].find((item) => item.id === inscripcionId) ?? null;
    },
    async obtenerDatosPago() {
      return {
        cuentas: [{ banco: "Agrícola", titular: "Patagonia", tipoCuenta: "ahorro", numeroCuenta: "123456" }],
        instruccionesEfectivo: "Pagá en oficina",
      };
    },
    async guardarPreferenciaPago(input) {
      preferencias.push(input.metodo);
    },
    async ejecutarCompletar(input) {
      const link = links.find((item) => item.token === input.token);
      if (!link || link.estado !== "pendiente") {
        throw new Error("TOKEN_USADO");
      }
      ejecuciones.push(input);
      link.estado = "usado";
      creados += input.plan.tipo === "crear_e_inscribir" ? 1 : 0;
      const vagoId = input.plan.tipo === "inscribir_existente" ? input.plan.vagoId : "nuevo";
      link.vagoId = vagoId;
      link.inscripcionId = "ins-1";
      creadas.push({ id: "ins-1", vagoId, estado: "inscrito" });
      return { vagoId, inscripcionId: "ins-1" };
    },
  };
}

const ahora = new Date("2026-09-08T12:00:00.000Z");

describe("registroLinkCore", () => {
  it("crea un link y lo consulta sin reservar cupo", async () => {
    const repo = repoMemoria();
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    const consulta = await consultarLinkRegistro({ repo, token: creado.token, ahora });
    expect(consulta).toMatchObject({ usable: true, tourNombre: "Cascada" });
    expect(repo.links[0]?.estado).toBe("pendiente");
  });

  it("completa un alta nueva y no reutiliza el token", async () => {
    const repo = repoMemoria();
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    const ok = await completarRegistroLink({
      repo,
      token: creado.token,
      identificador: "70002222",
      decision: "crear",
      datos: { nombre: "Ana", apellido: "Lopez", telefono: "70002222" },
      ahora,
    });
    expect(ok).toMatchObject({ ok: true, opcionesPago: { cuentas: [{ banco: "Agrícola" }] } });
    const replay = await completarRegistroLink({
      repo,
      token: creado.token,
      identificador: "70003333",
      decision: "crear",
      datos: { nombre: "Luis", apellido: "Perez", telefono: "70003333" },
      ahora,
    });
    expect(replay).toMatchObject({ ok: false, codigo: "TOKEN_USADO" });
  });

  it("no consume el token si no hay cupo", async () => {
    const repo = repoMemoria({
      inscripciones: [
        { id: "i1", vagoId: "a", estado: "inscrito" },
        { id: "i2", vagoId: "b", estado: "inscrito" },
      ],
    });
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    const resultado = await completarRegistroLink({
      repo,
      token: creado.token,
      identificador: "70002222",
      decision: "crear",
      datos: { nombre: "Ana", apellido: "Lopez", telefono: "70002222" },
      ahora,
    });
    expect(resultado).toMatchObject({ ok: false, codigo: "SIN_CUPO" });
    expect(repo.links[0]?.estado).toBe("pendiente");
  });
});

describe("opciones de pago en el registro", () => {
  async function registrar(repo: ReturnType<typeof repoMemoria>) {
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    await completarRegistroLink({
      repo,
      token: creado.token,
      identificador: "70002222",
      decision: "crear",
      datos: { nombre: "Ana", apellido: "Lopez", telefono: "70002222" },
      ahora,
    });
    return creado.token;
  }

  it("un link usado devuelve yaInscrito con las opciones de pago", async () => {
    const repo = repoMemoria({ tour: { precioVenta: 30, linkPagoWompi: "https://checkout.wompi.sv/l/x" } });
    const token = await registrar(repo);
    const consulta = await consultarLinkRegistro({ repo, token, ahora });
    expect(consulta).toMatchObject({
      usable: false,
      yaInscrito: true,
      opcionesPago: { montoTotal: 30, linkPagoWompi: "https://checkout.wompi.sv/l/x" },
    });
  });

  it("un link usado de un tour cancelado no expone opciones de pago", async () => {
    const repo = repoMemoria();
    const token = await registrar(repo);
    const cancelado = repoMemoria({ tour: { cancelado: true } });
    cancelado.links.push(...repo.links);
    const consulta = await consultarLinkRegistro({ repo: cancelado, token, ahora });
    expect(consulta).toMatchObject({ usable: false });
    expect(consulta).not.toHaveProperty("opcionesPago");
  });

  it("guarda la preferencia solo con el link usado y un método válido", async () => {
    const repo = repoMemoria();
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    await expect(
      registrarPreferenciaPago({ repo, token: creado.token, metodo: "tarjeta", ahora }),
    ).rejects.toMatchObject({ codigo: "DATOS_INVALIDOS" });
    const usado = repoMemoria();
    const tokenUsado = await registrar(usado);
    await registrarPreferenciaPago({ repo: usado, token: tokenUsado, metodo: "transferencia", ahora });
    expect(usado.preferencias).toEqual(["transferencia"]);
    await expect(
      registrarPreferenciaPago({ repo: usado, token: tokenUsado, metodo: "bitcoin", ahora }),
    ).rejects.toMatchObject({ codigo: "DATOS_INVALIDOS" });
  });

  describe("preferencia de pago sobre un tour o inscripcion no vigente", () => {
    async function repoConInscripcion() {
      const repo = repoMemoria();
      const token = await registrar(repo);
      return { repo, token };
    }

    it.each([
      ["cancelado", { cancelado: true }],
      ["eliminado", { eliminado: true }],
      ["ya iniciado", { fechaInicio: new Date("2026-09-08T11:00:00.000Z") }],
    ])("rechaza con error de negocio generico si el tour esta %s", async (_nombre, tour) => {
      const { repo, token } = await repoConInscripcion();
      const repoNoVigente = { ...repo, obtenerTour: async () => ({ ...tourBase(), ...tour }) };
      await expect(
        registrarPreferenciaPago({ repo: repoNoVigente, token, metodo: "efectivo", ahora }),
      ).rejects.toMatchObject({ codigo: "TOUR_NO_DISPONIBLE" });
      expect(repo.preferencias).toEqual([]);
    });

    it("rechaza si el tour ya no existe", async () => {
      const { repo, token } = await repoConInscripcion();
      const repoSinTour = { ...repo, obtenerTour: async () => null };
      await expect(
        registrarPreferenciaPago({ repo: repoSinTour, token, metodo: "efectivo", ahora }),
      ).rejects.toMatchObject({ codigo: "TOUR_NO_DISPONIBLE" });
      expect(repo.preferencias).toEqual([]);
    });

    it("rechaza si la inscripcion fue cancelada", async () => {
      const { repo, token } = await repoConInscripcion();
      repo.creadas.forEach((inscripcion) => {
        inscripcion.estado = "cancelado";
      });
      await expect(registrarPreferenciaPago({ repo, token, metodo: "efectivo", ahora })).rejects.toMatchObject({
        codigo: "DATOS_INVALIDOS",
        message: "No fue posible registrar tu preferencia de pago.",
      });
      expect(repo.preferencias).toEqual([]);
    });

    it("rechaza si la inscripcion ya no existe", async () => {
      const { repo, token } = await repoConInscripcion();
      repo.creadas.length = 0;
      await expect(registrarPreferenciaPago({ repo, token, metodo: "efectivo", ahora })).rejects.toBeInstanceOf(
        RegistroNegocioError,
      );
      expect(repo.preferencias).toEqual([]);
    });
  });
});

function vagoBase(partial: Partial<VagoRegistroDoc> = {}): VagoRegistroDoc {
  return {
    id: "v1",
    nombre: "Maria",
    apellido: "Gomez",
    email: "maria@example.com",
    dui: "012345678",
    telefono: "70001111",
    activo: true,
    eliminadoDefinitivamente: false,
    fechaNacimientoPresente: true,
    ...partial,
  };
}

function loggerEspia(): RegistroLogger & { llamadas: string[] } {
  const llamadas: string[] = [];
  const registrar = (nivel: string) => (message: string, context?: unknown) => {
    llamadas.push(`${nivel} ${message} ${JSON.stringify(context ?? {})}`);
  };
  return { llamadas, info: vi.fn(registrar("info")), warn: vi.fn(registrar("warn")), error: vi.fn(registrar("error")) };
}

async function crearToken(repo: ReturnType<typeof repoMemoria>): Promise<string> {
  const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
  return creado.token;
}

describe("vinculacion de identidad (resolver)", () => {
  it("resuelve unico solo cuando DUI y correo coinciden con el mismo perfil", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const resultado = await resolverIdentidadRegistro({
      repo,
      token,
      identificador: "01234567-8",
      identificadorSecundario: "Maria@Example.com",
      ahora,
      logger: loggerEspia(),
    });
    expect(resultado).toEqual({ resultado: "unico", camposFaltantes: expect.any(Array) });
    expect(JSON.stringify(resultado)).not.toMatch(/Maria|Gomez|previewNombre/);
  });

  it("responde igual cuando el perfil no existe, solo coincide un dato o falta el segundo", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const consultar = (identificador: string, identificadorSecundario?: string) =>
      resolverIdentidadRegistro({ repo, token, identificador, identificadorSecundario, ahora, logger: loggerEspia() });
    const inexistente = await consultar("99999999-9", "nadie@example.com");
    expect(inexistente).toEqual({ resultado: "ninguno" });
    expect(await consultar("01234567-8", "otro@example.com")).toEqual(inexistente);
    expect(await consultar("99999999-9", "maria@example.com")).toEqual(inexistente);
    expect(await consultar("01234567-8")).toEqual(inexistente);
    expect(await consultar("7000-1111")).toEqual(inexistente);
  });

  it("devuelve invalido ante formatos incorrectos sin consultar perfiles", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const resultado = await resolverIdentidadRegistro({ repo, token, identificador: "abc", ahora });
    expect(resultado).toMatchObject({ resultado: "invalido" });
  });

  it("registra logs con DUI y correo enmascarados", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const logger = loggerEspia();
    await resolverIdentidadRegistro({
      repo,
      token,
      identificador: "01234567-8",
      identificadorSecundario: "maria@example.com",
      ahora,
      logger,
    });
    const salida = logger.llamadas.join("\n");
    expect(salida).toContain("*******78");
    expect(salida).toContain("m***@example.com");
    expect(salida).not.toContain("012345678");
    expect(salida).not.toContain("maria@example.com");
  });
});

describe("vinculacion de identidad (completar con enlazar)", () => {
  const datosVacios = { nombre: "", apellido: "" };

  function enlazar(repo: ReturnType<typeof repoMemoria>, token: string, extra: Partial<Parameters<typeof completarRegistroLink>[0]> = {}) {
    return completarRegistroLink({
      repo,
      token,
      identificador: "01234567-8",
      identificadorSecundario: "maria@example.com",
      decision: "enlazar",
      datos: datosVacios,
      ahora,
      logger: loggerEspia(),
      ...extra,
    });
  }

  it("vincula con DUI y correo correctos y entrega los datos verificados al repositorio", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const resultado = await enlazar(repo, token, { datos: { ...datosVacios, genero: "femenino" } });
    expect(resultado).toMatchObject({ ok: true });
    expect(repo.ejecuciones[0]?.plan).toMatchObject({
      tipo: "inscribir_existente",
      vagoId: "v1",
      credenciales: { dui: "012345678", email: "maria@example.com" },
      parches: { genero: "femenino" },
    });
  });

  it("no sobrescribe campos existentes del perfil", async () => {
    const repo = repoMemoria({ vagos: [vagoBase({ genero: "masculino", telefonoWhatsapp: "70005555" })] });
    const token = await crearToken(repo);
    await enlazar(repo, token, {
      datos: { ...datosVacios, genero: "femenino", telefonoWhatsapp: "7999-9999", telefono: "7888-8888" },
    });
    expect(repo.ejecuciones[0]?.plan).toMatchObject({ parches: {} });
  });

  it("rechaza con el mismo error generico cuando no existe o falla uno de los dos datos", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const inexistente = await enlazar(repo, token, {
      identificador: "99999999-9",
      identificadorSecundario: "nadie@example.com",
    });
    const emailIncorrecto = await enlazar(repo, token, { identificadorSecundario: "otro@example.com" });
    const duiIncorrecto = await enlazar(repo, token, { identificador: "99999999-9" });
    expect(inexistente).toEqual({
      ok: false,
      codigo: "VINCULACION_FALLIDA",
      mensaje: expect.stringContaining("No pudimos verificar"),
    });
    expect(emailIncorrecto).toEqual(inexistente);
    expect(duiIncorrecto).toEqual(inexistente);
    expect(JSON.stringify(inexistente)).not.toMatch(/Maria|Gomez|previewNombre/);
    expect(repo.links[0]?.estado).toBe("pendiente");
    expect(repo.ejecuciones).toHaveLength(0);
  });

  it("no permite enlazar con un solo identificador", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const resultado = await enlazar(repo, token, { identificadorSecundario: undefined });
    expect(resultado).toMatchObject({ ok: false, codigo: "IDENTIFICADOR_INVALIDO" });
    expect(repo.ejecuciones).toHaveLength(0);
  });

  it("aplica la validacion de entrada tambien al enlazar", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const conCorreoInvalido = await enlazar(repo, token, { identificadorSecundario: "maria@example.com\r\nBcc: x@y.com" });
    const conCampoLargo = await enlazar(repo, token, { datos: { ...datosVacios, genero: "x".repeat(40) } });
    expect(conCorreoInvalido).toMatchObject({ ok: false, codigo: "IDENTIFICADOR_INVALIDO" });
    expect(conCampoLargo).toMatchObject({ ok: false, codigo: "DATOS_INVALIDOS" });
    expect(repo.ejecuciones).toHaveLength(0);
  });

  it("ignora perfiles inactivos o eliminados", async () => {
    const repo = repoMemoria({ vagos: [vagoBase({ activo: false })] });
    const token = await crearToken(repo);
    expect(await enlazar(repo, token)).toMatchObject({ ok: false, codigo: "VINCULACION_FALLIDA" });
  });

  it("avisa si ya esta inscrito solo despues de verificar DUI y correo", async () => {
    const repo = repoMemoria({
      vagos: [vagoBase()],
      inscripciones: [{ id: "i1", vagoId: "v1", estado: "inscrito" }],
    });
    const token = await crearToken(repo);
    expect(await enlazar(repo, token)).toMatchObject({ ok: false, codigo: "YA_INSCRITO" });
    expect(await enlazar(repo, token, { identificadorSecundario: "otro@example.com" })).toMatchObject({
      codigo: "VINCULACION_FALLIDA",
    });
  });

  it("registra rechazos y exitos con datos enmascarados", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const logger = loggerEspia();
    await enlazar(repo, token, { identificadorSecundario: "otro@example.com", logger });
    await enlazar(repo, token, { logger });
    const salida = logger.llamadas.join("\n");
    expect(salida).toContain("warn registro.completar.rechazado");
    expect(salida).toContain("info registro.completar.exitoso");
    expect(salida).not.toContain("012345678");
    expect(salida).not.toContain("maria@example.com");
    expect(salida).not.toContain("otro@example.com");
    expect(salida).toContain("o***@example.com");
  });

  it("al crear un perfil duplicado no revela el nombre del perfil existente", async () => {
    const repo = repoMemoria({ vagos: [vagoBase()] });
    const token = await crearToken(repo);
    const resultado = await completarRegistroLink({
      repo,
      token,
      identificador: "01234567-8",
      decision: "crear",
      datos: { nombre: "Otra", apellido: "Persona", telefono: "70002222", dui: "01234567-8" },
      ahora,
      logger: loggerEspia(),
    });
    expect(resultado).toMatchObject({ ok: false, codigo: "REQUIERE_CONFIRMACION" });
    expect(JSON.stringify(resultado)).not.toMatch(/Maria|Gomez|previewNombre/);
  });
});

describe("tour no disponible en el link de registro", () => {
  const casos: Array<[string, Partial<TourRegistroDoc>]> = [
    ["cancelado", { cancelado: true }],
    ["eliminado", { eliminado: true }],
    ["ya iniciado", { fechaInicio: new Date("2026-09-08T11:59:59.000Z") }],
    ["que inicia ahora", { fechaInicio: ahora }],
  ];

  it.each(casos)("no permite crear links para un tour %s", async (_nombre, tour) => {
    const repo = repoMemoria({ tour });
    await expect(crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora })).rejects.toMatchObject({
      codigo: "TOUR_NO_DISPONIBLE",
    });
  });

  it.each(casos)("rechaza con mensaje generico al validar el link de un tour %s", async (_nombre, tour) => {
    const disponible = repoMemoria();
    const token = await crearToken(disponible);
    const repo = repoMemoria({ tour });
    repo.links.push(...disponible.links);
    const consulta = await consultarLinkRegistro({ repo, token, ahora });
    expect(consulta).toEqual({ usable: false, motivo: "Este tour ya no admite inscripciones." });
  });

  it.each(casos)("rechaza al registrar en un tour %s sin consumir el token", async (_nombre, tour) => {
    const disponible = repoMemoria();
    const token = await crearToken(disponible);
    const repo = repoMemoria({ tour });
    repo.links.push(...disponible.links);
    const resultado = await completarRegistroLink({
      repo,
      token,
      identificador: "70002222",
      decision: "crear",
      datos: { nombre: "Ana", apellido: "Lopez", telefono: "70002222" },
      ahora,
      logger: loggerEspia(),
    });
    expect(resultado).toEqual({
      ok: false,
      codigo: "TOUR_NO_DISPONIBLE",
      mensaje: "Este tour ya no admite inscripciones.",
    });
    expect(repo.links[0]?.estado).toBe("pendiente");
    expect(repo.ejecuciones).toHaveLength(0);
  });

  it.each(casos)("no consulta identidades en un tour %s", async (_nombre, tour) => {
    const disponible = repoMemoria();
    const token = await crearToken(disponible);
    const repo = repoMemoria({ tour, vagos: [vagoBase()] });
    repo.links.push(...disponible.links);
    await expect(
      resolverIdentidadRegistro({
        repo,
        token,
        identificador: "01234567-8",
        identificadorSecundario: "maria@example.com",
        ahora,
      }),
    ).rejects.toMatchObject({ codigo: "TOUR_NO_DISPONIBLE" });
  });
});