import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallableRequest } from "firebase-functions/v2/https";

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(async () => undefined),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("firebase-functions", () => ({ logger: mocks.logger }));
vi.mock("../shared/firebaseAdmin", async () => ({
  adminDb: (await import("../testing/fakeAdminDb")).fakeAdminDb,
}));
vi.mock("../shared/emailService", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("../shared/configEmailTemplates", () => ({
  getPlantillasEmailConfig: async () => ({ linkFotosCuerpoHtml: "" }),
}));
vi.mock("../shared/googleClients", () => ({ getDriveClient: () => ({}) }));

import { fakeAdminDb } from "../testing/fakeAdminDb";
import { enviarLinkFotos } from "../http/enviarLinkFotos";
import type { DriveGateway } from "./driveGateway";
import { RESERVATION_TIMEOUT_MS } from "./driveFolderRepository";
import { ensureTourDriveFolder } from "./ensureTourDriveFolder";
import { REVOCATION_BATCH_SIZE, revokeExpiredDriveFolders } from "./revokeExpiredDriveFolders";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-06-30T12:00:00.000Z");
const TOUR_END = new Date("2026-06-01T12:00:00.000Z");

interface GatewayMocks {
  createFolder: ReturnType<typeof vi.fn>;
  grantPublicReadAccess: ReturnType<typeof vi.fn>;
  deleteFolder: ReturnType<typeof vi.fn>;
  revokePublicAccess: ReturnType<typeof vi.fn>;
}

function createGatewayMocks(): GatewayMocks & DriveGateway {
  let folderCounter = 0;
  return {
    createFolder: vi.fn(async () => {
      folderCounter += 1;
      return { id: `folder-${folderCounter}`, url: `https://drive.example/folder-${folderCounter}` };
    }),
    grantPublicReadAccess: vi.fn(async () => undefined),
    deleteFolder: vi.fn(async () => undefined),
    revokePublicAccess: vi.fn(async () => 1),
  };
}

function seedTour(tourId: string, data: Record<string, unknown> = {}): void {
  fakeAdminDb.write(`tours/${tourId}`, { nombre: "Volcan", fechaFin: TOUR_END, ...data });
}

function readTour(tourId: string): Record<string, unknown> {
  return fakeAdminDb.read(`tours/${tourId}`) ?? {};
}

function readDriveRecord(tourId: string): Record<string, unknown> | null | undefined {
  return readTour(tourId).driveCarpeta as Record<string, unknown> | null | undefined;
}

function readyRecord(folderId: string, revocarDesde: Date): Record<string, unknown> {
  return {
    estado: "lista",
    creadoEn: TOUR_END,
    id: folderId,
    url: `https://drive.example/${folderId}`,
    revocarDesde,
  };
}

beforeEach(() => {
  fakeAdminDb.reset();
  vi.clearAllMocks();
  delete process.env.DRIVE_PUBLIC_RETENTION_DAYS;
});

describe("ensureTourDriveFolder", () => {
  it("creates one folder when two calls arrive concurrently", async () => {
    seedTour("t1");
    const gateway = createGatewayMocks();

    const results = await Promise.allSettled([
      ensureTourDriveFolder("t1", gateway, NOW),
      ensureTourDriveFolder("t1", gateway, NOW),
    ]);

    expect(gateway.createFolder).toHaveBeenCalledTimes(1);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({ code: "failed-precondition" });
  });

  it("returns the existing folder on later calls without touching Drive", async () => {
    seedTour("t1");
    const gateway = createGatewayMocks();

    const first = await ensureTourDriveFolder("t1", gateway, NOW);
    const second = await ensureTourDriveFolder("t1", gateway, NOW);

    expect(second).toEqual(first);
    expect(gateway.createFolder).toHaveBeenCalledTimes(1);
    expect(gateway.grantPublicReadAccess).toHaveBeenCalledTimes(1);
  });

  it("stores the folder, the legacy fields and the revoke date (tour end plus 30 days)", async () => {
    seedTour("t1");

    await ensureTourDriveFolder("t1", createGatewayMocks(), NOW);

    expect(readTour("t1")).toMatchObject({ driveFolderId: "folder-1", driveFolderUrl: "https://drive.example/folder-1" });
    expect(readDriveRecord("t1")).toMatchObject({
      estado: "lista",
      id: "folder-1",
      revocarDesde: new Date(TOUR_END.getTime() + 30 * DAY_MS),
    });
  });

  it("honors DRIVE_PUBLIC_RETENTION_DAYS and falls back to 30 when it is invalid", async () => {
    seedTour("t1");
    seedTour("t2");
    process.env.DRIVE_PUBLIC_RETENTION_DAYS = "10";
    await ensureTourDriveFolder("t1", createGatewayMocks(), NOW);
    process.env.DRIVE_PUBLIC_RETENTION_DAYS = "abc";
    await ensureTourDriveFolder("t2", createGatewayMocks(), NOW);

    expect(readDriveRecord("t1")).toMatchObject({ revocarDesde: new Date(TOUR_END.getTime() + 10 * DAY_MS) });
    expect(readDriveRecord("t2")).toMatchObject({ revocarDesde: new Date(TOUR_END.getTime() + 30 * DAY_MS) });
  });

  it("deletes the orphan folder and releases the reservation when granting access fails", async () => {
    seedTour("t1");
    const gateway = createGatewayMocks();
    gateway.grantPublicReadAccess.mockRejectedValueOnce(new Error("drive internal detail"));

    await expect(ensureTourDriveFolder("t1", gateway, NOW)).rejects.toMatchObject({
      code: "internal",
      message: "No fue posible crear la carpeta en Drive.",
    });

    expect(gateway.deleteFolder).toHaveBeenCalledWith("folder-1");
    expect(readDriveRecord("t1")).toBeNull();
    expect(readTour("t1").driveFolderId).toBeUndefined();

    const retry = await ensureTourDriveFolder("t1", gateway, NOW);
    expect(retry.folderId).toBe("folder-2");
  });

  it("releases the reservation without deleting anything when the folder was never created", async () => {
    seedTour("t1");
    const gateway = createGatewayMocks();
    gateway.createFolder.mockRejectedValueOnce(new Error("quota"));

    await expect(ensureTourDriveFolder("t1", gateway, NOW)).rejects.toMatchObject({ code: "internal" });

    expect(gateway.deleteFolder).not.toHaveBeenCalled();
    expect(readDriveRecord("t1")).toBeNull();
  });

  it("still releases the reservation and logs when the orphan cleanup also fails", async () => {
    seedTour("t1");
    const gateway = createGatewayMocks();
    gateway.grantPublicReadAccess.mockRejectedValueOnce(new Error("permission failure"));
    gateway.deleteFolder.mockRejectedValueOnce(new Error("delete failure"));

    await expect(ensureTourDriveFolder("t1", gateway, NOW)).rejects.toMatchObject({ code: "internal" });

    expect(readDriveRecord("t1")).toBeNull();
    expect(mocks.logger.error).toHaveBeenCalledWith(
      "ensureTourDriveFolder: orphan Drive folder could not be deleted",
      expect.objectContaining({ folderId: "folder-1" }),
    );
  });

  it("takes over a stale reservation but rejects a recent one", async () => {
    const staleStart = new Date(NOW.getTime() - RESERVATION_TIMEOUT_MS - 1000);
    seedTour("stale", { driveCarpeta: { estado: "creando", creadoEn: staleStart, reservaId: "old" } });
    seedTour("recent", { driveCarpeta: { estado: "creando", creadoEn: NOW, reservaId: "other" } });
    const gateway = createGatewayMocks();

    await expect(ensureTourDriveFolder("recent", gateway, NOW)).rejects.toMatchObject({ code: "failed-precondition" });
    await expect(ensureTourDriveFolder("stale", gateway, NOW)).resolves.toMatchObject({ folderId: "folder-1" });
    expect(gateway.createFolder).toHaveBeenCalledTimes(1);
  });

  it("returns legacy folders and refuses to recreate a revoked one", async () => {
    seedTour("legacy", { driveFolderId: "old", driveFolderUrl: "https://drive.example/old" });
    seedTour("revoked", { driveCarpeta: { ...readyRecord("gone", NOW), estado: "revocada" } });
    const gateway = createGatewayMocks();

    await expect(ensureTourDriveFolder("legacy", gateway, NOW)).resolves.toEqual({
      folderId: "old",
      url: "https://drive.example/old",
    });
    await expect(ensureTourDriveFolder("revoked", gateway, NOW)).rejects.toMatchObject({ code: "failed-precondition" });
    expect(gateway.createFolder).not.toHaveBeenCalled();
  });

  it("reports a missing tour", async () => {
    await expect(ensureTourDriveFolder("missing", createGatewayMocks(), NOW)).rejects.toMatchObject({ code: "not-found" });
  });
});

describe("revokeExpiredDriveFolders", () => {
  it("revokes expired folders and leaves current ones untouched", async () => {
    seedTour("expired", { driveCarpeta: readyRecord("f-expired", new Date(NOW.getTime() - DAY_MS)) });
    seedTour("due-now", { driveCarpeta: readyRecord("f-due", NOW) });
    seedTour("current", { driveCarpeta: readyRecord("f-current", new Date(NOW.getTime() + DAY_MS)) });
    seedTour("legacy", { driveFolderId: "old", driveFolderUrl: "https://drive.example/old" });
    const gateway = createGatewayMocks();

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 2, failed: 0, skipped: 0 });
    expect(gateway.revokePublicAccess).toHaveBeenCalledTimes(2);
    expect(gateway.revokePublicAccess).toHaveBeenCalledWith("f-expired");
    expect(gateway.revokePublicAccess).toHaveBeenCalledWith("f-due");
    expect(readDriveRecord("expired")).toMatchObject({ estado: "revocada", revocadaEn: NOW });
    expect(readDriveRecord("current")).toMatchObject({ estado: "lista" });
    expect(readDriveRecord("legacy")).toBeUndefined();
  });

  it("is idempotent across runs", async () => {
    seedTour("expired", { driveCarpeta: readyRecord("f-expired", new Date(NOW.getTime() - DAY_MS)) });
    const gateway = createGatewayMocks();

    await revokeExpiredDriveFolders(gateway, NOW);
    const secondRun = await revokeExpiredDriveFolders(gateway, NOW);

    expect(secondRun).toEqual({ revoked: 0, failed: 0, skipped: 0 });
    expect(gateway.revokePublicAccess).toHaveBeenCalledTimes(1);
  });

  it("keeps processing when one tour fails and leaves it ready for the next run", async () => {
    const overdue = new Date(NOW.getTime() - DAY_MS);
    seedTour("a", { driveCarpeta: readyRecord("f-a", overdue) });
    seedTour("b", { driveCarpeta: readyRecord("f-b", overdue) });
    seedTour("c", { driveCarpeta: readyRecord("f-c", overdue) });
    const gateway = createGatewayMocks();
    gateway.revokePublicAccess.mockImplementation(async (folderId: string) => {
      if (folderId === "f-b") {
        throw new Error("drive unavailable");
      }
      return 1;
    });

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 2, failed: 1, skipped: 0 });
    expect(readDriveRecord("a")).toMatchObject({ estado: "revocada" });
    expect(readDriveRecord("b")).toMatchObject({ estado: "lista" });
    expect(readDriveRecord("c")).toMatchObject({ estado: "revocada" });
    expect(mocks.logger.error).toHaveBeenCalledWith(
      "revocarDriveVencido: tour folder could not be revoked",
      expect.objectContaining({ tourId: "b" }),
    );
  });

  it("paginates beyond one batch even when a tour in the first page keeps failing", async () => {
    const overdue = new Date(NOW.getTime() - DAY_MS);
    const total = REVOCATION_BATCH_SIZE * 2 + 5;
    for (let index = 0; index < total; index += 1) {
      const tourId = `tour-${String(index).padStart(3, "0")}`;
      seedTour(tourId, { driveCarpeta: readyRecord(`f-${tourId}`, overdue) });
    }
    const gateway = createGatewayMocks();
    gateway.revokePublicAccess.mockImplementation(async (folderId: string) => {
      if (folderId === "f-tour-000") {
        throw new Error("drive unavailable");
      }
      return 1;
    });

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: total - 1, failed: 1, skipped: 0 });
  });

  it("skips ready records without a folder id", async () => {
    seedTour("broken", { driveCarpeta: { estado: "lista", creadoEn: TOUR_END, revocarDesde: TOUR_END } });
    const gateway = createGatewayMocks();

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 0, failed: 0, skipped: 1 });
    expect(gateway.revokePublicAccess).not.toHaveBeenCalled();
  });

  it.each([
    "folder/../other",
    "id with spaces",
    "id' or '1'='1",
    "id\nnewline",
    "validid\n",
    "https://drive.example/folder",
    "ñandú",
    "a.b",
  ])("skips a ready record whose folder id %j is not a plain Drive id", async (folderId) => {
    seedTour("tampered", { driveCarpeta: readyRecord(folderId, TOUR_END) });
    const gateway = createGatewayMocks();

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 0, failed: 0, skipped: 1 });
    expect(gateway.revokePublicAccess).not.toHaveBeenCalled();
    expect(readDriveRecord("tampered")).toMatchObject({ estado: "lista" });
  });

  it.each([42, null, "", { nested: "id" }])("skips a ready record whose folder id is %j", async (folderId) => {
    seedTour("tampered", { driveCarpeta: { ...readyRecord("placeholder", TOUR_END), id: folderId } });
    const gateway = createGatewayMocks();

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 0, failed: 0, skipped: 1 });
    expect(gateway.revokePublicAccess).not.toHaveBeenCalled();
  });

  it("accepts the characters of real Drive ids", async () => {
    seedTour("real", { driveCarpeta: readyRecord("1aB-cD_eF2gH3iJ4kL5mN6oP7qR8sT9uV", TOUR_END) });
    const gateway = createGatewayMocks();

    const summary = await revokeExpiredDriveFolders(gateway, NOW);

    expect(summary).toEqual({ revoked: 1, failed: 0, skipped: 0 });
  });
});

