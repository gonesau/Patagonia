import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({
  updateUser: vi.fn(),
  revokeRefreshTokens: vi.fn(),
  setCustomUserClaims: vi.fn(),
}));

const loggerMock = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));

vi.mock("firebase-functions", () => ({ logger: loggerMock }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => authMock }));

import { clearCustomClaims, revokeUserSessions, setAuthUserDisabled } from "./userSessions";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("userSessions", () => {
  it("ignores auth/user-not-found", async () => {
    authMock.revokeRefreshTokens.mockRejectedValueOnce({ code: "auth/user-not-found" });
    await expect(revokeUserSessions("u1")).resolves.toBeUndefined();
    expect(loggerMock.error).not.toHaveBeenCalled();
  });

  it("logs and rethrows any other error so the trigger fails visibly", async () => {
    const failure = { code: "auth/internal-error" };
    authMock.updateUser.mockRejectedValueOnce(failure);
    await expect(setAuthUserDisabled("u1", true)).rejects.toBe(failure);
    expect(loggerMock.error).toHaveBeenCalledTimes(1);
  });

  it("rethrows errors without a code", async () => {
    const failure = new Error("network down");
    authMock.setCustomUserClaims.mockRejectedValueOnce(failure);
    await expect(clearCustomClaims("u1")).rejects.toBe(failure);
  });

  it("resolves when the operation succeeds", async () => {
    authMock.revokeRefreshTokens.mockResolvedValueOnce(undefined);
    await expect(revokeUserSessions("u1")).resolves.toBeUndefined();
    expect(authMock.revokeRefreshTokens).toHaveBeenCalledWith("u1");
  });
});
