// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getDefaultRoleById, normalizePermissionMap } from "@/domain/roles";
import { RolePermissionMatrix } from "./RolePermissionMatrix";

describe("RolePermissionMatrix", () => {
  it("toggles view and forces view when enabling create", () => {
    const onChange = vi.fn();
    const initial = normalizePermissionMap(getDefaultRoleById("operador")!.permisos);

    render(<RolePermissionMatrix value={initial} onChange={onChange} />);

    const createTours = screen.getByRole("checkbox", { name: "Crear Tours" });
    fireEvent.click(createTours);

    expect(onChange).toHaveBeenCalled();
    const next = onChange.mock.calls[0][0];
    expect(next.tours.create).toBe(true);
    expect(next.tours.view).toBe(true);
  });
});
