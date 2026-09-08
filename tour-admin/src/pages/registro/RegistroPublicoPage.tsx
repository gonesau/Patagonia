import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { RegistroLinkError, registroLinkService, type DatosRegistroPublico } from "@/services/registroLinkService";
import { formatDui, formatPhone } from "@/utils/inputMasks";

type Paso = "cargando" | "error" | "identidad" | "desambiguar" | "confirmar" | "formulario" | "exito";

const CAMPOS_FORMULARIO = [
  "nombre",
  "apellido",
  "email",
  "telefono",
  "telefonoWhatsapp",
  "dui",
  "genero",
  "fechaNacimiento",
  "contactoEmergenciaNombre",
  "contactoEmergenciaRelacion",
  "contactoEmergenciaTel",
  "restriccionesMedicas",
] as const;

function vacio(): DatosRegistroPublico {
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

export function RegistroPublicoPage() {
  const { token = "" } = useParams();
  const [paso, setPaso] = useState<Paso>("cargando");
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [tourNombre, setTourNombre] = useState("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [identificador, setIdentificador] = useState("");
  const [secundario, setSecundario] = useState("");
  const [previewNombre, setPreviewNombre] = useState("");
  const [camposFaltantes, setCamposFaltantes] = useState<string[]>([]);
  const [datos, setDatos] = useState<DatosRegistroPublico>(vacio);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const cargar = async () => {
      try {
        const consulta = await registroLinkService.consultar(token);
        if (!consulta.usable) {
          setMensaje(consulta.motivo ?? "Este enlace no está disponible.");
          setPaso("error");
          return;
        }
        setTourNombre(consulta.tourNombre ?? "el tour");
        setFechaInicio(consulta.fechaInicioIso ? new Date(consulta.fechaInicioIso).toLocaleString("es-SV") : "");
        setPaso("identidad");
      } catch (error) {
        setMensaje(error instanceof Error ? error.message : "No fue posible abrir el enlace.");
        setPaso("error");
      }
    };
    void cargar();
  }, [token]);

  const camposVisibles = useMemo(() => {
    if (paso !== "formulario") {
      return CAMPOS_FORMULARIO;
    }
    if (camposFaltantes.length === 0) {
      return CAMPOS_FORMULARIO;
    }
    return camposFaltantes;
  }, [camposFaltantes, paso]);

  const buscar = async (conSecundario = false) => {
    setIsSubmitting(true);
    setMensaje(null);
    try {
      const resolucion = await registroLinkService.resolver(
        token,
        identificador,
        conSecundario ? secundario : undefined,
      );
      if (resolucion.resultado === "invalido") {
        setMensaje(resolucion.mensaje ?? "Ingresá un DUI, correo o WhatsApp válido.");
        return;
      }
      if (resolucion.resultado === "ambiguo") {
        setMensaje(resolucion.mensaje ?? "Necesitamos un segundo dato.");
        setPaso("desambiguar");
        return;
      }
      if (resolucion.resultado === "unico") {
        setPreviewNombre(resolucion.previewNombre ?? "un viajero registrado");
        setCamposFaltantes(resolucion.camposFaltantes ?? []);
        setPaso("confirmar");
        return;
      }
      setCamposFaltantes([]);
      setDatos(precargarIdentificador(identificador, vacio()));
      setPaso("formulario");
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No fue posible buscar el perfil.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const completar = async (decision: "enlazar" | "crear") => {
    setIsSubmitting(true);
    setMensaje(null);
    try {
      await registroLinkService.completar({
        token,
        identificador,
        identificadorSecundario: secundario || undefined,
        decision,
        datos,
      });
      setPaso("exito");
    } catch (error) {
      if (error instanceof RegistroLinkError && error.codigo === "REQUIERE_CONFIRMACION") {
        setPreviewNombre(error.previewNombre ?? "un viajero registrado");
        setPaso("confirmar");
        setMensaje(error.message);
        return;
      }
      setMensaje(error instanceof Error ? error.message : "No fue posible completar el registro.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const mostrar = (campo: string) => camposVisibles.includes(campo as (typeof CAMPOS_FORMULARIO)[number]);

  return (
    <main className="min-h-screen bg-surface px-4 py-8">
      <section className="mx-auto w-full max-w-lg rounded-lg border border-border bg-white p-5 shadow-sm">
        <p className="text-xs uppercase tracking-wide text-neutral">Registro de viajero</p>
        <h1 className="mt-1 text-xl font-semibold text-textDark">
          {paso === "error" ? "Enlace no disponible" : tourNombre || "Cargando..."}
        </h1>
        {fechaInicio && paso !== "error" ? <p className="mt-1 text-sm text-neutral">{fechaInicio}</p> : null}
        {mensaje ? <AlertMessage type="error" message={mensaje} className="mt-4" /> : null}

        {paso === "cargando" ? <p className="mt-4 text-sm text-neutral">Abriendo el enlace...</p> : null}

        {paso === "identidad" || paso === "desambiguar" ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void buscar(paso === "desambiguar");
            }}
          >
            <Input
              label="Tu DUI, correo o WhatsApp"
              value={identificador}
              onChange={(event) => setIdentificador(event.target.value)}
              autoComplete="username"
            />
            {paso === "desambiguar" ? (
              <Input
                label="Un segundo dato: DUI o correo"
                value={secundario}
                onChange={(event) => setSecundario(event.target.value)}
              />
            ) : null}
            <Button type="submit" disabled={isSubmitting} className="w-full">
              Continuar
            </Button>
          </form>
        ) : null}

        {paso === "confirmar" ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-textDark">¿Sos {previewNombre}?</p>
            <Button
              type="button"
              className="w-full"
              disabled={isSubmitting}
              onClick={() => {
                if (camposFaltantes.length > 0) {
                  setPaso("formulario");
                  return;
                }
                void completar("enlazar");
              }}
            >
              Sí, soy yo
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={isSubmitting}
              onClick={() => {
                setCamposFaltantes([]);
                setPreviewNombre("");
                setDatos(precargarIdentificador(identificador, vacio()));
                setPaso("formulario");
              }}
            >
              No soy yo
            </Button>
            {camposFaltantes.length > 0 ? (
              <p className="text-sm text-neutral">Si confirmás, te pediremos solo los datos que nos faltan.</p>
            ) : null}
          </div>
        ) : null}

        {paso === "formulario" ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void completar(camposFaltantes.length > 0 && previewNombre ? "enlazar" : "crear");
            }}
          >
            {mostrar("nombre") ? (
              <Input label="Nombre" value={datos.nombre} onChange={(event) => setDatos({ ...datos, nombre: event.target.value })} />
            ) : null}
            {mostrar("apellido") ? (
              <Input label="Apellido" value={datos.apellido} onChange={(event) => setDatos({ ...datos, apellido: event.target.value })} />
            ) : null}
            {mostrar("email") ? (
              <Input label="Email (opcional si hay teléfono)" value={datos.email} onChange={(event) => setDatos({ ...datos, email: event.target.value })} />
            ) : null}
            {mostrar("telefono") ? (
              <Input
                label="Teléfono (opcional si hay email)"
                mask={formatPhone}
                value={datos.telefono}
                onChange={(event) => setDatos({ ...datos, telefono: event.target.value })}
              />
            ) : null}
            {mostrar("telefonoWhatsapp") ? (
              <Input
                label="WhatsApp (opcional)"
                mask={formatPhone}
                value={datos.telefonoWhatsapp}
                onChange={(event) => setDatos({ ...datos, telefonoWhatsapp: event.target.value })}
              />
            ) : null}
            {mostrar("dui") ? (
              <Input label="DUI (opcional)" mask={formatDui} value={datos.dui} onChange={(event) => setDatos({ ...datos, dui: event.target.value })} />
            ) : null}
            {mostrar("genero") ? (
              <label className="flex flex-col gap-1 text-sm">
                <span>Género (opcional)</span>
                <select
                  className="rounded-md border border-border px-3 py-2"
                  value={datos.genero}
                  onChange={(event) => setDatos({ ...datos, genero: event.target.value })}
                >
                  <option value="">Seleccionar...</option>
                  <option value="masculino">Masculino</option>
                  <option value="femenino">Femenino</option>
                  <option value="otro">Otro</option>
                </select>
              </label>
            ) : null}
            {mostrar("fechaNacimiento") ? (
              <Input
                label="Fecha de nacimiento"
                type="date"
                value={datos.fechaNacimiento}
                onChange={(event) => setDatos({ ...datos, fechaNacimiento: event.target.value })}
              />
            ) : null}
            {mostrar("contactoEmergenciaNombre") ? (
              <Input
                label="Contacto de emergencia (opcional)"
                value={datos.contactoEmergenciaNombre}
                onChange={(event) => setDatos({ ...datos, contactoEmergenciaNombre: event.target.value })}
              />
            ) : null}
            {mostrar("contactoEmergenciaRelacion") ? (
              <Input
                label="Relación (opcional)"
                value={datos.contactoEmergenciaRelacion}
                onChange={(event) => setDatos({ ...datos, contactoEmergenciaRelacion: event.target.value })}
              />
            ) : null}
            {mostrar("contactoEmergenciaTel") ? (
              <Input
                label="Teléfono de emergencia (opcional)"
                mask={formatPhone}
                value={datos.contactoEmergenciaTel}
                onChange={(event) => setDatos({ ...datos, contactoEmergenciaTel: event.target.value })}
              />
            ) : null}
            {mostrar("restriccionesMedicas") ? (
              <label className="flex flex-col gap-1 text-sm">
                <span>Restricciones médicas o físicas</span>
                <textarea
                  className="min-h-20 rounded-md border border-border px-3 py-2"
                  value={datos.restriccionesMedicas}
                  onChange={(event) => setDatos({ ...datos, restriccionesMedicas: event.target.value })}
                />
              </label>
            ) : null}
            <Button type="submit" disabled={isSubmitting} className="w-full">
              Confirmar inscripción
            </Button>
          </form>
        ) : null}

        {paso === "exito" ? (
          <p className="mt-4 text-sm text-textDark">
            Quedaste inscrito en estado pendiente. Administración confirmará el monto y el pago.
          </p>
        ) : null}
      </section>
    </main>
  );
}
