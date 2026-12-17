import { randomBytes } from "node:crypto";
import {
  buildSearchPrefixes,
  calcularExpiracionLink,
  camposFaltantesDe,
  enmascararNombre,
  evaluarToken,
  mensajeTokenInvalido,
  normalizarDuiRegistro,
  normalizarEmail,
  normalizarTelefonoRegistro,
  parsearIdentificador,
  planificarCompletarRegistro,
  resolverIdentidad,
  type CandidatoIdentidad,
  type CodigoRegistro,
  type DatosAltaPublica,
  type DecisionRegistro,
  type IdentificadorParseado,
  type TokenEstadoAlmacenado,
} from "../domain/registroIdentidad.js";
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

export interface RegistroRepositorio {
  obtenerTour(tourId: string): Promise<TourRegistroDoc | null>;
  crearLink(doc: RegistroLinkDoc): Promise<void>;
  obtenerLink(token: string): Promise<RegistroLinkDoc | null>;
  listarLinks(tourId: string): Promise<RegistroLinkDoc[]>;
  revocarLink(token: string): Promise<void>;
  buscarCandidatos(identificador: IdentificadorParseado): Promise<VagoRegistroDoc[]>;
  listarInscripciones(tourId: string): Promise<InscripcionActivaDoc[]>;
  obtenerDatosPago(): Promise<DatosPagoAlmacenados>;
  guardarPreferenciaPago(input: { tourId: string; inscripcionId: string; metodo: MetodoPagoPreferido }): Promise<void>;
  ejecutarCompletar(input: {
    token: string;
    tourId: string;
    plan: Extract<ReturnType<typeof planificarCompletarRegistro>, { tipo: "inscribir_existente" | "crear_e_inscribir" }>;
    crearVago?: CrearVagoInput;
  }): Promise<{ vagoId: string; inscripcionId: string }>;
}

function aCandidato(vago: VagoRegistroDoc): CandidatoIdentidad {
  return {
    id: vago.id,
    nombre: vago.nombre,
    apellido: vago.apellido,
    activo: vago.activo,
    eliminadoDefinitivamente: vago.eliminadoDefinitivamente,
    email: vago.email,
    telefono: vago.telefono,
    dui: vago.dui,
    fechaNacimientoPresente: vago.fechaNacimientoPresente,
    contactoEmergenciaNombre: vago.contactoEmergenciaNombre,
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
  if (!tour || tour.cancelado) {
    throw new RegistroNegocioError("TOUR_NO_DISPONIBLE", "El tour no admite nuevos links de registro.");
  }
  if (tour.fechaInicio.getTime() <= input.ahora.getTime()) {
    throw new RegistroNegocioError("TOUR_NO_DISPONIBLE", "El tour ya inició. No se puede generar el link.");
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
  if (!tour || tour.cancelado) {
    return { usable: false, motivo: "Este tour ya no admite inscripciones." };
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
  if (!tour || tour.cancelado) {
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

export async function registrarPreferenciaPago(input: {
  repo: RegistroRepositorio;
  token: string;
  metodo: unknown;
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
  await input.repo.guardarPreferenciaPago({
    tourId: link.tourId,
    inscripcionId: link.inscripcionId,
    metodo: input.metodo,
  });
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

export async function resolverIdentidadRegistro(input: {
  repo: RegistroRepositorio;
  token: string;
  identificador: string;
  identificadorSecundario?: string;
  ahora: Date;
}): Promise<
  | { resultado: "invalido"; mensaje: string }
  | { resultado: "ninguno" }
  | { resultado: "unico"; previewNombre: string; camposFaltantes: string[] }
  | { resultado: "ambiguo"; mensaje: string }
> {
  assertTokenUsable(await input.repo.obtenerLink(input.token), input.ahora);
  const principal = parsearIdentificador(input.identificador);
  const secundario = input.identificadorSecundario?.trim()
    ? parsearIdentificador(input.identificadorSecundario)
    : null;
  if (!principal || (input.identificadorSecundario?.trim() && !secundario)) {
    return { resultado: "invalido", mensaje: "Ingresá un DUI, correo o WhatsApp válido." };
  }
  const candidatos = (await candidatosDe(input.repo, principal, secundario)).map(aCandidato);
  const resueltos = resolverIdentidad(principal, candidatos);

  if (resueltos.resultado === "invalido") {
    return { resultado: "invalido", mensaje: "Ingresá un DUI, correo o WhatsApp válido." };
  }
  if (resueltos.resultado === "ninguno") {
    return { resultado: "ninguno" };
  }
  if (resueltos.resultado === "ambiguo") {
    return {
      resultado: "ambiguo",
      mensaje: secundario
        ? "No pudimos identificarte con seguridad. Contactá a administración."
        : "Necesitamos un segundo dato: DUI o correo.",
    };
  }
  return {
    resultado: "unico",
    previewNombre: resueltos.previewNombre,
    camposFaltantes: resueltos.camposFaltantes,
  };
}

export async function completarRegistroLink(input: {
  repo: RegistroRepositorio;
  token: string;
  identificador: string;
  identificadorSecundario?: string;
  decision: DecisionRegistro;
  datos: DatosAltaPublica;
  ahora: Date;
}): Promise<
  { ok: true; opcionesPago: OpcionesPago } | { ok: false; codigo: CodigoRegistro; mensaje: string; previewNombre?: string }
> {
  const link = await input.repo.obtenerLink(input.token);
  const tokenEstado = link
    ? evaluarToken({ estado: link.estado, expiraEn: link.expiraEn, ahora: input.ahora })
    : "expirado";
  if (!link) {
    return { ok: false, codigo: "TOKEN_INVALIDO", mensaje: "Este enlace no es válido." };
  }
  const tour = await input.repo.obtenerTour(link.tourId);
  if (!tour) {
    return { ok: false, codigo: "TOUR_NO_DISPONIBLE", mensaje: "Este tour ya no admite inscripciones." };
  }
  const principal = parsearIdentificador(input.identificador);
  const secundario = input.identificadorSecundario?.trim()
    ? parsearIdentificador(input.identificadorSecundario)
    : null;
  const candidatos = principal ? (await candidatosDe(input.repo, principal, secundario)).map(aCandidato) : [];
  const inscripciones = await input.repo.listarInscripciones(link.tourId);
  const plan = planificarCompletarRegistro({
    tokenEstado: link ? tokenEstado : "expirado",
    inscritosActivos: inscripciones.filter((item) => item.estado !== "cancelado").length,
    cupoMaximo: tour.cupoMaximo,
    tourCancelado: tour.cancelado,
    identificador: principal,
    candidatos,
    decision: input.decision,
    datos: input.datos,
    inscripciones,
  });

  if (plan.tipo === "error") {
    return { ok: false, codigo: plan.codigo, mensaje: plan.mensaje };
  }
  if (plan.tipo === "requiere_confirmacion") {
    return {
      ok: false,
      codigo: "REQUIERE_CONFIRMACION",
      mensaje: `Ya existe un perfil: ${plan.previewNombre}. Confirmá si sos esa persona.`,
      previewNombre: plan.previewNombre,
    };
  }

  const crearVago = plan.tipo === "crear_e_inscribir" ? prefijarDatos(plan.datos) : undefined;
  await input.repo.ejecutarCompletar({
    token: input.token,
    tourId: link.tourId,
    plan,
    crearVago,
  });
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

export { camposFaltantesDe, enmascararNombre };
