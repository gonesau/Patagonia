import { describe, expect, it } from "vitest";
import { can, canCreate, canViewFinancial, isResourceReadOnly } from "./can";
import { getDefaultRoleById } from "./defaults";

describe("role can helpers", () => {
  it("admin can manage roles and usuarios", () => {
    const admin = getDefaultRoleById("admin");
    expect(can(admin, "view", "roles")).toBe(true);
    expect(canCreate(admin, "usuarios")).toBe(true);
    expect(canViewFinancial(admin)).toBe(true);
  });

  it("operador is read-only on tours", () => {
    const operador = getDefaultRoleById("operador");
    expect(can(operador, "view", "tours")).toBe(true);
    expect(can(operador, "create", "tours")).toBe(false);
    expect(isResourceReadOnly(operador, "tours")).toBe(true);
    expect(canViewFinancial(operador)).toBe(false);
  });

  it("inactive or missing role denies everything", () => {
    const guia = getDefaultRoleById("guia");
    expect(can({ ...guia!, activo: false }, "view", "vagos")).toBe(false);
    expect(can(null, "view", "dashboard")).toBe(false);
  });
});
