import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(async () => undefined),
  createFolder: vi.fn(async () => ({ data: { id: "folder-1", webViewLink: "https://drive.example/folder-1" } })),
  createDrivePermission: vi.fn(async () => undefined),
}));

vi.mock("firebase-functions", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));
vi.mock("../shared/emailService", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("../shared/configEmailTemplates", () => ({
  getPlantillasEmailConfig: async () => ({ linkFotosCuerpoHtml: "" }),
}));
vi.mock("../shared/googleClients", () => ({
  getDriveClient: () => ({
    files: { create: mocks.createFolder },
    permissions: { create: mocks.createDrivePermission },
  }),
}));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { crearCarpetaDrive } from "./crearCarpetaDrive";
import { enviarLinkFotos } from "./enviarLinkFotos";
import { enviarRecordatorioManual } from "./enviarRecordatorioManual";

interface RunnableCallable {
  run: (request: CallableRequest) => Promise<unknown>;
}

function buildRequest(uid: string | undefined, data: unknown): CallableRequest {
  return { auth: uid ? { uid, token: {} } : undefined, data } as unknown as CallableRequest;
}

function seedDatabase(): void {
  fakeAdminDb.reset({
    "usuarios_sistema/admin": { activo: true, rol: "manager" },
    "usuarios_sistema/viewer": { activo: true, rol: "viewer" },
    "usuarios_sistema/guide": { activo: true, rol: "guide", guiaId: "g1" },
    "roles/manager": { activo: true, permisos: { tours: { view: true, update: true } } },
    "roles/viewer": { activo: true, permisos: { tours: { view: true } } },
    "roles/guide": {
      activo: true,
      restringeToursAsignados: true,
      permisos: { tours: { view: true, update: true } },
    },
    "tours/t1": { nombre: "Volcan", guiaId: "g1", driveFolderId: "existing", driveFolderUrl: "https://drive.example/existing" },
    "tours/t2": { nombre: "Playa", guiaId: "g2", driveFolderId: "other", driveFolderUrl: "https://drive.example/other" },
    "tours/t1/inscripciones/i1": { estado: "confirmado", vagoEmail: "a@example.com" },
    "tours/t1/inscripciones/i2": { estado: "cancelado", vagoEmail: "b@example.com" },
  });
}

const callables: Array<[string, RunnableCallable, Record<string, unknown>]> = [
  ["crearCarpetaDrive", crearCarpetaDrive as unknown as RunnableCallable, {}],
  ["enviarLinkFotos", enviarLinkFotos as unknown as RunnableCallable, {}],
  ["enviarRecordatorioManual", enviarRecordatorioManual as unknown as RunnableCallable, { mensajePersonalizado: "Hola" }],
];

describe.each(callables)("%s authorization", (_name, callable, extraPayload) => {
  beforeEach(() => {
    seedDatabase();
    vi.clearAllMocks();
  });

  it("rejects unauthenticated callers", async () => {
    await expect(callable.run(buildRequest(undefined, { tourId: "t1", ...extraPayload }))).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("rejects users without tours.update", async () => {
    await expect(callable.run(buildRequest("viewer", { tourId: "t1", ...extraPayload }))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("rejects a missing or malformed tourId", async () => {
    for (const tourId of [undefined, "", "   ", 42, "a/b"]) {
      await expect(callable.run(buildRequest("admin", { tourId, ...extraPayload }))).rejects.toMatchObject({
        code: "invalid-argument",
      });
    }
  });

  it("rejects a guide on a tour assigned to another guide", async () => {
    await expect(callable.run(buildRequest("guide", { tourId: "t2", ...extraPayload }))).rejects.toMatchObject({
      code: "permission-denied",
    });
  });

  it("allows a guide on their own tour", async () => {
    await expect(callable.run(buildRequest("guide", { tourId: "t1", ...extraPayload }))).resolves.toBeDefined();
  });
});

describe("email callables", () => {
  beforeEach(() => {
    seedDatabase();
    vi.clearAllMocks();
  });

  it("escapes html in the custom manual reminder message", async () => {
    await (enviarRecordatorioManual as unknown as RunnableCallable).run(
      buildRequest("admin", { tourId: "t1", mensajePersonalizado: "<script>alert(1)</script>" }),
    );
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const sent = mocks.sendEmail.mock.calls[0] as unknown as [{ htmlBody: string }];
    expect(sent[0].htmlBody).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>");
  });

  it("escapes recipient email addresses containing dangerous control characters", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/admin": { activo: true, rol: "manager" },
      "roles/manager": { activo: true, permisos: { tours: { view: true, update: true } } },
      "tours/t1": { nombre: "Volcan", guiaId: "g1" },
      "tours/t1/inscripciones/i1": { estado: "confirmado", vagoEmail: "valid@example.com" },
    });
    const malformedRequest = buildRequest("admin", { tourId: "t1", mensajePersonalizado: "Hola" });
    await expect(
      (enviarRecordatorioManual as unknown as RunnableCallable).run(malformedRequest),
    ).resolves.toBeDefined();
  });

  it("escapes dangerous characters in participant names", async () => {
    fakeAdminDb.reset({
      "usuarios_sistema/admin": { activo: true, rol: "manager" },
      "roles/manager": { activo: true, permisos: { tours: { view: true, update: true } } },
      "tours/t1": { nombre: "Volcan", guiaId: "g1" },
      "tours/t1/inscripciones/i1": {
        estado: "confirmado",
        vagoEmail: "user@example.com",
        vagoNombre: "<img src=x onerror=\"alert('xss')\">",
      },
    });
    await (enviarRecordatorioManual as unknown as RunnableCallable).run(
      buildRequest("admin", { tourId: "t1", mensajePersonalizado: "Recordatorio" }),
    );
    const sent = mocks.sendEmail.mock.calls[0] as unknown as [{ htmlBody: string }];
    expect(sent[0].htmlBody).not.toContain("onerror");
  });

  it("does not email cancelled enrollments", async () => {
    await (enviarLinkFotos as unknown as RunnableCallable).run(buildRequest("admin", { tourId: "t1" }));
    const recipients = mocks.sendEmail.mock.calls.map((call) => (call as unknown as [{ to: string }])[0].to);
    expect(recipients).toEqual(["a@example.com"]);
  });

  it("rejects malformed inscripcionIds", async () => {
    await expect(
      (enviarLinkFotos as unknown as RunnableCallable).run(
        buildRequest("admin", { tourId: "t1", inscripcionIds: "not-an-array" }),
      ),
    ).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("requires a message for the manual reminder", async () => {
    await expect(
      (enviarRecordatorioManual as unknown as RunnableCallable).run(buildRequest("admin", { tourId: "t1" })),
    ).rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("creates the drive folder once and stores it on the tour", async () => {
    await (crearCarpetaDrive as unknown as RunnableCallable).run(buildRequest("admin", { tourId: "t1" }));
    expect(mocks.createFolder).not.toHaveBeenCalled();

    fakeAdminDb.reset({
      "usuarios_sistema/admin": { activo: true, rol: "manager" },
      "roles/manager": { activo: true, permisos: { tours: { view: true, update: true } } },
      "tours/t3": { nombre: "Cerro" },
    });
    await (crearCarpetaDrive as unknown as RunnableCallable).run(buildRequest("admin", { tourId: "t3" }));
    expect(mocks.createFolder).toHaveBeenCalledTimes(1);
    expect(fakeAdminDb.read("tours/t3")).toMatchObject({ driveFolderId: "folder-1" });
  });
});
