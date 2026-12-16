// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_DESCRIPTION, applyDocumentMeta, buildDocumentTitle } from "./documentMeta";

function metaContent(selector: string): string | null {
  return document.head.querySelector<HTMLMetaElement>(selector)?.content ?? null;
}

describe("documentMeta", () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="description" content="anterior" />';
    document.title = "";
  });

  it("arma el título con el nombre del sitio", () => {
    expect(buildDocumentTitle("Tours")).toBe("Tours · SoyVago");
    expect(buildDocumentTitle("")).toBe("SoyVago · Patagonia");
  });

  it("actualiza título, descripción, Open Graph y canonical sin query string", () => {
    applyDocumentMeta({ title: "Vagos", description: "Listado de vagos" }, new URL("https://soyvago.web.app/vagos?page=2"));

    expect(document.title).toBe("Vagos · SoyVago");
    expect(metaContent('meta[name="description"]')).toBe("Listado de vagos");
    expect(metaContent('meta[property="og:title"]')).toBe("Vagos · SoyVago");
    expect(metaContent('meta[property="og:url"]')).toBe("https://soyvago.web.app/vagos");
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe("https://soyvago.web.app/vagos");
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
  });

  it("usa la descripción por defecto y marca noindex cuando se pide", () => {
    applyDocumentMeta({ title: "Página no encontrada", shouldIndex: false }, new URL("https://soyvago.web.app/xyz"));

    expect(metaContent('meta[name="description"]')).toBe(DEFAULT_DESCRIPTION);
    expect(metaContent('meta[name="robots"]')).toBe("noindex, nofollow");
  });
});
