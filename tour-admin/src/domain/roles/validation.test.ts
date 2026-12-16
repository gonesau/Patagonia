import { describe, expect, it } from "vitest";
import { getDefaultRoleById } from "./defaults";
import {
  assertRoleCanBeDeleted,
  RoleValidationError,
  slugifyRoleId,
  validateRoleInput,
} from "./validation";

describe("role validation", () => {
  it("slugifies role names", () => {
    expect(slugifyRoleId(" Coordinador Operativo ")).toBe("coordinador-operativo");
  });

  it("requires view when create is enabled", () => {
    expect(() =>
      validateRoleInput({
        nombre: "Editor",
        descripcion: "test",
        restringeToursAsignados: false,
        verFinanzas: false,
        permisos: {
          ...getDefaultRoleById("operador")!.permisos,
          tours: { create: true },
        },
      }),
    ).toThrow(RoleValidationError);
  });

  it("blocks removing roles access from system admin", () => {
    const admin = getDefaultRoleById("admin")!;
    expect(() =>
      validateRoleInput(
        {
          id: "admin",
          nombre: admin.nombre,
          descripcion: admin.descripcion,
          restringeToursAsignados: false,
          verFinanzas: true,
          permisos: {
            ...admin.permisos,
            roles: { view: true },
          },
        },
        admin,
      ),
    ).toThrow(/roles/);
  });

  it("blocks deleting system roles and assigned roles", () => {
    const admin = getDefaultRoleById("admin")!;
    expect(() => assertRoleCanBeDeleted(admin, 0)).toThrow(/sistema/);
    const custom = {
      ...getDefaultRoleById("operador")!,
      id: "custom",
      esSistema: false,
    };
    expect(() => assertRoleCanBeDeleted(custom, 2)).toThrow(/usuario/);
  });
});
