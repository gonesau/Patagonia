import { useEffect, useMemo, useState } from "react";
import { RegistroLinkError, registroLinkService, type DatosRegistroPublico } from "@/services/registroLinkService";
import type { OpcionesPago } from "@/types/opcionesPago.types";
import { formatDui, normalizeDui } from "@/utils/inputMasks";
import type { IdentidadEnlaceValues } from "@/utils/validaciones";
import {
  validarCampo,
  validarCampos,
  validarIdentidadEnlace,
  type CampoIdentidad,
  type CampoRegistro,
  type ErroresIdentidad,
  type ErroresRegistro,
} from "../registroPublicoValidacion";

export type PasoRegistro =
  | "cargando"
  | "error"
  | "identidad"
  | "confirmar"
  | "formulario"
  | "exito"
  | "ya_inscrito";
export type ModoFormulario = "completar_perfil" | "nuevo_perfil";

export const CAMPOS_FORMULARIO: readonly CampoRegistro[] = [
  "nombre",
  "apellido",
  "telefono",
  "email",
  "telefonoWhatsapp",
  "dui",
  "genero",
  "fechaNacimiento",
  "contactoEmergenciaNombre",
  "contactoEmergenciaRelacion",
  "contactoEmergenciaTel",
  "restriccionesMedicas",
];

export interface TourRegistroResumen {
  nombre: string;
  fecha: string;
}

