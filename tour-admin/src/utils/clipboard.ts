function copiarConExecCommand(texto: string): boolean {
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.setAttribute("readonly", "");
  campo.style.position = "fixed";
  campo.style.opacity = "0";
  document.body.appendChild(campo);
  campo.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(campo);
  }
}

/** Devuelve `true` si el texto quedó en el portapapeles; `false` si el navegador lo impidió. */
export async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      // Contexto no seguro o permiso denegado: se intenta el respaldo.
    }
  }
  return typeof document !== "undefined" && copiarConExecCommand(texto);
}
