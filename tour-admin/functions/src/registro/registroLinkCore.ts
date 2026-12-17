import { randomBytes } from "node:crypto";
import {
  buildSearchPrefixes,
  calcularExpiracionLink,
  camposFaltantesDe,
  enmascararDui,
  enmascararEmail,
  evaluarToken,
  extraerCredencialesEnlace,
  mensajeTokenInvalido,
  MENSAJE_PERFIL_EXISTENTE,
  MENSAJE_TOUR_NO_DISPONIBLE,
  normalizarDuiRegistro,
  normalizarEmail,
  normalizarTelefonoRegistro,
  parsearIdentificador,
  planificarCompletarRegistro,
  resolverVinculacion,
  tourAdmiteRegistro,
  tourVisibleParaInscrito,
  type CandidatoIdentidad,
  type CodigoRegistro,
  type CredencialesEnlace,
  type DatosAltaPublica,
  type DecisionRegistro,
  type IdentificadorParseado,
  type PlanCompletar,
  type ResultadoResolucion,
  type TokenEstadoAlmacenado,
} from "../domain/registroIdentidad.js";
import { registroLogger, type RegistroLogContext, type RegistroLogger } from "./registroLogger.js";
import {
  construirOpcionesPago,
  esMetodoPagoPreferido,
  type DatosPagoAlmacenados,
  type MetodoPagoPreferido,
  type OpcionesPago,
} from "../domain/opcionesPago.js";

export interface RegistroLinkDoc {
  token: string;
  tourId: string;
  estado: TokenEstadoAlmacenado;
  expiraEn: Date;
  creadoPor: string;
  creadoEn: Date;
  usadoEn?: Date;
  vagoId?: string;
  inscripcionId?: string;
}

export interface TourRegistroDoc {
  id: string;
  nombre: string;
  fechaInicio: Date;
  cupoMaximo: number;
  cancelado: boolean;
  eliminado: boolean;
  precioVenta?: number;
  linkPagoWompi?: string;
}

export function montoAcordadoInicial(precioVenta: unknown): number {
  const precio = Number(precioVenta);
  if (!Number.isFinite(precio) || precio <= 0) {
    return 0;
  }
  return Math.round(precio * 100) / 100;
}

export interface VagoRegistroDoc {
  id: string;
  nombre: string;
  apellido: string;
  email?: string;
  telefono?: string;
  telefonoWhatsapp?: string;
  dui?: string;
  genero?: string;
  activo: boolean;
  eliminadoDefinitivamente: boolean;
  fechaNacimientoPresente: boolean;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaRelacion?: string;
  contactoEmergenciaTel?: string;
  restriccionesMedicas?: string;
}

export interface InscripcionActivaDoc {
  id: string;
  vagoId: string;
  estado: string;
}

export interface CrearVagoInput {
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
  searchPrefixes: string[];
  duiNormalizado?: string;
  emailNormalizado?: string;
  telefonoNormalizado?: string;
  telefonoWhatsappNormalizado?: string;
}

export class RegistroNegocioError extends Error {
  constructor(
    readonly codigo: CodigoRegistro,
    message: string,
  ) {
    super(message);
    this.name = "RegistroNegocioError";
  }
}

export type PlanEjecutable = Extract<PlanCompletar, { tipo: "inscribir_existente" | "crear_e_inscribir" }>;

export interface RegistroRepositorio {
  obtenerTour(tourId: string): Promise<TourRegistroDoc | null>;
  crearLink(doc: RegistroLinkDoc): Promise<void>;
  obtenerLink(token: string): Promise<RegistroLinkDoc | null>;
  listarLinks(tourId: string): Promise<RegistroLinkDoc[]>;
  revocarLink(token: string): Promise<void>;
  buscarCandidatos(identificador: IdentificadorParseado): Promise<VagoRegistroDoc[]>;
  listarInscripciones(tourId: string): Promise<InscripcionActivaDoc[]>;
  obtenerInscripcion(tourId: string, inscripcionId: string): Promise<InscripcionActivaDoc | null>;
  obtenerDatosPago(): Promise<DatosPagoAlmacenados>;
  guardarPreferenciaPago(input: { tourId: string; inscripcionId: string; metodo: MetodoPagoPreferido }): Promise<void>;
  ejecutarCompletar(input: {
    token: string;
    tourId: string;
    plan: PlanEjecutable;
    crearVago?: CrearVagoInput;
    ahora: Date;
  }): Promise<{ vagoId: string; inscripcionId: string }>;
}

