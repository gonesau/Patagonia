import { describe, expect, it, vi } from "vitest";
import type { drive_v3 } from "googleapis";
import { createDriveGateway } from "./driveGateway";

function notFoundError(): Error & { code: number } {
  return Object.assign(new Error("not found"), { code: 404 });
}

function buildDrive() {
  return {
    files: { create: vi.fn(), delete: vi.fn(async () => undefined) },
    permissions: { create: vi.fn(async () => undefined), list: vi.fn(), delete: vi.fn(async () => undefined) },
  };
}

function asDrive(drive: ReturnType<typeof buildDrive>): drive_v3.Drive {
  return drive as unknown as drive_v3.Drive;
}

describe("createDriveGateway", () => {
  it("creates a folder and falls back to a constructed url", async () => {
    const drive = buildDrive();
    drive.files.create.mockResolvedValue({ data: { id: "abc" } });

    const folder = await createDriveGateway(asDrive(drive)).createFolder("Tour");

    expect(folder).toEqual({ id: "abc", url: "https://drive.google.com/drive/folders/abc" });
  });

  it("fails when Drive returns no folder id", async () => {
    const drive = buildDrive();
    drive.files.create.mockResolvedValue({ data: {} });

    await expect(createDriveGateway(asDrive(drive)).createFolder("Tour")).rejects.toThrow("no folder id");
  });

  it("deletes only anyone permissions across pages", async () => {
    const drive = buildDrive();
    drive.permissions.list
      .mockResolvedValueOnce({
        data: { permissions: [{ id: "p-owner", type: "user" }, { id: "p-public", type: "anyone" }], nextPageToken: "next" },
      })
      .mockResolvedValueOnce({ data: { permissions: [{ id: "p-public-2", type: "anyone" }] } });

    const removed = await createDriveGateway(asDrive(drive)).revokePublicAccess("folder-1");

    expect(removed).toBe(2);
    expect(drive.permissions.delete).toHaveBeenCalledTimes(2);
    expect(drive.permissions.delete).toHaveBeenCalledWith({
      fileId: "folder-1",
      permissionId: "p-public",
      supportsAllDrives: true,
    });
    expect(drive.permissions.delete).toHaveBeenCalledWith({
      fileId: "folder-1",
      permissionId: "p-public-2",
      supportsAllDrives: true,
    });
  });

  it("is idempotent when the permission or the folder no longer exists", async () => {
    const drive = buildDrive();
    drive.permissions.list.mockResolvedValueOnce({ data: { permissions: [{ id: "p-public", type: "anyone" }] } });
    drive.permissions.delete.mockRejectedValueOnce(notFoundError());
    const gateway = createDriveGateway(asDrive(drive));

    await expect(gateway.revokePublicAccess("folder-1")).resolves.toBe(0);

    drive.permissions.list.mockRejectedValueOnce(notFoundError());
    await expect(gateway.revokePublicAccess("folder-1")).resolves.toBe(0);
  });

  it("propagates unexpected Drive errors", async () => {
    const drive = buildDrive();
    drive.permissions.list.mockRejectedValueOnce(Object.assign(new Error("forbidden"), { code: 403 }));

    await expect(createDriveGateway(asDrive(drive)).revokePublicAccess("folder-1")).rejects.toThrow("forbidden");
  });
});
