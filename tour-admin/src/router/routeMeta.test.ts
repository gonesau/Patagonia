import { describe, expect, it } from "vitest";
import { getPanelRouteMeta } from "./routeMeta";

describe("getPanelRouteMeta", () => {
  it("devuelve título y descripción de cada sección del panel", () => {
    expect(getPanelRouteMeta("/tours")).toMatchObject({ title: "Tours", shouldIndex: false });
    expect(getPanelRouteMeta("/vagos").description).toMatch(/viajeros/);
  });

  it("usa un título genérico para rutas del panel sin entrada propia", () => {
    expect(getPanelRouteMeta("/")).toEqual({ title: "Panel", shouldIndex: false });
  });
});
