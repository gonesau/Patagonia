import { httpsCallable } from "firebase/functions";
import { FirebaseError } from "firebase/app";
import { getFirebaseFunctions } from "./firebase";
import type { MetodoPagoPreferido, OpcionesPago } from "@/types/opcionesPago.types";
import { ServiceError } from "./serviceErrors";

export interface RegistroLinkResumen {
  token: string;
  estado: "pendiente" | "usado" | "revocado" | "expirado";
  expiraEnIso: string;
  creadoEnIso: string;
}

export interface ConsultaLinkRegistro {
  usable: boolean;
  motivo?: string;
  tourNombre?: string;
  fechaInicioIso?: string;
  yaInscrito?: boolean;
  opcionesPago?: OpcionesPago;
}

export interface ResolucionIdentidad {
  resultado: "invalido" | "ninguno" | "unico";
  mensaje?: string;
  camposFaltantes?: string[];
}

export interface DatosRegistroPublico {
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

export const CODIGO_VINCULACION_FALLIDA = "VINCULACION_FALLIDA";
export const CODIGO_REQUIERE_CONFIRMACION = "REQUIERE_CONFIRMACION";

export class RegistroLinkError extends ServiceError {
  readonly codigo?: string;

  constructor(message: string, codigo?: string) {
    super(message);
    this.name = "RegistroLinkError";
    this.codigo = codigo;
  }

