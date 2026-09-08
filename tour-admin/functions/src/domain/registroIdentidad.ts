export const REGISTRO_LINK_VIGENCIA_MS = 7 * 24 * 60 * 60 * 1000;
export const REGISTRO_RATE_LIMIT = 8;

export type IdentificadorTipo = "dui" | "email" | "telefono";
export type TokenEstadoAlmacenado = "pendiente" | "usado" | "revocado";
export type TokenEstadoEfectivo = "valido" | "usado" | "revocado" | "expirado";
export type DecisionRegistro = "enlazar" | "crear";

export interface IdentificadorParseado {
  tipo: IdentificadorTipo;
  valor: string;
}

export interface CandidatoIdentidad {
  id: string;
  nombre: string;
  apellido: string;
  activo: boolean;
  eliminadoDefinitivamente: boolean;
  email?: string;
  telefono?: string;
  dui?: string;
  fechaNacimientoPresente: boolean;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaTel?: string;
  restriccionesMedicas?: string;
}

export type ResultadoResolucion =
  | { resultado: "invalido" }
  | { resultado: "ninguno"; identificador: IdentificadorParseado }
  | { resultado: "unico"; previewNombre: string; camposFaltantes: string[] }
  | { resultado: "ambiguo" };

export type CodigoRegistro =
  | "TOKEN_USADO"
  | "TOKEN_REVOCADO"
  | "TOKEN_EXPIRADO"
  | "TOKEN_INVALIDO"
  | "SIN_CUPO"
  | "YA_INSCRITO"
  | "IDENTIFICADOR_INVALIDO"
  | "REQUIERE_CONFIRMACION"
  | "AMBIGUO"
  | "DUI_EN_USO"
  | "EMAIL_EN_USO"
  | "DATOS_INVALIDOS"
  | "TOUR_NO_DISPONIBLE";

export interface DatosAltaPublica {
  nombre: string;
  apellido: string;
  email?: string;
  telefono?: string;
  telefonoWhatsapp?: string;
  dui?: string;
  genero?: string;
  fechaNacimiento?: string;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaRelacion?: string;
  contactoEmergenciaTel?: string;
  restriccionesMedicas?: string;
}

export type PlanCompletar =
  | { tipo: "error"; codigo: CodigoRegistro; mensaje: string; consumirToken: false }
  | { tipo: "requiere_confirmacion"; previewNombre: string; consumirToken: false }
  | {
      tipo: "inscribir_existente";
      vagoId: string;
      parches: Record<string, string>;
      consumirToken: true;
    }
  | { tipo: "crear_e_inscribir"; datos: DatosAltaPublica; consumirToken: true };

function soloDigitos(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizarEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizarTelefonoRegistro(value: string): string | null {
  const digits = soloDigitos(value);
  if (digits.length === 11 && digits.startsWith("503")) {
    return digits.slice(3);
  }
  if (digits.length === 8) {
    return digits;
  }
  return null;
}

export function normalizarDuiRegistro(value: string): string | null {
  const digits = soloDigitos(value);
  if (digits.length !== 9) {
    return null;
  }
  return digits;
}

export function parsearIdentificador(raw: string): IdentificadorParseado | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.includes("@")) {
    const email = normalizarEmail(trimmed);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return null;
    }
    return { tipo: "email", valor: email };
  }
  const digits = soloDigitos(trimmed);
  if (digits.length === 9) {
    return { tipo: "dui", valor: digits };
  }
  const telefono = normalizarTelefonoRegistro(trimmed);
  if (telefono) {
    return { tipo: "telefono", valor: telefono };
  }
  return null;
}

export function camposConsultaIdentidad(tipo: IdentificadorTipo): string[] {
  if (tipo === "email") {
    return ["email", "emailNormalizado"];
  }
  if (tipo === "telefono") {
    return ["telefono", "telefonoNormalizado", "telefonoWhatsapp", "telefonoWhatsappNormalizado"];
  }
  return ["dui", "duiNormalizado"];
}

export function enmascararNombre(nombre: string, apellido: string): string {
  const primerNombre = nombre.trim().split(/\s+/)[0] ?? "";
  const inicial = apellido.trim().charAt(0).toUpperCase();
  if (!primerNombre) {
    return "Viajero registrado";
  }
  return inicial ? `${primerNombre} ${inicial}.` : primerNombre;
}