export function aCandidato(vago: VagoRegistroDoc): CandidatoIdentidad {
  return {
    id: vago.id,
    nombre: vago.nombre,
    apellido: vago.apellido,
    activo: vago.activo,
    eliminadoDefinitivamente: vago.eliminadoDefinitivamente,
    email: vago.email,
    telefono: vago.telefono,
    telefonoWhatsapp: vago.telefonoWhatsapp,
    dui: vago.dui,
    genero: vago.genero,
    fechaNacimientoPresente: vago.fechaNacimientoPresente,
    contactoEmergenciaNombre: vago.contactoEmergenciaNombre,
    contactoEmergenciaRelacion: vago.contactoEmergenciaRelacion,
    contactoEmergenciaTel: vago.contactoEmergenciaTel,
    restriccionesMedicas: vago.restriccionesMedicas,
  };
}

function assertTokenUsable(link: RegistroLinkDoc | null, ahora: Date): RegistroLinkDoc {
  if (!link) {
    throw new RegistroNegocioError("TOKEN_INVALIDO", "Este enlace no es válido.");
  }
  const estado = evaluarToken({ estado: link.estado, expiraEn: link.expiraEn, ahora });
  if (estado !== "valido") {
    throw new RegistroNegocioError(
      estado === "usado" ? "TOKEN_USADO" : estado === "revocado" ? "TOKEN_REVOCADO" : "TOKEN_EXPIRADO",
      mensajeTokenInvalido(estado),
    );
  }
  return link;
}

function prefijarDatos(datos: DatosAltaPublica): CrearVagoInput {
  const email = datos.email?.trim() ? normalizarEmail(datos.email) : undefined;
  const telefono = datos.telefono?.trim() ? normalizarTelefonoRegistro(datos.telefono) ?? undefined : undefined;
  const whatsapp = datos.telefonoWhatsapp?.trim()
    ? normalizarTelefonoRegistro(datos.telefonoWhatsapp) ?? undefined
    : undefined;
  const dui = datos.dui?.trim() ? normalizarDuiRegistro(datos.dui) ?? undefined : undefined;
  const emergenciaTel = datos.contactoEmergenciaTel?.trim()
    ? normalizarTelefonoRegistro(datos.contactoEmergenciaTel) ?? undefined
    : undefined;
  return {
    nombre: datos.nombre.trim(),
    apellido: datos.apellido.trim(),
    email,
    telefono,
    telefonoWhatsapp: whatsapp,
    dui,
    genero: datos.genero?.trim() || undefined,
    fechaNacimiento: datos.fechaNacimiento?.trim() || undefined,
    contactoEmergenciaNombre: datos.contactoEmergenciaNombre?.trim() || undefined,
    contactoEmergenciaRelacion: datos.contactoEmergenciaRelacion?.trim() || undefined,
    contactoEmergenciaTel: emergenciaTel,
    restriccionesMedicas: datos.restriccionesMedicas?.trim() || undefined,
    searchPrefixes: buildSearchPrefixes({
      nombre: datos.nombre.trim(),
      apellido: datos.apellido.trim(),
      email,
      telefono,
    }),
    emailNormalizado: email,
    telefonoNormalizado: telefono,
    telefonoWhatsappNormalizado: whatsapp,
    duiNormalizado: dui,
  };
}

export function crearTokenRegistro(): string {
  return randomBytes(24).toString("base64url");
}

export async function crearLinkRegistro(input: {
  repo: RegistroRepositorio;
  tourId: string;
  creadoPor: string;
  ahora: Date;
}): Promise<{ token: string; expiraEn: Date; advertenciaCupo: boolean }> {
  const tour = await input.repo.obtenerTour(input.tourId);
  if (!tour || !tourAdmiteRegistro(tour, input.ahora)) {
    throw new RegistroNegocioError("TOUR_NO_DISPONIBLE", "El tour no admite nuevos links de registro.");
  }
  const inscripciones = await input.repo.listarInscripciones(input.tourId);
  const inscritosActivos = inscripciones.filter((item) => item.estado !== "cancelado").length;
  const token = crearTokenRegistro();
  const expiraEn = calcularExpiracionLink(input.ahora, tour.fechaInicio);
  await input.repo.crearLink({
    token,
    tourId: input.tourId,
    estado: "pendiente",
    expiraEn,
    creadoPor: input.creadoPor,
    creadoEn: input.ahora,
  });
  return {
    token,
    expiraEn,
    advertenciaCupo: inscritosActivos >= tour.cupoMaximo,
  };
}

