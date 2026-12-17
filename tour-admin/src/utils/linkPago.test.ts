import { describe, expect, it } from "vitest";
import { esLinkWompiOpcionalValido, esLinkWompiValido } from "./linkPago";

describe("linkPago", () => {
  it("acepta HTTPS en wompi.sv y subdominios", () => {
    expect(esLinkWompiValido("https://checkout.wompi.sv/l/abc")).toBe(true);
    expect(esLinkWompiValido(" https://wompi.sv/x ")).toBe(true);
  });

  it("rechaza http, dominios engañosos y texto libre", () => {
    expect(esLinkWompiValido("http://checkout.wompi.sv/l/abc")).toBe(false);
    expect(esLinkWompiValido("https://wompi.sv.evil.com/l/abc")).toBe(false);
    expect(esLinkWompiValido("https://wompi.sv@evil.com")).toBe(false);
    expect(esLinkWompiValido("pagá acá")).toBe(false);
  });

  it("el campo opcional vacío es válido", () => {
    expect(esLinkWompiOpcionalValido("")).toBe(true);
    expect(esLinkWompiOpcionalValido(undefined)).toBe(true);
    expect(esLinkWompiOpcionalValido("https://evil.com")).toBe(false);
  });
});
