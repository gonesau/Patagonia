import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAdminDb } from "../testing/fakeAdminDb";

vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));

import { firestoreRegistroRepositorio } from "./firestoreRegistroRepositorio";
import type { CrearVagoInput, PlanEjecutable } from "./registroLinkCore";

const ahora = new Date("2026-09-08T12:00:00.000Z");
const inicioFuturo = Timestamp.fromDate(new Date("2026-10-01T12:00:00.000Z"));
const credenciales = { dui: "012345678", email: "maria@example.com" };

function tourDoc(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { nombre: "Cascada", fechaInicio: inicioFuturo, cupoMaximo: 3, cancelado: false, precioVenta: 30, ...extra };
}

function vagoDoc(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nombre: "Maria",
    apellido: "Gomez",
    email: "maria@example.com",
    emailNormalizado: "maria@example.com",
    dui: "012345678",
    duiNormalizado: "012345678",
    telefono: "70001111",
    genero: "masculino",
    activo: true,
    ...extra,
  };
}

function sembrar(extra: Record<string, Record<string, unknown>> = {}): void {
  fakeAdminDb.reset({
    "registro_links/tok": { estado: "pendiente", tourId: "tour-1", expiraEn: inicioFuturo },
    "tours/tour-1": tourDoc(),
    "vagos/v1": vagoDoc(),
    ...extra,
  });
}

function planExistente(parches: Record<string, string> = {}): PlanEjecutable {
  return { tipo: "inscribir_existente", vagoId: "v1", credenciales, parches, consumirToken: true };
}

function vagoNuevo(extra: Partial<CrearVagoInput> = {}): CrearVagoInput {
  return { nombre: "Ana", apellido: "Lopez", telefono: "70002222", searchPrefixes: ["ana"], ...extra };
}

function planNuevo(): PlanEjecutable {
  return { tipo: "crear_e_inscribir", datos: { nombre: "Ana", apellido: "Lopez" }, consumirToken: true };
}

function ejecutar(plan: PlanEjecutable, crearVago?: CrearVagoInput) {
  return firestoreRegistroRepositorio.ejecutarCompletar({ token: "tok", tourId: "tour-1", plan, crearVago, ahora });
}

describe("obtenerTour", () => {
  beforeEach(() => sembrar());

  it("marca como eliminado un tour desactivado o eliminado definitivamente", async () => {
    expect(await firestoreRegistroRepositorio.obtenerTour("tour-1")).toMatchObject({ eliminado: false, cancelado: false });
    fakeAdminDb.write("tours/tour-1", tourDoc({ activo: false }));
    expect(await firestoreRegistroRepositorio.obtenerTour("tour-1")).toMatchObject({ eliminado: true });
    fakeAdminDb.write("tours/tour-1", tourDoc({ eliminadoDefinitivamente: true }));
    expect(await firestoreRegistroRepositorio.obtenerTour("tour-1")).toMatchObject({ eliminado: true });
  });
});

describe("obtenerInscripcion", () => {
  beforeEach(() => sembrar({ "tours/tour-1/inscripciones/i1": { vagoId: "v1", estado: "cancelado" } }));

  it("lee una inscripcion puntual con su estado", async () => {
    expect(await firestoreRegistroRepositorio.obtenerInscripcion("tour-1", "i1")).toEqual({
      id: "i1",
      vagoId: "v1",
      estado: "cancelado",
    });
  });

  it("devuelve null si la inscripcion no existe", async () => {
    expect(await firestoreRegistroRepositorio.obtenerInscripcion("tour-1", "inexistente")).toBeNull();
  });
});