describe("enviarLinkFotos with Drive folder state", () => {
  interface RunnableCallable {
    run: (request: CallableRequest) => Promise<unknown>;
  }

  const adminRequest = { auth: { uid: "admin", token: {} }, data: { tourId: "t1" } } as unknown as CallableRequest;

  beforeEach(() => {
    fakeAdminDb.write("usuarios_sistema/admin", { activo: true, rol: "manager" });
    fakeAdminDb.write("roles/manager", { activo: true, permisos: { tours: { view: true, update: true } } });
    fakeAdminDb.write("tours/t1/inscripciones/i1", { estado: "confirmado", vagoEmail: "a@example.com" });
  });

  it("sends the folder url while the public access is active", async () => {
    seedTour("t1", { driveCarpeta: readyRecord("f1", NOW) });

    await (enviarLinkFotos as unknown as RunnableCallable).run(adminRequest);

    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ htmlBody: expect.stringContaining("https://drive.example/f1") }),
    );
  });

  it("rejects with a generic error once the folder was revoked", async () => {
    seedTour("t1", { driveCarpeta: { ...readyRecord("f1", NOW), estado: "revocada" } });

    await expect(
      (enviarLinkFotos as unknown as RunnableCallable).run(adminRequest),
    ).rejects.toMatchObject({
      code: "failed-precondition",
      message: "El enlace de fotos de Drive ya no está disponible.",
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("keeps working for legacy tours that only have driveFolderUrl", async () => {
    seedTour("t1", { driveFolderId: "old", driveFolderUrl: "https://drive.example/old" });

    await (enviarLinkFotos as unknown as RunnableCallable).run(adminRequest);

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("rejects tours without a folder", async () => {
    seedTour("t1");

    await expect(
      (enviarLinkFotos as unknown as RunnableCallable).run(adminRequest),
    ).rejects.toMatchObject({ code: "failed-precondition" });
  });
});