export async function consultarLinkRegistro(input: {
  repo: RegistroRepositorio;
  token: string;
  ahora: Date;
}): Promise<
  | { usable: false; motivo: string }
  | { usable: false; yaInscrito: true; motivo: string; tourNombre: string; fechaInicioIso: string; opcionesPago: OpcionesPago }
  | { usable: true; tourNombre: string; fechaInicioIso: string }
> {
  const link = await input.repo.obtenerLink(input.token);
  if (!link) {
    return { usable: false, motivo: "Este enlace no es válido." };
  }
  const estado = evaluarToken({ estado: link.estado, expiraEn: link.expiraEn, ahora: input.ahora });
  if (estado === "usado") {
    return consultarLinkUsado(input.repo, link);
  }
  if (estado !== "valido") {
    return { usable: false, motivo: mensajeTokenInvalido(estado) };
  }
  const tour = await input.repo.obtenerTour(link.tourId);
  if (!tour || !tourAdmiteRegistro(tour, input.ahora)) {
    return { usable: false, motivo: MENSAJE_TOUR_NO_DISPONIBLE };
  }
  return {
    usable: true,
    tourNombre: tour.nombre,
    fechaInicioIso: tour.fechaInicio.toISOString(),
  };
}

// La inscripción ya está confirmada: un fallo al leer datos de pago no debe invalidar el registro.
async function datosPagoSeguros(repo: RegistroRepositorio): Promise<DatosPagoAlmacenados> {
  try {
    return await repo.obtenerDatosPago();
  } catch (error) {
    console.error("[registroLinkCore] No se pudieron leer los datos de pago", error);
    return { cuentas: [] };
  }
}

async function consultarLinkUsado(repo: RegistroRepositorio, link: RegistroLinkDoc) {
  const motivoUsado = mensajeTokenInvalido("usado");
  if (!link.inscripcionId) {
    return { usable: false as const, motivo: motivoUsado };
  }
  const tour = await repo.obtenerTour(link.tourId);
  if (!tour || !tourVisibleParaInscrito(tour)) {
    return { usable: false as const, motivo: "Este tour fue cancelado. La administración te contactará." };
  }
  return {
    usable: false as const,
    yaInscrito: true as const,
    motivo: motivoUsado,
    tourNombre: tour.nombre,
    fechaInicioIso: tour.fechaInicio.toISOString(),
    opcionesPago: construirOpcionesPago({ tour, datos: await datosPagoSeguros(repo) }),
  };
}

const MENSAJE_PREFERENCIA_NO_DISPONIBLE = "No fue posible registrar tu preferencia de pago.";

export async function registrarPreferenciaPago(input: {
  repo: RegistroRepositorio;
  token: string;
  metodo: unknown;
  ahora: Date;
}): Promise<void> {
  if (!esMetodoPagoPreferido(input.metodo)) {
    throw new RegistroNegocioError("DATOS_INVALIDOS", "El método de pago no es válido.");
  }
  const link = await input.repo.obtenerLink(input.token);
  if (!link) {
    throw new RegistroNegocioError("TOKEN_INVALIDO", "Este enlace no es válido.");
  }
  if (link.estado !== "usado" || !link.inscripcionId) {
    throw new RegistroNegocioError("DATOS_INVALIDOS", "Primero debes completar tu inscripción.");
  }
  await exigirInscripcionVigente(input.repo, link.tourId, link.inscripcionId, input.ahora);
  await input.repo.guardarPreferenciaPago({
    tourId: link.tourId,
    inscripcionId: link.inscripcionId,
    metodo: input.metodo,
  });
}

async function exigirInscripcionVigente(
  repo: RegistroRepositorio,
  tourId: string,
  inscripcionId: string,
  ahora: Date,
): Promise<void> {
  const tour = await repo.obtenerTour(tourId);
  if (!tour || !tourAdmiteRegistro(tour, ahora)) {
    throw new RegistroNegocioError("TOUR_NO_DISPONIBLE", MENSAJE_TOUR_NO_DISPONIBLE);
  }
  const inscripcion = await repo.obtenerInscripcion(tourId, inscripcionId);
  if (!inscripcion || inscripcion.estado === "cancelado") {
    throw new RegistroNegocioError("DATOS_INVALIDOS", MENSAJE_PREFERENCIA_NO_DISPONIBLE);
  }
}

