import { httpsCallable } from "firebase/functions";
import { FirebaseError } from "firebase/app";
import { getFirebaseFunctions } from "./firebase";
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
}

export interface ResolucionIdentidad {
  resultado: "invalido" | "ninguno" | "unico" | "ambiguo";
  mensaje?: string;
  previewNombre?: string;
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

export class RegistroLinkError extends ServiceError {
  readonly codigo?: string;
  readonly previewNombre?: string;

  constructor(message: string, codigo?: string, previewNombre?: string) {
    super(message);
    this.name = "RegistroLinkError";
    this.codigo = codigo;
    this.previewNombre = previewNombre;
  }
}

function detalleCallable(error: FirebaseError): { codigo?: string; previewNombre?: string } {
  const conDetalles = error as FirebaseError & {
    details?: { codigo?: string; previewNombre?: string };
    customData?: { codigo?: string; previewNombre?: string; details?: { codigo?: string; previewNombre?: string } };
  };
  return {
    codigo: conDetalles.details?.codigo ?? conDetalles.customData?.codigo ?? conDetalles.customData?.details?.codigo,
    previewNombre:
      conDetalles.details?.previewNombre ??
      conDetalles.customData?.previewNombre ??
      conDetalles.customData?.details?.previewNombre,
  };
}

const MENSAJE_GENERICO = "No fue posible completar el registro. Revisá tu conexión e intentá de nuevo.";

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
    throw new RegistroLinkError(mensajeVisible(error, detalle.codigo), detalle.codigo, detalle.previewNombre);
  }
  console.error("[registroLinkService] Error inesperado", error);
  throw new RegistroLinkError(MENSAJE_GENERICO);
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

  async resolver(token: string, identificador: string, identificadorSecundario?: string): Promise<ResolucionIdentidad> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "resolverIdentidadRegistro");
      const result = await callable({ token, identificador, identificadorSecundario });
      return result.data as ResolucionIdentidad;
    } catch (error) {
      aRegistroError(error);
    }
  },

  async completar(input: {
    token: string;
    identificador: string;
    identificadorSecundario?: string;
    decision: "enlazar" | "crear";
    datos: DatosRegistroPublico;
  }): Promise<void> {
    try {
      const callable = httpsCallable(getFirebaseFunctions(), "completarRegistroLink");
      await callable(input);
    } catch (error) {
      aRegistroError(error);
    }
  },
};
