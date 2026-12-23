import type { drive_v3 } from "googleapis";

export interface CreatedDriveFolder {
  id: string;
  url: string;
}

export interface DriveGateway {
  createFolder(name: string): Promise<CreatedDriveFolder>;
  grantPublicReadAccess(folderId: string): Promise<void>;
  deleteFolder(folderId: string): Promise<void>;
  revokePublicAccess(folderId: string): Promise<number>;
}

const FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const PERMISSIONS_PAGE_SIZE = 100;

function readStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const candidate = error as { code?: unknown; status?: unknown; response?: { status?: unknown } };
  const status = candidate.status ?? candidate.code ?? candidate.response?.status;
  return typeof status === "number" ? status : undefined;
}

export function isDriveNotFoundError(error: unknown): boolean {
  return readStatus(error) === 404;
}

async function listPublicPermissionIds(drive: drive_v3.Drive, folderId: string): Promise<string[]> {
  const permissionIds: string[] = [];
  let pageToken: string | undefined;
  do {
    const response = await drive.permissions.list({
      fileId: folderId,
      fields: "nextPageToken, permissions(id, type)",
      pageSize: PERMISSIONS_PAGE_SIZE,
      pageToken,
      supportsAllDrives: true,
    });
    for (const permission of response.data.permissions ?? []) {
      if (permission.type === "anyone" && permission.id) {
        permissionIds.push(permission.id);
      }
    }
    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);
  return permissionIds;
}

async function deletePermissionIfPresent(drive: drive_v3.Drive, folderId: string, permissionId: string): Promise<boolean> {
  try {
    await drive.permissions.delete({ fileId: folderId, permissionId, supportsAllDrives: true });
    return true;
  } catch (error) {
    if (isDriveNotFoundError(error)) {
      return false;
    }
    throw error;
  }
}

async function revokePublicPermissions(drive: drive_v3.Drive, folderId: string): Promise<number> {
  let publicPermissionIds: string[];
  try {
    publicPermissionIds = await listPublicPermissionIds(drive, folderId);
  } catch (error) {
    if (isDriveNotFoundError(error)) {
      return 0;
    }
    throw error;
  }
  let revokedCount = 0;
  for (const permissionId of publicPermissionIds) {
    if (await deletePermissionIfPresent(drive, folderId, permissionId)) {
      revokedCount += 1;
    }
  }
  return revokedCount;
}

export interface DriveGatewayOptions {
  parentFolderId?: string;
}

export function createDriveGateway(drive: drive_v3.Drive, options: DriveGatewayOptions = {}): DriveGateway {
  const parentFolderId = options.parentFolderId?.trim();
  return {
    async createFolder(name) {
      const created = await drive.files.create({
        requestBody: {
          name,
          mimeType: FOLDER_MIME_TYPE,
          ...(parentFolderId ? { parents: [parentFolderId] } : {}),
        },
        fields: "id, webViewLink",
        supportsAllDrives: true,
      });
      const id = created.data.id;
      if (!id) {
        throw new Error("Drive returned no folder id");
      }
      return { id, url: created.data.webViewLink ?? `https://drive.google.com/drive/folders/${id}` };
    },
    async grantPublicReadAccess(folderId) {
      await drive.permissions.create({
        fileId: folderId,
        requestBody: { role: "reader", type: "anyone" },
        supportsAllDrives: true,
      });
    },
    async deleteFolder(folderId) {
      await drive.files.delete({ fileId: folderId, supportsAllDrives: true });
    },
    revokePublicAccess: (folderId) => revokePublicPermissions(drive, folderId),
  };
}
