import { describe, expect, it } from "vitest";
import { isAuthUserNotFound, sanitizeHtmlText } from "./createSystemUser";

describe("createSystemUser helpers", () => {
  it("detects auth/user-not-found only", () => {
    expect(isAuthUserNotFound({ code: "auth/user-not-found" })).toBe(true);
    expect(isAuthUserNotFound({ code: "auth/insufficient-permission" })).toBe(false);
    expect(isAuthUserNotFound(null)).toBe(false);
  });

  it("escapes html in invitation payloads", () => {
    expect(sanitizeHtmlText(`<img src=x onerror="alert(1)">`)).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
  });
});
