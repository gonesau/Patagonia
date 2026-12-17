export const REGISTRO_LINK_VIGENCIA_MS = 7 * 24 * 60 * 60 * 1000;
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
  telefonoWhatsapp?: string;
  dui?: string;
  genero?: string;
  fechaNacimientoPresente: boolean;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaRelacion?: string;
  contactoEmergenciaTel?: string;
  restriccionesMedicas?: string;
}

export interface CredencialesEnlace {
  dui: string;
  email: string;
}

export interface TourParaRegistro {
  cancelado: boolean;
  eliminado: boolean;
  fechaInicio: Date;
}

export type ResultadoResolucion =
  | { resultado: "ninguno" }
  | { resultado: "unico"; camposFaltantes: string[] };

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
  | "DATOS_INVALIDOS"
  | "VINCULACION_FALLIDA"
  | "TOUR_NO_DISPONIBLE";

export const MENSAJE_VINCULACION_FALLIDA =
  "No pudimos verificar tus datos. Revisá tu DUI y tu correo, o contactá a administración.";
export const MENSAJE_TOUR_NO_DISPONIBLE = "Este tour ya no admite inscripciones.";
export const MENSAJE_PERFIL_EXISTENTE =
  "Ya existe un perfil con esos datos. Para continuar, ingresá tu DUI y tu correo registrados.";

const LONGITUD_MAXIMA_EMAIL = 254;
const LONGITUD_MAXIMA_IDENTIFICADOR = 254;
const ANIO_MINIMO_NACIMIENTO = 1900;

interface LimiteTexto {
  campo: keyof DatosAltaPublica;
  etiqueta: string;
  maximo: number;
  permiteSaltos: boolean;
}

const LIMITES_TEXTO: readonly LimiteTexto[] = [
  { campo: "nombre", etiqueta: "El nombre", maximo: 80, permiteSaltos: false },
  { campo: "apellido", etiqueta: "El apellido", maximo: 80, permiteSaltos: false },
  { campo: "genero", etiqueta: "El género", maximo: 30, permiteSaltos: false },
  { campo: "contactoEmergenciaNombre", etiqueta: "El contacto de emergencia", maximo: 100, permiteSaltos: false },
  { campo: "contactoEmergenciaRelacion", etiqueta: "La relación de emergencia", maximo: 50, permiteSaltos: false },
  { campo: "restriccionesMedicas", etiqueta: "Las restricciones médicas", maximo: 1000, permiteSaltos: true },
];

