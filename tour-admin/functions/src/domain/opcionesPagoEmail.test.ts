import { describe, expect, it } from "vitest";
import { sanitizeHtmlText } from "../shared/htmlEscape";
import { construirBloquePagoHtml } from "./opcionesPagoEmail";

describe("construirBloquePagoHtml", () => {
  it("escapa el contenido configurable por administración", () => {
    const html = construirBloquePagoHtml({
      montoTotal: 10,
      conceptoSugerido: "Tour - tu nombre completo",
      cuentas: [{ banco: "<b>Banco</b>", titular: "Ana", tipoCuenta: "ahorro", numeroCuenta: "123456" }],
      instruccionesEfectivo: "<script>x</script>",
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>Banco</b>");
    expect(html).toContain("123456");
  });

  it("incluye el botón de Wompi solo si hay link", () => {
    const base = { montoTotal: 10, conceptoSugerido: "T", cuentas: [] };
    expect(construirBloquePagoHtml({ ...base, linkPagoWompi: "https://checkout.wompi.sv/l/x" })).toContain("Wompi");
    expect(construirBloquePagoHtml(base)).toContain("te contactará");
  });

  it("escapa comillas y ampersands", () => {
    expect(sanitizeHtmlText(`a&b"c`)).toBe("a&amp;b&quot;c");
  });
});