describe("ejecutarCompletar: vinculacion de un perfil existente", () => {
  beforeEach(() => sembrar());

  it("inscribe, usa el link y solo completa campos vacios", async () => {
    const parches = { genero: "femenino", telefonoWhatsapp: "71112222", telefonoWhatsappNormalizado: "71112222" };
    const resultado = await ejecutar(planExistente(parches));
    const vago = fakeAdminDb.read("vagos/v1");
    expect(resultado.vagoId).toBe("v1");
    expect(vago?.genero).toBe("masculino");
    expect(vago?.telefonoWhatsapp).toBe("71112222");
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("usado");
    expect(fakeAdminDb.listPaths("tours/tour-1/inscripciones")).toHaveLength(1);
  });

  it("rechaza sin escribir si el perfil ya no coincide con DUI y correo", async () => {
    fakeAdminDb.write("vagos/v1", vagoDoc({ email: "cambiado@example.com" }));
    await expect(ejecutar(planExistente({ genero: "femenino" }))).rejects.toThrow("VINCULACION_FALLIDA");
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("pendiente");
    expect(fakeAdminDb.read("vagos/v1")?.genero).toBe("masculino");
    expect(fakeAdminDb.listPaths("tours/tour-1/inscripciones")).toHaveLength(0);
  });

  it.each([
    ["inactivo", { activo: false }],
    ["eliminado definitivamente", { eliminadoDefinitivamente: true }],
  ])("rechaza un perfil %s", async (_nombre, extra) => {
    fakeAdminDb.write("vagos/v1", vagoDoc(extra));
    await expect(ejecutar(planExistente())).rejects.toThrow("VINCULACION_FALLIDA");
  });

  it("rechaza si el perfil no existe", async () => {
    fakeAdminDb.remove("vagos/v1");
    await expect(ejecutar(planExistente())).rejects.toThrow("VINCULACION_FALLIDA");
  });

  it("no inscribe dos veces al mismo viajero", async () => {
    sembrar({ "tours/tour-1/inscripciones/i1": { vagoId: "v1", estado: "inscrito" } });
    await expect(ejecutar(planExistente())).rejects.toThrow("YA_INSCRITO");
  });

  it("descarta parches de DUI o correo sobre un perfil que ya los tiene", async () => {
    await ejecutar(planExistente({ dui: "999999999", duiNormalizado: "999999999", email: "x@y.co", emailNormalizado: "x@y.co" }));
    const vago = fakeAdminDb.read("vagos/v1");
    expect(vago?.dui).toBe("012345678");
    expect(vago?.email).toBe("maria@example.com");
  });

  it("rechaza una fecha de nacimiento invalida en el parche", async () => {
    sembrar({ "vagos/v1": vagoDoc({ genero: "masculino" }) });
    await expect(ejecutar(planExistente({ fechaNacimiento: "1990-02-30" }))).rejects.toThrow("DATOS_INVALIDOS");
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("pendiente");
  });

  it("guarda la fecha de nacimiento valida como Date", async () => {
    await ejecutar(planExistente({ fechaNacimiento: "1990-05-01" }));
    expect(fakeAdminDb.read("vagos/v1")?.fechaNacimiento).toEqual(new Date("1990-05-01T00:00:00.000Z"));
  });
});