export function camposFaltantesDe(candidato: CandidatoIdentidad): string[] {
  const faltantes: string[] = [];
  if (!candidato.email?.trim()) {
    faltantes.push("email");
  }
  if (!candidato.telefono?.trim()) {
    faltantes.push("telefono");
  }
  if (!candidato.dui?.trim()) {
    faltantes.push("dui");
  }
  if (!candidato.fechaNacimientoPresente) {
    faltantes.push("fechaNacimiento");
  }
  if (!candidato.contactoEmergenciaNombre?.trim()) {
    faltantes.push("contactoEmergenciaNombre");
  }
  if (!candidato.contactoEmergenciaTel?.trim()) {
    faltantes.push("contactoEmergenciaTel");
  }
  if (!candidato.restriccionesMedicas?.trim()) {
    faltantes.push("restriccionesMedicas");
  }
  return faltantes;
}

export function esCandidatoActivo(candidato: CandidatoIdentidad): boolean {
  return candidato.activo && !candidato.eliminadoDefinitivamente;
}

export function resolverIdentidad(
  identificador: IdentificadorParseado | null,
  candidatos: CandidatoIdentidad[],
): ResultadoResolucion {
  if (!identificador) {
    return { resultado: "invalido" };
  }
  const activos = candidatos.filter(esCandidatoActivo);
  const unicos = new Map(activos.map((item) => [item.id, item]));
  if (unicos.size === 0) {
    return { resultado: "ninguno", identificador };
  }
  if (unicos.size > 1) {
    return { resultado: "ambiguo" };
  }
  const unico = Array.from(unicos.values())[0];
  return {
    resultado: "unico",
    previewNombre: enmascararNombre(unico.nombre, unico.apellido),
    camposFaltantes: camposFaltantesDe(unico),
  };
}

export function calcularExpiracionLink(creadoEn: Date, fechaInicioTour: Date): Date {
  const porVigencia = new Date(creadoEn.getTime() + REGISTRO_LINK_VIGENCIA_MS);
  return fechaInicioTour.getTime() < porVigencia.getTime() ? fechaInicioTour : porVigencia;
}

export function evaluarToken(input: {
  estado: TokenEstadoAlmacenado;
  expiraEn: Date;
  ahora: Date;
}): TokenEstadoEfectivo {
  if (input.estado === "usado") {
    return "usado";
  }
  if (input.estado === "revocado") {
    return "revocado";
  }
  if (input.expiraEn.getTime() <= input.ahora.getTime()) {
    return "expirado";
  }
  return "valido";
}

export function mensajeTokenInvalido(estado: Exclude<TokenEstadoEfectivo, "valido">): string {
  if (estado === "usado") {
    return "Este enlace ya fue usado.";
  }
  if (estado === "revocado") {
    return "Este enlace ya no está disponible.";
  }
  return "Este enlace expiró. Pedile al administrador uno nuevo.";
}

export function codigoTokenInvalido(estado: Exclude<TokenEstadoEfectivo, "valido">): CodigoRegistro {
  if (estado === "usado") {
    return "TOKEN_USADO";
  }
  if (estado === "revocado") {
    return "TOKEN_REVOCADO";
  }
  return "TOKEN_EXPIRADO";
}

export function puedeCompletarPorCupo(inscritosActivos: number, cupoMaximo: number): boolean {
  return inscritosActivos < cupoMaximo;
}

export function yaInscritoEnTour(vagoId: string, inscripciones: Array<{ vagoId: string; estado: string }>): boolean {
  return inscripciones.some((item) => item.vagoId === vagoId && item.estado !== "cancelado");
}

export function permitirIntento(intentosEnVentana: number, limite = REGISTRO_RATE_LIMIT): boolean {
  return intentosEnVentana < limite;
}