  get esFalloDeVerificacion(): boolean {
    return this.codigo === CODIGO_VINCULACION_FALLIDA || this.codigo === CODIGO_REQUIERE_CONFIRMACION;
  }
}

interface DetalleCodigo {
  codigo?: string;
}

function detalleCallable(error: FirebaseError): DetalleCodigo {
  const conDetalles = error as FirebaseError & {
    details?: DetalleCodigo;
    customData?: DetalleCodigo & { details?: DetalleCodigo };
  };
  return {
    codigo: conDetalles.details?.codigo ?? conDetalles.customData?.codigo ?? conDetalles.customData?.details?.codigo,
  };
}

const MENSAJE_GENERICO = "No fue posible completar el registro. Revisá tu conexión e intentá de nuevo.";

// Mensajes fijos en el cliente: el servidor responde igual ante cualquier fallo de verificación para no filtrar datos de perfiles.
export const MENSAJE_VINCULACION_FALLIDA =
  "No pudimos verificar tus datos. Revisá el DUI y el correo o creá un registro nuevo.";
export const MENSAJE_PERFIL_EXISTENTE =
  "Ya existe un perfil con esos datos. Para continuar, ingresá tu DUI y tu correo registrados.";

const MENSAJES_POR_CODIGO: Readonly<Record<string, string>> = {
  [CODIGO_VINCULACION_FALLIDA]: MENSAJE_VINCULACION_FALLIDA,
  [CODIGO_REQUIERE_CONFIRMACION]: MENSAJE_PERFIL_EXISTENTE,
};

const CODIGOS_CON_MENSAJE_DE_NEGOCIO = new Set([
  "functions/invalid-argument",
  "functions/failed-precondition",
  "functions/not-found",
  "functions/already-exists",
  "functions/resource-exhausted",
  "functions/permission-denied",
  "functions/unauthenticated",
]);

function mensajeVisible(error: FirebaseError, codigoNegocio?: string): string {
  const mensajeFijo = codigoNegocio ? MENSAJES_POR_CODIGO[codigoNegocio] : undefined;
  if (mensajeFijo) {
    return mensajeFijo;
  }
  if (codigoNegocio || CODIGOS_CON_MENSAJE_DE_NEGOCIO.has(error.code)) {
    return error.message || MENSAJE_GENERICO;
  }
  return MENSAJE_GENERICO;
}

function aRegistroError(error: unknown): never {
  if (error instanceof RegistroLinkError) {
    throw error;
  }
  if (error instanceof FirebaseError) {
    const detalle = detalleCallable(error);
    if (!detalle.codigo && !CODIGOS_CON_MENSAJE_DE_NEGOCIO.has(error.code)) {
      console.error("[registroLinkService] Error técnico", error);
    }
    throw new RegistroLinkError(mensajeVisible(error, detalle.codigo), detalle.codigo);
  }
  console.error("[registroLinkService] Error inesperado", error);
  throw new RegistroLinkError(MENSAJE_GENERICO);
}

export type SolicitudCompletarRegistro =
  | { decision: "enlazar"; token: string; dui: string; email: string; datos: DatosRegistroPublico }
  | { decision: "crear"; token: string; identificador: string; datos: DatosRegistroPublico };

function armarPayloadCompletar(input: SolicitudCompletarRegistro) {
  if (input.decision === "enlazar") {
    return {
      token: input.token,
      decision: input.decision,
      identificador: input.dui,
      identificadorSecundario: input.email,
      datos: input.datos,
    };
  }
  return { token: input.token, decision: input.decision, identificador: input.identificador, datos: input.datos };
}

// Solo se conservan los campos esperados: cualquier dato adicional del servidor (p. ej. nombres) no llega a la interfaz.
function leerResolucion(data: unknown): ResolucionIdentidad {
  const registro = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  if (registro.resultado === "invalido") {
    return { resultado: "invalido", mensaje: typeof registro.mensaje === "string" ? registro.mensaje : undefined };
  }
  if (registro.resultado === "unico") {
    const faltantes = Array.isArray(registro.camposFaltantes) ? registro.camposFaltantes : [];
    return { resultado: "unico", camposFaltantes: faltantes.filter((campo): campo is string => typeof campo === "string") };
  }
  return { resultado: "ninguno" };
}

export function urlRegistroPublico(token: string): string {
  return `${window.location.origin}/registro/${token}`;
}

export const registroLinkService = {
  async crear(tourId: string): Promise<{ token: string; expiraEnIso: string; advertenciaCupo: boolean; url: string }> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "crearLinkRegistro");
      const result = await callable({ tourId });
      const data = result.data as { token: string; expiraEnIso: string; advertenciaCupo: boolean };
      return { ...data, url: urlRegistroPublico(data.token) };
    } catch (error) {
      aRegistroError(error);
    }
  },

  async listar(tourId: string): Promise<RegistroLinkResumen[]> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "listarLinksRegistro");
      const result = await callable({ tourId });
      return (result.data as { links: RegistroLinkResumen[] }).links;
    } catch (error) {
      aRegistroError(error);
    }
  },

  async revocar(token: string): Promise<void> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "revocarLinkRegistro");
      await callable({ token });
    } catch (error) {
      aRegistroError(error);
    }
  },

  async consultar(token: string): Promise<ConsultaLinkRegistro> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "consultarLinkRegistro");
      const result = await callable({ token });
      return result.data as ConsultaLinkRegistro;
    } catch (error) {
      aRegistroError(error);
    }
  },

  async resolver(input: { token: string; dui: string; email: string }): Promise<ResolucionIdentidad> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "resolverIdentidadRegistro");
      const result = await callable({
        token: input.token,
        identificador: input.dui,
        identificadorSecundario: input.email,
      });
      return leerResolucion(result.data);
    } catch (error) {
      aRegistroError(error);
    }
  },

  async completar(input: SolicitudCompletarRegistro): Promise<OpcionesPago | null> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "completarRegistroLink");
      const result = await callable(armarPayloadCompletar(input));
      return (result.data as { opcionesPago?: OpcionesPago }).opcionesPago ?? null;
    } catch (error) {
      aRegistroError(error);
    }
  },

  async registrarPreferenciaPago(token: string, metodo: MetodoPagoPreferido): Promise<void> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "registrarPreferenciaPago");
      await callable({ token, metodo });
    } catch (error) {
      aRegistroError(error);
    }
  },
};