describe("ejecutarCompletar: alta nueva y unicidad", () => {
  beforeEach(() => sembrar());

  it("crea el viajero con campos normalizados y la inscripcion", async () => {
    const resultado = await ejecutar(
      planNuevo(),
      vagoNuevo({ email: "ana@example.com", emailNormalizado: "ana@example.com", dui: "111111111", duiNormalizado: "111111111" }),
    );
    expect(fakeAdminDb.read(`vagos/${resultado.vagoId}`)).toMatchObject({ emailNormalizado: "ana@example.com", duiNormalizado: "111111111" });
    expect(fakeAdminDb.read("registro_links/tok")).toMatchObject({ estado: "usado", vagoId: resultado.vagoId });
  });

  function expectNingunaEscritura(): void {
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("pendiente");
    expect(fakeAdminDb.listPaths("vagos")).toEqual(["vagos/v1"]);
    expect(fakeAdminDb.listPaths("tours/tour-1/inscripciones")).toHaveLength(0);
  }

  it("rechaza un DUI de otra persona aunque el correo sea nuevo", async () => {
    const datos = vagoNuevo({
      dui: "012345678",
      duiNormalizado: "012345678",
      email: "nuevo@example.com",
      emailNormalizado: "nuevo@example.com",
    });
    await expect(ejecutar(planNuevo(), datos)).rejects.toThrow("REQUIERE_CONFIRMACION");
    expectNingunaEscritura();
  });

  it("rechaza un correo de otra persona aunque el DUI sea nuevo", async () => {
    const datos = vagoNuevo({
      dui: "111111111",
      duiNormalizado: "111111111",
      email: "maria@example.com",
      emailNormalizado: "maria@example.com",
    });
    await expect(ejecutar(planNuevo(), datos)).rejects.toThrow("REQUIERE_CONFIRMACION");
    expectNingunaEscritura();
  });

  it("rechaza DUI y correo en uso con el mismo error, sin revelar cual coincide", async () => {
    const porDui = await ejecutar(
      planNuevo(),
      vagoNuevo({ dui: "012345678", duiNormalizado: "012345678", email: "otro@example.com", emailNormalizado: "otro@example.com" }),
    ).catch((error: unknown) => error as Error);
    const porEmail = await ejecutar(
      planNuevo(),
      vagoNuevo({ dui: "222222222", duiNormalizado: "222222222", email: "maria@example.com", emailNormalizado: "maria@example.com" }),
    ).catch((error: unknown) => error as Error);
    expect(porDui).toBeInstanceOf(Error);
    expect(porEmail).toEqual(porDui);
  });

  it("detecta un DUI duplicado que solo existe en el campo sin normalizar", async () => {
    sembrar({ "vagos/v1": { nombre: "Maria", apellido: "G", dui: "012345678" } });
    await expect(ejecutar(planNuevo(), vagoNuevo({ dui: "012345678", duiNormalizado: "012345678" }))).rejects.toThrow(
      "REQUIERE_CONFIRMACION",
    );
  });

  it("detecta un DUI antiguo guardado con guion", async () => {
    sembrar({ "vagos/v1": { nombre: "Maria", apellido: "G", dui: "01234567-8" } });
    await expect(ejecutar(planNuevo(), vagoNuevo({ dui: "012345678", duiNormalizado: "012345678" }))).rejects.toThrow(
      "REQUIERE_CONFIRMACION",
    );
  });

  it("detecta un correo duplicado que solo existe en emailNormalizado", async () => {
    sembrar({ "vagos/v1": { nombre: "Maria", apellido: "G", emailNormalizado: "maria@example.com" } });
    await expect(
      ejecutar(planNuevo(), vagoNuevo({ email: "maria@example.com", emailNormalizado: "maria@example.com" })),
    ).rejects.toThrow("REQUIERE_CONFIRMACION");
  });

  it("detecta un correo duplicado que solo existe en el campo sin normalizar", async () => {
    sembrar({ "vagos/v1": { nombre: "Maria", apellido: "G", email: "maria@example.com" } });
    await expect(
      ejecutar(planNuevo(), vagoNuevo({ email: "maria@example.com", emailNormalizado: "maria@example.com" })),
    ).rejects.toThrow("REQUIERE_CONFIRMACION");
  });

  it("permite un alta cuyo DUI y correo no existen en ningun perfil", async () => {
    const resultado = await ejecutar(
      planNuevo(),
      vagoNuevo({ dui: "333333333", duiNormalizado: "333333333", email: "libre@example.com", emailNormalizado: "libre@example.com" }),
    );
    expect(fakeAdminDb.read(`vagos/${resultado.vagoId}`)).toMatchObject({ duiNormalizado: "333333333" });
  });

  it("rechaza una fecha de nacimiento invalida sin consumir el link", async () => {
    await expect(ejecutar(planNuevo(), vagoNuevo({ fechaNacimiento: "no-es-fecha" }))).rejects.toThrow("DATOS_INVALIDOS");
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("pendiente");
    expect(fakeAdminDb.listPaths("vagos")).toEqual(["vagos/v1"]);
  });

  it("exige los datos del viajero nuevo", async () => {
    await expect(ejecutar(planNuevo())).rejects.toThrow("DATOS_INVALIDOS");
  });
});

describe("ejecutarCompletar: tour y link", () => {
  it.each([
    ["cancelado", { cancelado: true }],
    ["desactivado", { activo: false }],
    ["eliminado definitivamente", { eliminadoDefinitivamente: true }],
    ["ya iniciado", { fechaInicio: Timestamp.fromDate(new Date("2026-09-08T11:00:00.000Z")) }],
  ])("rechaza un tour %s dentro de la transaccion", async (_nombre, extra) => {
    sembrar({ "tours/tour-1": tourDoc(extra) });
    await expect(ejecutar(planExistente())).rejects.toThrow("TOUR_NO_DISPONIBLE");
    expect(fakeAdminDb.read("registro_links/tok")?.estado).toBe("pendiente");
  });

  it("rechaza un link ya usado", async () => {
    sembrar({ "registro_links/tok": { estado: "usado", tourId: "tour-1" } });
    await expect(ejecutar(planExistente())).rejects.toThrow("TOKEN_USADO");
  });

  it("rechaza cuando no queda cupo", async () => {
    sembrar({
      "tours/tour-1": tourDoc({ cupoMaximo: 1 }),
      "tours/tour-1/inscripciones/i1": { vagoId: "otro", estado: "inscrito" },
    });
    await expect(ejecutar(planExistente())).rejects.toThrow("SIN_CUPO");
  });
});