const CAMPO_BASE_DE_PARCHE: Readonly<Record<string, string>> = {
  emailNormalizado: "email",
  telefonoNormalizado: "telefono",
  telefonoWhatsappNormalizado: "telefonoWhatsapp",
  duiNormalizado: "dui",
};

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
  | { tipo: "requiere_confirmacion"; consumirToken: false }
  | {
      tipo: "inscribir_existente";
      vagoId: string;
      credenciales: CredencialesEnlace;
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

// Perfiles antiguos pudieron guardar el DUI con guion (01234567-8); la unicidad debe cubrir ambas formas.
export function variantesDuiAlmacenado(duiNormalizado: string): string[] {
  if (duiNormalizado.length !== 9) {
    return [duiNormalizado];
  }
  return [duiNormalizado, `${duiNormalizado.slice(0, 8)}-${duiNormalizado.slice(8)}`];
}

export function esEmailRegistroValido(raw: string): boolean {
  if (/[\r\n]/.test(raw)) {
    return false;
  }
  const email = normalizarEmail(raw);
  return email.length <= LONGITUD_MAXIMA_EMAIL && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function parsearIdentificador(raw: string): IdentificadorParseado | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > LONGITUD_MAXIMA_IDENTIFICADOR) {
    return null;
  }
  if (trimmed.includes("@")) {
    return esEmailRegistroValido(raw) ? { tipo: "email", valor: normalizarEmail(trimmed) } : null;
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

export function camposFaltantesDe(candidato: CandidatoIdentidad): string[] {
  const faltantes: string[] = [];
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

export function extraerCredencialesEnlace(
  primero: IdentificadorParseado | null,
  segundo: IdentificadorParseado | null,
): CredencialesEnlace | null {
  const identificadores = [primero, segundo];
  const dui = identificadores.find((item) => item?.tipo === "dui");
  const email = identificadores.find((item) => item?.tipo === "email");
  if (!dui || !email) {
    return null;
  }
  return { dui: dui.valor, email: email.valor };
}

export function coincideCredenciales(candidato: CandidatoIdentidad, credenciales: CredencialesEnlace): boolean {
  const duiCandidato = normalizarDuiRegistro(candidato.dui ?? "");
  const emailCandidato = normalizarEmail(candidato.email ?? "");
  return duiCandidato === credenciales.dui && emailCandidato === credenciales.email;
}

export function buscarCoincidenciasEnlace(
  candidatos: CandidatoIdentidad[],
  credenciales: CredencialesEnlace,
): CandidatoIdentidad[] {
  const coincidentes = candidatos
    .filter(esCandidatoActivo)
    .filter((candidato) => coincideCredenciales(candidato, credenciales));
  return Array.from(new Map(coincidentes.map((item) => [item.id, item])).values());
}

export function resolverVinculacion(
  credenciales: CredencialesEnlace | null,
  candidatos: CandidatoIdentidad[],
): ResultadoResolucion {
  const coincidencias = credenciales ? buscarCoincidenciasEnlace(candidatos, credenciales) : [];
  if (coincidencias.length !== 1) {
    return { resultado: "ninguno" };
  }
  return {
    resultado: "unico",
    camposFaltantes: camposFaltantesDe(coincidencias[0]),
  };
}

export function enmascararDui(dui: string): string {
  const digitos = soloDigitos(dui);
  return digitos.length < 4 ? "***" : `${"*".repeat(digitos.length - 2)}${digitos.slice(-2)}`;
}

export function enmascararEmail(email: string): string {
  const indiceArroba = email.indexOf("@");
  if (indiceArroba < 1) {
    return "***";
  }
  return `${email.charAt(0)}***${email.slice(indiceArroba)}`;
}

export function tourAdmiteRegistro(tour: TourParaRegistro, ahora: Date): boolean {
  return !tour.cancelado && !tour.eliminado && tour.fechaInicio.getTime() > ahora.getTime();
}

export function tourVisibleParaInscrito(tour: Pick<TourParaRegistro, "cancelado" | "eliminado">): boolean {
  return !tour.cancelado && !tour.eliminado;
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

function estaVacio(value: string | undefined): boolean {
  return !value?.trim();
}

function parcheSiVacio(
  actual: string | undefined,
  nuevo: string | null | undefined,
  claves: string[],
): Record<string, string> {
  if (!estaVacio(actual) || !nuevo) {
    return {};
  }
  return Object.fromEntries(claves.map((clave) => [clave, nuevo]));
}

export function parchesCamposVacios(
  candidato: CandidatoIdentidad,
  datos: Partial<DatosAltaPublica>,
): Record<string, string> {
  const email = datos.email?.trim() ? normalizarEmail(datos.email) : "";
  const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) : null;
  const dui = datos.dui?.trim() ? normalizarDuiRegistro(datos.dui) : null;
  const whatsapp = datos.telefonoWhatsapp?.trim() ? normalizarTelefonoRegistro(datos.telefonoWhatsapp) : null;
  const telefonoEmergencia = datos.contactoEmergenciaTel?.trim()
    ? normalizarTelefonoRegistro(datos.contactoEmergenciaTel)
    : null;
  const fechaActual = candidato.fechaNacimientoPresente ? "presente" : undefined;

  return {
    ...parcheSiVacio(candidato.email, email, ["email", "emailNormalizado"]),
    ...parcheSiVacio(candidato.telefono, telefono, ["telefono", "telefonoNormalizado"]),
    ...parcheSiVacio(candidato.dui, dui, ["dui", "duiNormalizado"]),
    ...parcheSiVacio(candidato.telefonoWhatsapp, whatsapp, ["telefonoWhatsapp", "telefonoWhatsappNormalizado"]),
    ...parcheSiVacio(candidato.contactoEmergenciaNombre, datos.contactoEmergenciaNombre?.trim(), [
      "contactoEmergenciaNombre",
    ]),
    ...parcheSiVacio(candidato.contactoEmergenciaRelacion, datos.contactoEmergenciaRelacion?.trim(), [
      "contactoEmergenciaRelacion",
    ]),
    ...parcheSiVacio(candidato.contactoEmergenciaTel, telefonoEmergencia, ["contactoEmergenciaTel"]),
    ...parcheSiVacio(fechaActual, datos.fechaNacimiento?.trim(), ["fechaNacimiento"]),
    ...parcheSiVacio(candidato.restriccionesMedicas, datos.restriccionesMedicas?.trim(), ["restriccionesMedicas"]),
    ...parcheSiVacio(candidato.genero, datos.genero?.trim(), ["genero"]),
  };
}

export function filtrarParchesSobreVacios(
  documentoActual: Record<string, unknown>,
  parches: Record<string, string>,
): Record<string, string> {
  const entradasPermitidas = Object.entries(parches).filter(([clave]) => {
    const campoBase = CAMPO_BASE_DE_PARCHE[clave] ?? clave;
    const valorActual = documentoActual[campoBase];
    return valorActual === undefined || valorActual === null || (typeof valorActual === "string" && !valorActual.trim());
  });
  return Object.fromEntries(entradasPermitidas);
}

export function esFechaNacimientoValida(value: string, ahora: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const fecha = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== value) {
    return false;
  }
  return fecha.getUTCFullYear() >= ANIO_MINIMO_NACIMIENTO && fecha.getTime() <= ahora.getTime();
}

function validarTextosLimitados(datos: Partial<DatosAltaPublica>): string | null {
  for (const limite of LIMITES_TEXTO) {
    const valor = datos[limite.campo] ?? "";
    if (valor.trim().length > limite.maximo) {
      return `${limite.etiqueta} es demasiado largo.`;
    }
    if (!limite.permiteSaltos && /[\r\n]/.test(valor)) {
      return `${limite.etiqueta} contiene caracteres no permitidos.`;
    }
  }
  return null;
}

export function validarCamposOpcionales(datos: Partial<DatosAltaPublica>, ahora: Date): string | null {
  if (datos.email?.trim() && !esEmailRegistroValido(datos.email)) {
    return "Revisá el correo: debe tener el formato nombre@ejemplo.com.";
  }
  if (datos.dui?.trim() && !normalizarDuiRegistro(datos.dui)) {
    return "Revisá el DUI: son 9 dígitos, por ejemplo 01234567-8.";
  }
  if (datos.telefono?.trim() && !normalizarTelefonoRegistro(datos.telefono)) {
    return "Revisá el teléfono: escribí 8 dígitos, por ejemplo 7012-3456.";
  }
  if (datos.telefonoWhatsapp?.trim() && !normalizarTelefonoRegistro(datos.telefonoWhatsapp)) {
    return "Revisá el WhatsApp: escribí 8 dígitos, por ejemplo 7012-3456.";
  }
  if (datos.contactoEmergenciaTel?.trim() && !normalizarTelefonoRegistro(datos.contactoEmergenciaTel)) {
    return "Revisá el teléfono de emergencia: escribí 8 dígitos.";
  }
  if (datos.fechaNacimiento?.trim() && !esFechaNacimientoValida(datos.fechaNacimiento.trim(), ahora)) {
    return "Revisá la fecha de nacimiento.";
  }
  return validarTextosLimitados(datos);
}

export function validarAltaPublica(datos: DatosAltaPublica, ahora: Date): string | null {
  if (!datos.nombre.trim() || !datos.apellido.trim()) {
    return "Nombre y apellido son obligatorios.";
  }
  if (!datos.telefono?.trim()) {
    return "El teléfono es obligatorio para poder contactarte.";
  }
  return validarCamposOpcionales(datos, ahora);
}

function candidatoUnico(candidatos: CandidatoIdentidad[]): CandidatoIdentidad | null {
  const unicos = new Map(candidatos.filter(esCandidatoActivo).map((item) => [item.id, item]));
  return unicos.size === 1 ? Array.from(unicos.values())[0] : null;
}

type EntradaPlan = {
  tokenEstado: TokenEstadoEfectivo;
  inscritosActivos: number;
  cupoMaximo: number;
  tourDisponible: boolean;
  identificador: IdentificadorParseado | null;
  credencialesEnlace: CredencialesEnlace | null;
  candidatos: CandidatoIdentidad[];
  decision: DecisionRegistro;
  datos: DatosAltaPublica;
  inscripciones: Array<{ vagoId: string; estado: string }>;
  ahora: Date;
};

function errorPlan(codigo: CodigoRegistro, mensaje: string): PlanCompletar {
  return { tipo: "error", codigo, mensaje, consumirToken: false };
}

function planificarEnlace(input: EntradaPlan): PlanCompletar {
  if (!input.credencialesEnlace) {
    return errorPlan("IDENTIFICADOR_INVALIDO", "Para vincular tu perfil ingresá tu DUI y tu correo.");
  }
  const errorDatos = validarCamposOpcionales(input.datos, input.ahora);
  if (errorDatos) {
    return errorPlan("DATOS_INVALIDOS", errorDatos);
  }
  const coincidencias = buscarCoincidenciasEnlace(input.candidatos, input.credencialesEnlace);
  if (coincidencias.length !== 1) {
    return errorPlan("VINCULACION_FALLIDA", MENSAJE_VINCULACION_FALLIDA);
  }
  const [perfil] = coincidencias;
  if (yaInscritoEnTour(perfil.id, input.inscripciones)) {
    return errorPlan("YA_INSCRITO", "Ya estás inscrito en este tour.");
  }
  return {
    tipo: "inscribir_existente",
    vagoId: perfil.id,
    credenciales: input.credencialesEnlace,
    parches: parchesCamposVacios(perfil, input.datos),
    consumirToken: true,
  };
}

function planificarAltaNueva(input: EntradaPlan, identificador: IdentificadorParseado): PlanCompletar {
  const errorDatos = validarAltaPublica(input.datos, input.ahora);
  if (errorDatos) {
    return errorPlan("DATOS_INVALIDOS", errorDatos);
  }
  const activos = input.candidatos.filter(esCandidatoActivo);
  const duiNuevo = input.datos.dui?.trim() ? normalizarDuiRegistro(input.datos.dui) : null;
  const emailNuevo = input.datos.email?.trim() ? normalizarEmail(input.datos.email) : "";
  const hayDuiEnUso = activos.some((item) => duiNuevo && normalizarDuiRegistro(item.dui ?? "") === duiNuevo);
  const hayEmailEnUso = activos.some((item) => emailNuevo && normalizarEmail(item.email ?? "") === emailNuevo);
  if (hayDuiEnUso || hayEmailEnUso) {
    return { tipo: "requiere_confirmacion", consumirToken: false };
  }
  const unico = candidatoUnico(input.candidatos);
  const yaInscritoPorIdentificador =
    unico && identificador.tipo !== "telefono" && yaInscritoEnTour(unico.id, input.inscripciones);
  if (yaInscritoPorIdentificador) {
    return { tipo: "requiere_confirmacion", consumirToken: false };
  }
  if (activos.length > 1) {
    return errorPlan("AMBIGUO", "Hay más de un perfil con esos datos. Contactá a administración.");
  }
  return { tipo: "crear_e_inscribir", datos: input.datos, consumirToken: true };
}

export function planificarCompletarRegistro(input: EntradaPlan): PlanCompletar {
  if (input.tokenEstado !== "valido") {
    return errorPlan(codigoTokenInvalido(input.tokenEstado), mensajeTokenInvalido(input.tokenEstado));
  }
  if (!input.tourDisponible) {
    return errorPlan("TOUR_NO_DISPONIBLE", MENSAJE_TOUR_NO_DISPONIBLE);
  }
  if (!puedeCompletarPorCupo(input.inscritosActivos, input.cupoMaximo)) {
    return errorPlan("SIN_CUPO", "No hay cupos disponibles para este tour.");
  }
  if (input.decision === "enlazar") {
    return planificarEnlace(input);
  }
  if (!input.identificador) {
    return errorPlan("IDENTIFICADOR_INVALIDO", "Ingresá un DUI, correo o WhatsApp válido.");
  }
  return planificarAltaNueva(input, input.identificador);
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