export function parchesCamposVacios(
  candidato: CandidatoIdentidad,
  datos: Partial<DatosAltaPublica>,
): Record<string, string> {
  const parches: Record<string, string> = {};
  const email = datos.email?.trim() ? normalizarEmail(datos.email) : "";
  const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) : null;
  const dui = datos.dui?.trim() ? normalizarDuiRegistro(datos.dui) : null;
  const whatsapp = datos.telefonoWhatsapp?.trim() ? normalizarTelefonoRegistro(datos.telefonoWhatsapp) : null;

  if (!candidato.email?.trim() && email) {
    parches.email = email;
    parches.emailNormalizado = email;
  }
  if (!candidato.telefono?.trim() && telefono) {
    parches.telefono = telefono;
    parches.telefonoNormalizado = telefono;
  }
  if (!candidato.dui?.trim() && dui) {
    parches.dui = dui;
    parches.duiNormalizado = dui;
  }
  if (whatsapp) {
    parches.telefonoWhatsapp = whatsapp;
    parches.telefonoWhatsappNormalizado = whatsapp;
  }
  if (!candidato.contactoEmergenciaNombre?.trim() && datos.contactoEmergenciaNombre?.trim()) {
    parches.contactoEmergenciaNombre = datos.contactoEmergenciaNombre.trim();
  }
  if (!candidato.contactoEmergenciaTel?.trim() && datos.contactoEmergenciaTel?.trim()) {
    const tel = normalizarTelefonoRegistro(datos.contactoEmergenciaTel);
    if (tel) {
      parches.contactoEmergenciaTel = tel;
    }
  }
  if (!candidato.fechaNacimientoPresente && datos.fechaNacimiento?.trim()) {
    parches.fechaNacimiento = datos.fechaNacimiento.trim();
  }
  if (!candidato.restriccionesMedicas?.trim() && datos.restriccionesMedicas?.trim()) {
    parches.restriccionesMedicas = datos.restriccionesMedicas.trim();
  }
  if (datos.contactoEmergenciaRelacion?.trim()) {
    parches.contactoEmergenciaRelacion = datos.contactoEmergenciaRelacion.trim();
  }
  if (datos.genero?.trim()) {
    parches.genero = datos.genero.trim();
  }
  return parches;
}

export function validarAltaPublica(datos: DatosAltaPublica): string | null {
  if (!datos.nombre.trim() || !datos.apellido.trim()) {
    return "Nombre y apellido son obligatorios.";
  }
  const email = datos.email?.trim() ? normalizarEmail(datos.email) : "";
  const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) : null;
  if (!email && !telefono) {
    return "Indicá teléfono o email.";
  }
  if (datos.email?.trim() && !email) {
    return "Correo inválido.";
  }
  if (datos.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Correo inválido.";
  }
  if (datos.telefono?.trim() && !telefono) {
    return "Teléfono inválido.";
  }
  if (datos.dui?.trim() && !normalizarDuiRegistro(datos.dui)) {
    return "DUI inválido.";
  }
  if (datos.telefonoWhatsapp?.trim() && !normalizarTelefonoRegistro(datos.telefonoWhatsapp)) {
    return "WhatsApp inválido.";
  }
  if (datos.contactoEmergenciaTel?.trim() && !normalizarTelefonoRegistro(datos.contactoEmergenciaTel)) {
    return "Teléfono de emergencia inválido.";
  }
  return null;
}

function candidatoUnico(candidatos: CandidatoIdentidad[]): CandidatoIdentidad | null {
  const activos = candidatos.filter(esCandidatoActivo);
  const unicos = new Map(activos.map((item) => [item.id, item]));
  if (unicos.size !== 1) {
    return null;
  }
  return Array.from(unicos.values())[0];
}

