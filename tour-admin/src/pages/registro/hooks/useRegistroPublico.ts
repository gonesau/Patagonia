import { useEffect, useMemo, useState } from "react";
import { RegistroLinkError, registroLinkService, type DatosRegistroPublico } from "@/services/registroLinkService";
import { formatDui, formatPhone } from "@/utils/inputMasks";
import {
  validarCampo,
  validarCampos,
  validarIdentificador,
  type CampoRegistro,
  type ErroresRegistro,
} from "../registroPublicoValidacion";

export type PasoRegistro = "cargando" | "error" | "identidad" | "desambiguar" | "confirmar" | "formulario" | "exito";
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

function precargarIdentificador(identificador: string, datos: DatosRegistroPublico): DatosRegistroPublico {
  const valor = identificador.trim();
  if (valor.includes("@")) {
    return { ...datos, email: valor.toLowerCase() };
  }
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length === 9) {
    return { ...datos, dui: formatDui(digitos) };
  }
  if (digitos.length === 8 || (digitos.length === 11 && digitos.startsWith("503"))) {
    const telefono = digitos.length === 11 ? digitos.slice(3) : digitos;
    return { ...datos, telefono: formatPhone(telefono) };
  }
  return datos;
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
  identificador: string;
  secundario: string;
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
      identificador: typeof parsed.identificador === "string" ? parsed.identificador : "",
      secundario: typeof parsed.secundario === "string" ? parsed.secundario : "",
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
  const [identificador, setIdentificador] = useState(draft?.identificador ?? "");
  const [secundario, setSecundario] = useState(draft?.secundario ?? "");
  const [identificadorError, setIdentificadorError] = useState<string | undefined>();
  const [previewNombre, setPreviewNombre] = useState("");
  const [camposFaltantes, setCamposFaltantes] = useState<CampoRegistro[]>([]);
  const [modoFormulario, setModoFormulario] = useState<ModoFormulario>("nuevo_perfil");
  const [datos, setDatos] = useState<DatosRegistroPublico>(draft?.datos ?? datosVacios());
  const [errores, setErrores] = useState<ErroresRegistro>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      return;
    }
    writeDraft(token, { identificador, secundario, datos });
  }, [token, identificador, secundario, datos]);

  useEffect(() => {
    const cargar = async () => {
      try {
        const consulta = await registroLinkService.consultar(token);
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
    setPreviewNombre("");
    setDatos((actual) => {
      const base = Object.values(actual).some((value) => value.trim().length > 0) ? actual : datosVacios();
      return precargarIdentificador(identificador, base);
    });
    setErrores({});
    setMensajeError(null);
    setPaso("formulario");
  };

  const buscarPerfil = async () => {
    const errorIdentificador = validarIdentificador(identificador);
    setIdentificadorError(errorIdentificador);
    if (errorIdentificador) {
      return;
    }
    setIsSubmitting(true);
    setMensajeError(null);
    try {
      const usaSecundario = paso === "desambiguar";
      const resolucion = await registroLinkService.resolver(token, identificador, usaSecundario ? secundario : undefined);
      if (resolucion.resultado === "invalido") {
        setIdentificadorError(resolucion.mensaje ?? "Escribí un DUI, correo o WhatsApp válido.");
        return;
      }
      if (resolucion.resultado === "ambiguo") {
        setMensajeError(resolucion.mensaje ?? "Encontramos más de un perfil. Necesitamos un segundo dato.");
        setPaso("desambiguar");
        return;
      }
      if (resolucion.resultado === "unico") {
        setPreviewNombre(resolucion.previewNombre ?? "un viajero registrado");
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

  const completar = async (modo: ModoFormulario) => {
    setIsSubmitting(true);
    setMensajeError(null);
    try {
      await registroLinkService.completar({
        token,
        identificador,
        identificadorSecundario: secundario || undefined,
        decision: modo === "completar_perfil" ? "enlazar" : "crear",
        datos,
      });
      clearDraft(token);
      setPaso("exito");
    } catch (error) {
      if (error instanceof RegistroLinkError && error.codigo === "REQUIERE_CONFIRMACION") {
        setPreviewNombre(error.previewNombre ?? "un viajero registrado");
        setPaso("confirmar");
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

  const volverAIdentidad = () => {
    setPreviewNombre("");
    setCamposFaltantes([]);
    setSecundario("");
    setErrores({});
    setMensajeError(null);
    setPaso("identidad");
  };

  return {
    paso,
    tour,
    mensajeError,
    isSubmitting,
    identificador,
    identificadorError,
    secundario,
    previewNombre,
    camposFaltantes,
    camposVisibles,
    modoFormulario,
    datos,
    errores,
    setIdentificador,
    setSecundario,
    buscarPerfil,
    confirmarIdentidad,
    abrirFormularioNuevo,
    enviarFormulario,
    actualizarCampo,
    validarAlSalir,
    volverAIdentidad,
  };
}
