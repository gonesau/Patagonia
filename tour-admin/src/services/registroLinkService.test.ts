import { FirebaseError } from "firebase/app";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ callable: vi.fn(), httpsCallable: vi.fn() }));

vi.mock("firebase/functions", () => ({ httpsCallable: mocks.httpsCallable }));
vi.mock("./firebase", () => ({ getFirebaseFunctions: () => ({}) }));

import {
  MENSAJE_PERFIL_EXISTENTE,
  MENSAJE_VINCULACION_FALLIDA,
  RegistroLinkError,
  registroLinkService,
} from "./registroLinkService";

const datos = { nombre: "Ana", apellido: "Lopez", telefono: "7012-3456" };

function callableError(code: string, message: string, codigo?: string): FirebaseError {
  return Object.assign(new FirebaseError(code, message), { details: codigo ? { codigo } : undefined });
}

describe("registroLinkService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.httpsCallable.mockReturnValue(mocks.callable);
  });

  describe("resolver", () => {
    it("envia DUI y correo juntos al callable", async () => {
      mocks.callable.mockResolvedValue({ data: { resultado: "ninguno" } });

      await registroLinkService.resolver({ token: "tok", dui: "01234567-8", email: "ana@mail.com" });

      expect(mocks.httpsCallable).toHaveBeenCalledWith(expect.anything(), "resolverIdentidadRegistro");
      expect(mocks.callable).toHaveBeenCalledWith({
        token: "tok",
        identificador: "01234567-8",
        identificadorSecundario: "ana@mail.com",
      });
    });

    it("descarta cualquier nombre que el servidor incluya en la respuesta", async () => {
      mocks.callable.mockResolvedValue({
        data: { resultado: "unico", previewNombre: "Ana L.", camposFaltantes: ["telefono", 7] },
      });

      const resolucion = await registroLinkService.resolver({ token: "tok", dui: "012345678", email: "ana@mail.com" });

      expect(resolucion).toEqual({ resultado: "unico", camposFaltantes: ["telefono"] });
    });

    it("trata una respuesta desconocida como ausencia de perfil", async () => {
      mocks.callable.mockResolvedValue({ data: { resultado: "ambiguo" } });

      const resolucion = await registroLinkService.resolver({ token: "tok", dui: "012345678", email: "ana@mail.com" });

      expect(resolucion).toEqual({ resultado: "ninguno" });
    });
  });

  describe("completar", () => {
    it("al enlazar envia DUI como identificador y correo como secundario", async () => {
      mocks.callable.mockResolvedValue({ data: { ok: true, opcionesPago: { montoTotal: 10, cuentas: [] } } });

      const opciones = await registroLinkService.completar({
        decision: "enlazar",
        token: "tok",
        dui: "01234567-8",
        email: "ana@mail.com",
        datos,
      });

      expect(mocks.callable).toHaveBeenCalledWith({
        token: "tok",
        decision: "enlazar",
        identificador: "01234567-8",
        identificadorSecundario: "ana@mail.com",
        datos,
      });
      expect(opciones).toEqual({ montoTotal: 10, cuentas: [] });
    });

    it("al crear envia un unico identificador sin secundario", async () => {
      mocks.callable.mockResolvedValue({ data: { ok: true } });

      const opciones = await registroLinkService.completar({
        decision: "crear",
        token: "tok",
        identificador: "ana@mail.com",
        datos,
      });

      expect(mocks.callable).toHaveBeenCalledWith({
        token: "tok",
        decision: "crear",
        identificador: "ana@mail.com",
        datos,
      });
      expect(opciones).toBeNull();
    });

    it("convierte VINCULACION_FALLIDA en un mensaje fijo sin importar el texto del servidor", async () => {
      mocks.callable.mockRejectedValue(
        callableError("functions/failed-precondition", "Texto del servidor con detalle", "VINCULACION_FALLIDA"),
      );

      const error = await registroLinkService
        .completar({ decision: "enlazar", token: "tok", dui: "012345678", email: "ana@mail.com", datos })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(RegistroLinkError);
      expect(error).toMatchObject({ codigo: "VINCULACION_FALLIDA", message: MENSAJE_VINCULACION_FALLIDA });
      expect((error as RegistroLinkError).esFalloDeVerificacion).toBe(true);
      expect(error).not.toHaveProperty("previewNombre");
    });

    it("convierte REQUIERE_CONFIRMACION en un mensaje fijo sin datos del perfil", async () => {
      mocks.callable.mockRejectedValue(
        callableError("functions/failed-precondition", "Maria G. ya existe", "REQUIERE_CONFIRMACION"),
      );

      const error = await registroLinkService
        .completar({ decision: "crear", token: "tok", identificador: "ana@mail.com", datos })
        .catch((caught: unknown) => caught);

      expect(error).toMatchObject({ codigo: "REQUIERE_CONFIRMACION", message: MENSAJE_PERFIL_EXISTENTE });
      expect((error as RegistroLinkError).esFalloDeVerificacion).toBe(true);
    });

    it("conserva el mensaje de negocio de otros codigos y no los marca como fallo de verificacion", async () => {
      mocks.callable.mockRejectedValue(callableError("functions/failed-precondition", "No hay cupos.", "SIN_CUPO"));

      const error = await registroLinkService
        .completar({ decision: "crear", token: "tok", identificador: "ana@mail.com", datos })
        .catch((caught: unknown) => caught);

      expect(error).toMatchObject({ codigo: "SIN_CUPO", message: "No hay cupos." });
      expect((error as RegistroLinkError).esFalloDeVerificacion).toBe(false);
    });

    it("oculta errores tecnicos de Firebase", async () => {
      mocks.callable.mockRejectedValue(new FirebaseError("functions/internal", "stack interno de Firestore"));

      const error = await registroLinkService
        .completar({ decision: "crear", token: "tok", identificador: "ana@mail.com", datos })
        .catch((caught: unknown) => caught);

      expect((error as RegistroLinkError).message).not.toContain("Firestore");
    });
  });
});
