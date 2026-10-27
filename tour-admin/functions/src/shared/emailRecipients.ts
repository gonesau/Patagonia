export function emailDeInscripcion(data: Record<string, unknown> | undefined): string | null {
  const email = typeof data?.vagoEmail === "string" ? data.vagoEmail.trim() : "";
  return email.length > 0 ? email : null;
}

export function emailsDeInscripciones(inscripciones: Array<Record<string, unknown> | undefined>): string[] {
  return inscripciones.map(emailDeInscripcion).filter((email): email is string => email !== null);
}