export function planificarCompletarRegistro(input: {
  tokenEstado: TokenEstadoEfectivo;
  inscritosActivos: number;
  cupoMaximo: number;
  tourCancelado: boolean;
  identificador: IdentificadorParseado | null;
  candidatos: CandidatoIdentidad[];
  decision: DecisionRegistro;
  datos: DatosAltaPublica;
  inscripciones: Array<{ vagoId: string; estado: string }>;
}): PlanCompletar {
  if (input.tokenEstado !== "valido") {
    const estado = input.tokenEstado;
    return {
      tipo: "error",
      codigo: codigoTokenInvalido(estado),
      mensaje: mensajeTokenInvalido(estado),
      consumirToken: false,
    };
  }
  if (input.tourCancelado) {
    return {
      tipo: "error",
      codigo: "TOUR_NO_DISPONIBLE",
      mensaje: "Este tour ya no admite inscripciones.",
      consumirToken: false,
    };
  }
  if (!puedeCompletarPorCupo(input.inscritosActivos, input.cupoMaximo)) {
    return {
      tipo: "error",
      codigo: "SIN_CUPO",
      mensaje: "No hay cupos disponibles para este tour.",
      consumirToken: false,
    };
  }
  if (!input.identificador) {
    return {
      tipo: "error",
      codigo: "IDENTIFICADOR_INVALIDO",
      mensaje: "Ingresá un DUI, correo o WhatsApp válido.",
      consumirToken: false,
    };
  }

  const unico = candidatoUnico(input.candidatos);
  const activos = input.candidatos.filter(esCandidatoActivo);
  const ids = new Set(activos.map((item) => item.id));

  if (input.decision === "enlazar") {
    if (ids.size === 0) {
      return {
        tipo: "error",
        codigo: "DATOS_INVALIDOS",
        mensaje: "No encontramos un perfil para enlazar. Completá el formulario.",
        consumirToken: false,
      };
    }
    if (!unico) {
      return {
        tipo: "error",
        codigo: "AMBIGUO",
        mensaje: "No pudimos identificarte con seguridad. Contactá a administración.",
        consumirToken: false,
      };
    }
    if (yaInscritoEnTour(unico.id, input.inscripciones)) {
      return {
        tipo: "error",
        codigo: "YA_INSCRITO",
        mensaje: "Ya estás inscrito en este tour.",
        consumirToken: false,
      };
    }
    return {
      tipo: "inscribir_existente",
      vagoId: unico.id,
      parches: parchesCamposVacios(unico, input.datos),
      consumirToken: true,
    };
  }

  const errorDatos = validarAltaPublica(input.datos);
  if (errorDatos) {
    return {
      tipo: "error",
      codigo: "DATOS_INVALIDOS",
      mensaje: errorDatos,
      consumirToken: false,
    };
  }

  const duiNuevo = input.datos.dui?.trim() ? normalizarDuiRegistro(input.datos.dui) : null;
  const emailNuevo = input.datos.email?.trim() ? normalizarEmail(input.datos.email) : "";
  const duiEnUso = activos.find((item) => duiNuevo && normalizarDuiRegistro(item.dui ?? "") === duiNuevo);
  if (duiEnUso) {
    return {
      tipo: "requiere_confirmacion",
      previewNombre: enmascararNombre(duiEnUso.nombre, duiEnUso.apellido),
      consumirToken: false,
    };
  }
  const emailEnUso = activos.find((item) => emailNuevo && normalizarEmail(item.email ?? "") === emailNuevo);
  if (emailEnUso && ids.size === 1) {
    return {
      tipo: "requiere_confirmacion",
      previewNombre: enmascararNombre(emailEnUso.nombre, emailEnUso.apellido),
      consumirToken: false,
    };
  }
  if (ids.size > 1) {
    return {
      tipo: "error",
      codigo: "AMBIGUO",
      mensaje: "Hay más de un perfil con esos datos. Contactá a administración.",
      consumirToken: false,
    };
  }
  if (unico && yaInscritoEnTour(unico.id, input.inscripciones) && input.identificador.tipo !== "telefono") {
    return {
      tipo: "requiere_confirmacion",
      previewNombre: enmascararNombre(unico.nombre, unico.apellido),
      consumirToken: false,
    };
  }

  return {
    tipo: "crear_e_inscribir",
    datos: input.datos,
    consumirToken: true,
  };
}

export function debeOmitirConfirmacionEmail(email: string | undefined | null, montoTotal: number): {
  omitir: boolean;
  incluirMonto: boolean;
} {
  const correo = typeof email === "string" ? email.trim() : "";
  return {
    omitir: correo.length === 0,
    incluirMonto: Number.isFinite(montoTotal) && montoTotal > 0,
  };
}

export function buildSearchPrefixes(data: {
  nombre: string;
  apellido: string;
  email?: string;
  telefono?: string;
}): string[] {
  const base = [data.nombre, data.apellido, data.email, data.telefono]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) =>
      value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim(),
    );
  const prefixes = new Set<string>();
  for (const item of base) {
    for (let index = 1; index <= item.length; index += 1) {
      prefixes.add(item.slice(0, index));
      if (prefixes.size >= 40) {
        return Array.from(prefixes);
      }
    }
  }
  return Array.from(prefixes);
}