async function candidatosDe(
  repo: RegistroRepositorio,
  principal: IdentificadorParseado,
  secundario: IdentificadorParseado | null,
): Promise<VagoRegistroDoc[]> {
  const principales = await repo.buscarCandidatos(principal);
  if (!secundario) {
    return principales;
  }
  const refuerzo = new Set((await repo.buscarCandidatos(secundario)).map((item) => item.id));
  return principales.filter((item) => refuerzo.has(item.id));
}

// Ambas consultas se ejecutan siempre para que el costo no delate si el DUI o el correo existen por separado.
async function candidatosDeEnlace(
  repo: RegistroRepositorio,
  credenciales: CredencialesEnlace | null,
): Promise<VagoRegistroDoc[]> {
  if (!credenciales) {
    return [];
  }
  const [porDui, porEmail] = await Promise.all([
    repo.buscarCandidatos({ tipo: "dui", valor: credenciales.dui }),
    repo.buscarCandidatos({ tipo: "email", valor: credenciales.email }),
  ]);
  const idsPorEmail = new Set(porEmail.map((item) => item.id));
  return porDui.filter((item) => idsPorEmail.has(item.id));
}

interface IdentificadoresParseados {
  principal: IdentificadorParseado | null;
  secundario: IdentificadorParseado | null;
  esSecundarioInvalido: boolean;
}

function parsearIdentificadores(identificador: string, identificadorSecundario?: string): IdentificadoresParseados {
  const hayTextoSecundario = Boolean(identificadorSecundario?.trim());
  const secundario = hayTextoSecundario ? parsearIdentificador(identificadorSecundario ?? "") : null;
  return {
    principal: parsearIdentificador(identificador),
    secundario,
    esSecundarioInvalido: hayTextoSecundario && !secundario,
  };
}

function contextoDeLog(tourId: string, credenciales: CredencialesEnlace | null): RegistroLogContext {
  return {
    tourId,
    dui: credenciales ? enmascararDui(credenciales.dui) : undefined,
    email: credenciales ? enmascararEmail(credenciales.email) : undefined,
  };
}

async function exigirTourAdmiteRegistro(repo: RegistroRepositorio, tourId: string, ahora: Date): Promise<void> {
  const tour = await repo.obtenerTour(tourId);
  if (!tour || !tourAdmiteRegistro(tour, ahora)) {
    throw new RegistroNegocioError("TOUR_NO_DISPONIBLE", MENSAJE_TOUR_NO_DISPONIBLE);
  }
}

export type ResolucionIdentidadRegistro = { resultado: "invalido"; mensaje: string } | ResultadoResolucion;

export async function resolverIdentidadRegistro(input: {
  repo: RegistroRepositorio;
  token: string;
  identificador: string;
  identificadorSecundario?: string;
  ahora: Date;
  logger?: RegistroLogger;
}): Promise<ResolucionIdentidadRegistro> {
  const logger = input.logger ?? registroLogger;
  const link = assertTokenUsable(await input.repo.obtenerLink(input.token), input.ahora);
  await exigirTourAdmiteRegistro(input.repo, link.tourId, input.ahora);
  const identificadores = parsearIdentificadores(input.identificador, input.identificadorSecundario);
  if (!identificadores.principal || identificadores.esSecundarioInvalido) {
    return { resultado: "invalido", mensaje: "Ingresá tu DUI y tu correo válidos." };
  }
  const credenciales = extraerCredencialesEnlace(identificadores.principal, identificadores.secundario);
  const candidatos = (await candidatosDeEnlace(input.repo, credenciales)).map(aCandidato);
  const resolucion = resolverVinculacion(credenciales, candidatos);
  logger.info("registro.resolver_identidad", {
    ...contextoDeLog(link.tourId, credenciales),
    resultado: resolucion.resultado,
  });
  return resolucion;
}

export type ResultadoCompletarRegistro =
  | { ok: true; opcionesPago: OpcionesPago }
  | { ok: false; codigo: CodigoRegistro; mensaje: string };

