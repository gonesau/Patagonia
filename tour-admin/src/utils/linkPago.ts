const DOMINIOS_WOMPI_PERMITIDOS: readonly string[] = ["wompi.sv"];

export const MENSAJE_LINK_WOMPI_INVALIDO = "El link debe ser HTTPS y de Wompi (wompi.sv).";

function hostCoincideConDominio(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
}

export function esLinkWompiValido(valor: string): boolean {
  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return DOMINIOS_WOMPI_PERMITIDOS.some((dominio) => hostCoincideConDominio(host, dominio));
}

export function esLinkWompiOpcionalValido(valor: string | undefined): boolean {
  return !valor?.trim() || esLinkWompiValido(valor);
}
