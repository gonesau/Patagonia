export const SITE_NAME = "SoyVago";
export const DEFAULT_DESCRIPTION =
  "SoyVago Patagonia: inscripción a tours de aventura y gestión de viajes, vagos, guías y pagos.";

export interface DocumentMeta {
  title: string;
  description?: string;
  shouldIndex?: boolean;
}

export function buildDocumentTitle(title: string): string {
  return title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} · Patagonia`;
}

function upsertMeta(attribute: "name" | "property", key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

function upsertCanonical(href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement("link");
    element.rel = "canonical";
    document.head.appendChild(element);
  }
  element.href = href;
}

export function applyDocumentMeta({ title, description = DEFAULT_DESCRIPTION, shouldIndex = true }: DocumentMeta, url: URL): void {
  const fullTitle = buildDocumentTitle(title);
  const canonicalUrl = `${url.origin}${url.pathname}`;

  document.title = fullTitle;
  upsertMeta("name", "description", description);
  upsertMeta("name", "robots", shouldIndex ? "index, follow" : "noindex, nofollow");
  upsertMeta("property", "og:title", fullTitle);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:url", canonicalUrl);
  upsertMeta("name", "twitter:title", fullTitle);
  upsertMeta("name", "twitter:description", description);
  upsertCanonical(canonicalUrl);
}
