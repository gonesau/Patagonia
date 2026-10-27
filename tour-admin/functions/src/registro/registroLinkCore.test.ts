import { describe, expect, it } from "vitest";
import {
  completarRegistroLink,
  consultarLinkRegistro,
  crearLinkRegistro,
  montoAcordadoInicial,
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
  };
}

function repoMemoria(seed?: { vagos?: VagoRegistroDoc[]; inscripciones?: InscripcionActivaDoc[] }): RegistroRepositorio & {
  links: RegistroLinkDoc[];
  creados: number;
} {
  const links: RegistroLinkDoc[] = [];
  const vagos = seed?.vagos ?? [];
  const inscripciones = seed?.inscripciones ?? [];
  let creados = 0;
  return {
    links,
    get creados() {
      return creados;
    },
    async obtenerTour() {
      return tourBase();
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
    async ejecutarCompletar(input) {
      const link = links.find((item) => item.token === input.token);
      if (!link || link.estado !== "pendiente") {
        throw new Error("TOKEN_USADO");
      }
      link.estado = "usado";
      creados += input.plan.tipo === "crear_e_inscribir" ? 1 : 0;
      const vagoId = input.plan.tipo === "inscribir_existente" ? input.plan.vagoId : "nuevo";
      link.vagoId = vagoId;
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

  it("resuelve match unico y ambiguo", async () => {
    const repo = repoMemoria({
      vagos: [
        {
          id: "v1",
          nombre: "Maria",
          apellido: "Gomez",
          telefono: "70001111",
          activo: true,
          eliminadoDefinitivamente: false,
          fechaNacimientoPresente: true,
        },
        {
          id: "v2",
          nombre: "Pedro",
          apellido: "Lopez",
          telefono: "70001111",
          activo: true,
          eliminadoDefinitivamente: false,
          fechaNacimientoPresente: false,
        },
      ],
    });
    const creado = await crearLinkRegistro({ repo, tourId: "tour-1", creadoPor: "admin", ahora });
    const ambiguo = await resolverIdentidadRegistro({
      repo,
      token: creado.token,
      identificador: "70001111",
      ahora,
    });
    expect(ambiguo.resultado).toBe("ambiguo");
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
    expect(ok).toEqual({ ok: true });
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