const fechaTourFormatter = new Intl.DateTimeFormat("es-SV", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

function datosVacios(): DatosRegistroPublico {
  return {
    nombre: "",
    apellido: "",
    email: "",
    telefono: "",
    telefonoWhatsapp: "",
    dui: "",
    genero: "",
    fechaNacimiento: "",
    contactoEmergenciaNombre: "",
    contactoEmergenciaRelacion: "",
    contactoEmergenciaTel: "",
    restriccionesMedicas: "",
  };
}

function identidadVacia(): IdentidadEnlaceValues {
  return { dui: "", email: "" };
}

function precargarIdentidad(identidad: IdentidadEnlaceValues, datos: DatosRegistroPublico): DatosRegistroPublico {
  const dui = normalizeDui(identidad.dui);
  const email = identidad.email.trim().toLowerCase();
  return {
    ...datos,
    dui: dui.length === 9 ? formatDui(dui) : datos.dui,
    email: email.includes("@") ? email : datos.email,
  };
}

function completarIdentidadDesdeDatos(identidad: IdentidadEnlaceValues, datos: DatosRegistroPublico): IdentidadEnlaceValues {
  return {
    dui: identidad.dui.trim() ? identidad.dui : (datos.dui ?? ""),
    email: identidad.email.trim() ? identidad.email : (datos.email ?? ""),
  };
}

function identificadorParaAlta(datos: DatosRegistroPublico): string {
  return [datos.email, datos.dui, datos.telefono].find((valor) => valor?.trim())?.trim() ?? "";
}

function esCampoRegistro(campo: string): campo is CampoRegistro {
  return (CAMPOS_FORMULARIO as readonly string[]).includes(campo);
}

function mensajeDeError(error: unknown, fallback: string): string {
  return error instanceof RegistroLinkError ? error.message : fallback;
}

function storageKeyForToken(token: string): string {
  return `registro-publico:${token}`;
}

interface RegistroDraft {
  identidad: IdentidadEnlaceValues;
  datos: DatosRegistroPublico;
}

function readDraft(token: string): RegistroDraft | null {
  try {
    const raw = sessionStorage.getItem(storageKeyForToken(token));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<RegistroDraft>;
    return {
      identidad: {
        dui: typeof parsed.identidad?.dui === "string" ? parsed.identidad.dui : "",
        email: typeof parsed.identidad?.email === "string" ? parsed.identidad.email : "",
      },
      datos: { ...datosVacios(), ...(parsed.datos ?? {}) },
    };
  } catch {
    return null;
  }
}

function writeDraft(token: string, draft: RegistroDraft): void {
  try {
    sessionStorage.setItem(storageKeyForToken(token), JSON.stringify(draft));
  } catch {
    // Ignore quota / private-mode failures; the in-memory form still works.
  }
}

function clearDraft(token: string): void {
  try {
    sessionStorage.removeItem(storageKeyForToken(token));
  } catch {
    // no-op
  }
}

export function useRegistroPublico(token: string) {
  const draft = token ? readDraft(token) : null;
  const [paso, setPaso] = useState<PasoRegistro>("cargando");
  const [mensajeError, setMensajeError] = useState<string | null>(null);
  const [tour, setTour] = useState<TourRegistroResumen>({ nombre: "", fecha: "" });
  const [identidad, setIdentidad] = useState<IdentidadEnlaceValues>(draft?.identidad ?? identidadVacia());
  const [erroresIdentidad, setErroresIdentidad] = useState<ErroresIdentidad>({});
  const [camposFaltantes, setCamposFaltantes] = useState<CampoRegistro[]>([]);
  const [modoFormulario, setModoFormulario] = useState<ModoFormulario>("nuevo_perfil");
  const [datos, setDatos] = useState<DatosRegistroPublico>(draft?.datos ?? datosVacios());
  const [errores, setErrores] = useState<ErroresRegistro>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [opcionesPago, setOpcionesPago] = useState<OpcionesPago | null>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    writeDraft(token, { identidad, datos });
  }, [token, identidad, datos]);

  useEffect(() => {
    const cargar = async () => {
      try {
        const consulta = await registroLinkService.consultar(token);
        if (consulta.yaInscrito && consulta.opcionesPago) {
          setTour({
            nombre: consulta.tourNombre ?? "el tour",
            fecha: consulta.fechaInicioIso ? fechaTourFormatter.format(new Date(consulta.fechaInicioIso)) : "",
          });
          setOpcionesPago(consulta.opcionesPago);
          setPaso("ya_inscrito");
          return;
        }
        if (!consulta.usable) {
          setMensajeError(consulta.motivo ?? "Este enlace no está disponible.");
          setPaso("error");
          return;
        }
        setTour({
          nombre: consulta.tourNombre ?? "el tour",
          fecha: consulta.fechaInicioIso ? fechaTourFormatter.format(new Date(consulta.fechaInicioIso)) : "",
        });
        setPaso("identidad");
      } catch (error) {
        setMensajeError(mensajeDeError(error, "No fue posible abrir el enlace."));
        setPaso("error");
      }
    };
    void cargar();
  }, [token]);

  const camposVisibles = useMemo<readonly CampoRegistro[]>(
    () => (modoFormulario === "completar_perfil" && camposFaltantes.length > 0 ? camposFaltantes : CAMPOS_FORMULARIO),
    [camposFaltantes, modoFormulario],
  );

  const abrirFormularioNuevo = () => {
    setModoFormulario("nuevo_perfil");
    setCamposFaltantes([]);
    setDatos((actual) => precargarIdentidad(identidad, actual));
    setErrores({});
    setMensajeError(null);
    setPaso("formulario");
  };

  const buscarPerfil = async () => {
    const nuevosErrores = validarIdentidadEnlace(identidad);
    setErroresIdentidad(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) {
      return;
    }
    setIsSubmitting(true);
    setMensajeError(null);
    try {
      const resolucion = await registroLinkService.resolver({ token, dui: identidad.dui, email: identidad.email });
      if (resolucion.resultado === "invalido") {
        setMensajeError(resolucion.mensaje ?? "Revisá tu DUI y tu correo.");
        return;
      }
      if (resolucion.resultado === "unico") {
        setCamposFaltantes((resolucion.camposFaltantes ?? []).filter(esCampoRegistro));
        setPaso("confirmar");
        return;
      }
      abrirFormularioNuevo();
    } catch (error) {
      setMensajeError(mensajeDeError(error, "No fue posible buscar tu perfil."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const solicitudDeCompletar = (modo: ModoFormulario) =>
    modo === "completar_perfil"
      ? { decision: "enlazar" as const, token, dui: identidad.dui, email: identidad.email, datos }
      : { decision: "crear" as const, token, identificador: identificadorParaAlta(datos), datos };

  const volverAIdentidadPorFalloDeVerificacion = (mensaje: string) => {
    setIdentidad((actual) => completarIdentidadDesdeDatos(actual, datos));
    setCamposFaltantes([]);
    setErrores({});
    setErroresIdentidad({});
    setMensajeError(mensaje);
    setPaso("identidad");
  };

  const completar = async (modo: ModoFormulario) => {
    setIsSubmitting(true);
    setMensajeError(null);
    try {
      const opciones = await registroLinkService.completar(solicitudDeCompletar(modo));
      setOpcionesPago(opciones);
      clearDraft(token);
      setPaso("exito");
    } catch (error) {
      if (error instanceof RegistroLinkError && error.esFalloDeVerificacion) {
        volverAIdentidadPorFalloDeVerificacion(error.message);
        return;
      }
      setMensajeError(mensajeDeError(error, "No fue posible completar la inscripción."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmarIdentidad = () => {
    setModoFormulario("completar_perfil");
    setMensajeError(null);
    if (camposFaltantes.length > 0) {
      setErrores({});
      setPaso("formulario");
      return;
    }
    void completar("completar_perfil");
  };

  const enviarFormulario = () => {
    const nuevosErrores = validarCampos(datos, camposVisibles);
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) {
      setMensajeError("Revisá los campos marcados antes de continuar.");
      return;
    }
    void completar(modoFormulario);
  };

  const actualizarCampo = (campo: CampoRegistro, valor: string) => {
    setDatos((actual) => ({ ...actual, [campo]: valor }));
    if (errores[campo]) {
      setErrores((actual) => ({ ...actual, [campo]: validarCampo(campo, valor) }));
    }
  };

  const validarAlSalir = (campo: CampoRegistro) => {
    setErrores((actual) => ({ ...actual, [campo]: validarCampo(campo, datos[campo]) }));
  };

  const actualizarIdentidad = (campo: CampoIdentidad, valor: string) => {
    setIdentidad((actual) => ({ ...actual, [campo]: valor }));
    setErroresIdentidad((actual) => ({ ...actual, [campo]: undefined }));
  };

  const volverAIdentidad = () => {
    setCamposFaltantes([]);
    setErrores({});
    setErroresIdentidad({});
    setMensajeError(null);
    setPaso("identidad");
  };

  return {
    paso,
    tour,
    mensajeError,
    opcionesPago,
    isSubmitting,
    identidad,
    erroresIdentidad,
    camposFaltantes,
    camposVisibles,
    modoFormulario,
    datos,
    errores,
    actualizarIdentidad,
    buscarPerfil,
    confirmarIdentidad,
    abrirFormularioNuevo,
    enviarFormulario,
    actualizarCampo,
    validarAlSalir,
    volverAIdentidad,
  };
}