function fallo(codigo: CodigoRegistro, mensaje: string): ResultadoCompletarRegistro {
  return { ok: false, codigo, mensaje };
}

interface EntradaCompletar {
  repo: RegistroRepositorio;
  token: string;
  identificador: string;
  identificadorSecundario?: string;
  decision: DecisionRegistro;
  datos: DatosAltaPublica;
  ahora: Date;
  logger?: RegistroLogger;
}

async function planificarDesdeRepositorio(
  input: EntradaCompletar,
  link: RegistroLinkDoc,
  tour: TourRegistroDoc,
  credenciales: CredencialesEnlace | null,
): Promise<PlanCompletar> {
  const identificadores = parsearIdentificadores(input.identificador, input.identificadorSecundario);
  const esEnlace = input.decision === "enlazar";
  const vagos = esEnlace
    ? await candidatosDeEnlace(input.repo, credenciales)
    : identificadores.principal
      ? await candidatosDe(input.repo, identificadores.principal, identificadores.secundario)
      : [];
  const inscripciones = await input.repo.listarInscripciones(link.tourId);
  return planificarCompletarRegistro({
    tokenEstado: evaluarToken({ estado: link.estado, expiraEn: link.expiraEn, ahora: input.ahora }),
    inscritosActivos: inscripciones.filter((item) => item.estado !== "cancelado").length,
    cupoMaximo: tour.cupoMaximo,
    tourDisponible: tourAdmiteRegistro(tour, input.ahora),
    identificador: identificadores.principal,
    credencialesEnlace: credenciales,
    candidatos: vagos.map(aCandidato),
    decision: input.decision,
    datos: input.datos,
    inscripciones,
    ahora: input.ahora,
  });
}

function credencialesDeEnlace(input: EntradaCompletar): CredencialesEnlace | null {
  if (input.decision !== "enlazar") {
    return null;
  }
  const identificadores = parsearIdentificadores(input.identificador, input.identificadorSecundario);
  return extraerCredencialesEnlace(identificadores.principal, identificadores.secundario);
}

export async function completarRegistroLink(input: EntradaCompletar): Promise<ResultadoCompletarRegistro> {
  const logger = input.logger ?? registroLogger;
  const link = await input.repo.obtenerLink(input.token);
  if (!link) {
    return fallo("TOKEN_INVALIDO", "Este enlace no es válido.");
  }
  const tour = await input.repo.obtenerTour(link.tourId);
  if (!tour) {
    return fallo("TOUR_NO_DISPONIBLE", MENSAJE_TOUR_NO_DISPONIBLE);
  }
  const credenciales = credencialesDeEnlace(input);
  const contexto = contextoDeLog(link.tourId, credenciales);
  const plan = await planificarDesdeRepositorio(input, link, tour, credenciales);

  if (plan.tipo === "error") {
    logger.warn("registro.completar.rechazado", { ...contexto, decision: input.decision, codigo: plan.codigo });
    return fallo(plan.codigo, plan.mensaje);
  }
  if (plan.tipo === "requiere_confirmacion") {
    logger.warn("registro.completar.perfil_existente", { ...contexto, decision: input.decision });
    return fallo("REQUIERE_CONFIRMACION", MENSAJE_PERFIL_EXISTENTE);
  }

  await input.repo.ejecutarCompletar({
    token: input.token,
    tourId: link.tourId,
    plan,
    crearVago: plan.tipo === "crear_e_inscribir" ? prefijarDatos(plan.datos) : undefined,
    ahora: input.ahora,
  });
  logger.info("registro.completar.exitoso", { ...contexto, decision: input.decision });
  return { ok: true, opcionesPago: construirOpcionesPago({ tour, datos: await datosPagoSeguros(input.repo) }) };
}

export function resumenLink(link: RegistroLinkDoc, ahora: Date): {
  token: string;
  estado: RegistroLinkDoc["estado"] | "expirado";
  expiraEnIso: string;
  creadoEnIso: string;
} {
  const efectivo = evaluarToken({ estado: link.estado, expiraEn: link.expiraEn, ahora });
  return {
    token: link.token,
    estado: efectivo === "valido" ? "pendiente" : efectivo,
    expiraEnIso: link.expiraEn.toISOString(),
    creadoEnIso: link.creadoEn.toISOString(),
  };
}

export { camposFaltantesDe };
